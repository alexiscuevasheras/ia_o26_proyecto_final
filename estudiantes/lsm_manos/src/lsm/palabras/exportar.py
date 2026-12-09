"""Exporta el modelo de palabras para la página y genera la prueba de paridad.

Uso:
    python -m lsm.palabras.exportar modelo modelos/palabras.json \
        --uaemex datos/secuencias_uaemex.npz --recortes datos/secuencias_uaemex_recortes.npz \
        [--iteso datos/secuencias_iteso.npz] [--cicese datos/secuencias_cicese.npz]
    python -m lsm.palabras.exportar compactar modelos/palabras_listas.json modelos/palabras.json
    python -m lsm.palabras.exportar paridad web/fixtures/paridad_palabras.json

El modelo final (`modelos.MODELO_PAGINA`) se entrena con todas las personas
menos las de prueba y con las 3 extracciones de UAEMex (conjunto.EXTRACCIONES).
El publicado usa UAEMex, ITESO y el CICESE (N16, P14), en ese orden: el orden
de los archivos es el orden en que la red ve las señas al entrenar.
La temperatura y el umbral del «no sé» salen de P5 corrido con la misma receta:
con --cicese, resultados/p5_no_se_pagina_cicese.json; sin él, el P5 de antes
(resultados/p5_no_se_pagina.json). --no-se elige otro archivo.
Es un ensamble, y se exporta como lo corre web/gru.js: cada GRU y cada TCN
sin su capa de salida, la cabeza lineal con su estandarización y una sola
capa de salida V, c sobre todos los resúmenes puestos uno tras otro (ver
`modelos.combinar`: es el mismo modelo, no una aproximación). Así la
adaptación de la página (web/adaptar.js) sigue reentrenando solo V y c. El
campo `extracciones` le dice a la página que corra el ensamble en cada
extracción de la seña y promedie los resúmenes (= promediar los logits).
El modelo se escribe con las matrices en float16 (`pagina.compactar`): pesa
~4 veces menos y no cambia ninguna predicción top-1 en UAEMex 01–09
(resultados/compresion_modelo.json). `compactar` convierte un palabras.json
viejo, con los pesos en listas, sin reentrenar.
"""

import argparse
import json
from functools import partial
from pathlib import Path

import numpy as np

from .conjunto import EXTRACCIONES, cargar, cortes, filtrada, personas_de_prueba
from .modelos import (MODELO_PAGINA, ConfigGRU, ConfigLineal, ConfigTCN, ModeloEnsamble, ModeloExtracciones, ModeloGRU,
                      ModeloLineal, ModeloTCN)
from .pagina import compactar, probabilidades
from .reservados import rechazar_reservadas
from .secuencias import D, T, secuencia


def _f32(a):
    return np.asarray(a, dtype=np.float32).astype(float).round(6).tolist()


def _f64(a):
    """Para la paridad: 9 decimales dejan el error muy abajo de la tolerancia de la prueba."""
    return np.asarray(a, dtype=float).round(9).tolist()


def modelo_a_json(modelo, glosas, redondear=True):
    """ModeloEnsamble (o ModeloExtracciones de un ensamble) ya entrenado → dict de
    palabras.json. Los bloques de V van en el orden en que web/gru.js arma el
    resumen: primero las GRU, luego las TCN y al final la cabeza lineal."""
    numeros = _f32 if redondear else _f64
    extracciones = list(EXTRACCIONES) if isinstance(modelo, ModeloExtracciones) else ["normal"]
    ensamble = modelo.modelo if isinstance(modelo, ModeloExtracciones) else modelo

    def estandar(e):
        return {"media": numeros(e.media), "desv": numeros(e.desv)}

    def red(p, m):
        return {"params": {k: numeros(v) for k, v in p.items() if k not in ("V", "c")}, "estandar": estandar(m.estandar),
                "geometria": m.config.geometria, "invertir": m.config.invertir}

    if any(getattr(m.config, "cara_movimiento", False) for m in ensamble.modelos):
        # La página (web/secuencias.js, web/gru.js) todavía no arma la nariz ni calcula
        # con_cara_y_movimiento: un modelo así daría probabilidades sin sentido en la página.
        raise ValueError("N15: la página todavía no sabe calcular cara_movimiento; no se puede exportar")
    grus, tcns, bloques, c, lineal = [], [], {"gru": [], "tcn": [], "lineal": []}, 0, None
    for m, (_, peso) in zip(ensamble.modelos, ensamble.miembros):
        if isinstance(m, ModeloLineal):
            lineal = {"estandar": estandar(m.estandar), "geometria": m.config.geometria, "tramos": list(m.config.tramos)}
            bloques["lineal"].append(peso * m.W.T / m.escala)
            c = c + peso * m.b / m.escala
            continue
        p = m.red.p if isinstance(m, ModeloGRU) else m.p
        (grus if isinstance(m, ModeloGRU) else tcns).append(red(p, m))
        bloques["gru" if isinstance(m, ModeloGRU) else "tcn"].append(peso * p["V"])
        c = c + peso * p["c"]
    V = np.hstack(bloques["gru"] + bloques["tcn"] + bloques["lineal"])
    return {"tipo": "ensamble", "T": T, "D": D, "glosas": list(glosas), "extracciones": extracciones, "grus": grus,
            "tcns": tcns, "lineal": lineal, "params": {"V": numeros(V), "c": numeros(c)}, "features": {"version": 3}}


def calibracion(ruta_p5):
    """Temperatura y umbral del «no sé» elegidos en P5, o (1, None) sin ese archivo."""
    if ruta_p5 is None or not Path(ruta_p5).exists():
        return 1.0, None
    p5 = json.loads(Path(ruta_p5).read_text())
    # La regla experimental de P5 eligió 0 por cobertura × exactitud; para la
    # página se documenta por separado el punto operativo de la misma curva.
    operativo = p5.get("umbral_operacion", p5["umbral_elegido"])
    return p5["temperatura_final"], operativo["umbral"]


def ruta_no_se(no_se, cicese):
    """El P5 del mismo modelo: con el CICESE en el entrenamiento, el P5 que también lo entrenó."""
    if no_se is not None:
        return Path(no_se)
    return Path("resultados/p5_no_se_pagina_cicese.json" if cicese else "resultados/p5_no_se_pagina.json")


def recalibrar_modelo(modelo, ruta_p5):
    """Cambia solo los metadatos de P5; no reentrena ni modifica los pesos compactos."""
    if not Path(ruta_p5).is_file():
        raise FileNotFoundError(f"no existe el resultado P5: {ruta_p5}")
    temperatura, umbral = calibracion(ruta_p5)
    if not isinstance(temperatura, (int, float)) or not np.isfinite(temperatura) or temperatura <= 0:
        raise ValueError("temperatura de P5 inválida")
    if umbral is not None and (not isinstance(umbral, (int, float)) or not np.isfinite(umbral) or not 0 <= umbral <= 1):
        raise ValueError("umbral de P5 inválido")
    if modelo.get("tipo") != "ensamble" or not modelo.get("params"):
        raise ValueError("el archivo de entrada no parece un modelo de palabras exportado")
    return {**modelo, "temperatura": temperatura, "umbral": umbral}


def entrenar_final(rutas, recortes):
    """El modelo publicado de la página. Quita uaemex-10 y 11 y falla, antes de entrenar, si queda
    algo reservado para la prueba final (una sesión p4 que viniera en --propios)."""
    datos = cargar(rutas, recortes=recortes)
    datos = datos.filtrar(~np.isin(datos.persona, list(personas_de_prueba(datos.persona))))
    rechazar_reservadas(datos)
    glosas = sorted(set(datos.glosa))
    indice = {g: k for k, g in enumerate(glosas)}
    modelo = MODELO_PAGINA().ajustar(datos.X, np.array([indice[g] for g in datos.glosa]), len(glosas),
                                     persona=datos.persona)
    return compactar(modelo_a_json(modelo, glosas))


def cuadros_de_prueba(rng, F):
    """Una seña sintética: cuerpo quieto, mano derecha que se mueve, mano
    izquierda con huecos (cortos y largos) y un cuadro sin cuerpo."""
    cuerpo = np.full((F, 33, 4), np.nan)
    base = rng.uniform(0.3, 0.7, (33, 2))
    cuerpo[:, :, :2] = base + rng.normal(0, 0.005, (F, 33, 2))
    cuerpo[:, :, 2:] = rng.uniform(0, 1, (F, 33, 2))
    if F > 2:
        cuerpo[F // 2] = np.nan
    manos = rng.uniform(0.2, 0.8, (F, 2, 21, 3)) * np.array([1, 1, 0.1])
    manos[:, 1] += np.linspace(0, 0.2, F)[:, None, None]
    if F > 3:
        manos[[1, 2], 0] = np.nan  # hueco corto: se interpola
    if F > 9:
        manos[6:, 0] = np.nan  # hueco largo: no se interpola
    return cuerpo, manos


def a_cuadros_js(cuerpo, manos):
    def lista(a):
        return None if np.isnan(a).any() else a.round(8).tolist()
    return [{"cuerpo": lista(c), "manos": [lista(m[0]), lista(m[1])]} for c, m in zip(cuerpo, manos)]


def caso_de_paridad(cuerpo, manos, aspecto, dominante, respaldo):
    x = secuencia(cuerpo, manos, aspecto, dominante, T, None if respaldo is None else np.array(respaldo))
    return {"cuadros": a_cuadros_js(cuerpo, manos), "aspecto": aspecto, "dominante": dominante,
            "respaldo": respaldo, "x": x.round(8).tolist()}


def generar_paridad(semilla=0):
    rng = np.random.default_rng(semilla)
    casos = []
    for F, aspecto, dominante in [(12, 4 / 3, None), (7, 16 / 9, 0), (20, 1.0, 1), (1, 4 / 3, None)]:
        cuerpo, manos = cuadros_de_prueba(rng, F)
        casos.append(caso_de_paridad(cuerpo, manos, aspecto, dominante, None))
    sin_cuerpo, manos = cuadros_de_prueba(rng, 9)
    sin_cuerpo[:] = np.nan
    casos.append(caso_de_paridad(sin_cuerpo, manos, 1.0, None, None))
    casos.append(caso_de_paridad(sin_cuerpo, manos, 1.0, None, [0.45, 0.35]))  # con centro de respaldo
    cuerpo, manos = cuadros_de_prueba(rng, 10)
    cuerpo[:, 11, :2], cuerpo[:, 12, :2] = (0.62, 0.4), (0.38, 0.4)  # hombros plausibles
    manos[:, 1, :, :2] *= 0.3  # palmas chicas: escala comparable a los hombros
    casos.append(caso_de_paridad(cuerpo, manos, 4 / 3, None, None))

    modelo = ensamble_de_prueba(rng)
    for caso in casos:
        caso["probabilidades"] = modelo.modelo.probabilidades(np.array(caso["x"])[None])[0].tolist()
    # Tres extracciones de una seña (aquí, tres casos cualesquiera): la página promedia.
    tres = np.array([casos[k]["x"] for k in range(len(EXTRACCIONES))])[None]
    varias = {"casos": list(range(len(EXTRACCIONES))), "probabilidades": modelo.probabilidades(tres)[0].tolist()}
    como_json = modelo_a_json(modelo, [f"G{k}" for k in range(5)], redondear=False)
    return {"modelo": como_json, "casos": casos, "extracciones": varias, "filtrada": caso_de_filtrada(rng),
            "compacto": caso_compacto(como_json, casos)}


def caso_compacto(como_json, casos):
    """El modelo de la paridad en float16 y lo que da con las ecuaciones de la página
    (lsm.palabras.pagina): web/gru.js debe decodificarlo y dar lo mismo."""
    compacto = compactar(como_json)
    X = np.array([caso["x"] for caso in casos])[:, None]
    return {"modelo": compacto, "probabilidades": probabilidades(compacto, X).tolist()}


def ensamble_de_prueba(rng, K=5):
    """Ensamble chico entrenado con datos al azar (con 3 extracciones), con todas las
    piezas que corre la página: una GRU con geometría y las opciones de P9, otra al
    revés en el tiempo, una TCN y la cabeza lineal."""
    X = rng.normal(0, 1, (40, len(EXTRACCIONES), T, D))
    # Presencias de 0 o 1: si fueran todas 1 su desviación sería ~0 y una mano ausente en
    # un caso de prueba daría entradas enormes (la TCN y la cabeza lineal no se saturan).
    X[..., [62, D - 1]] = rng.integers(0, 2, (40, len(EXTRACCIONES), T, 2))
    y = np.arange(40) % K
    persona = np.arange(40) % 4
    gru = dict(oculta=8, epocas=2)
    miembros = ((partial(ModeloGRU, ConfigGRU(geometria=True, apagar=0.15, coseno=True, reemplazo=0.8,
                                             abandono=0.5, **gru)), 0.3),
                (partial(ModeloGRU, ConfigGRU(invertir=True, semilla=1, **gru)), 0.2),
                (partial(ModeloTCN, ConfigTCN(oculta=8, epocas=3, swa_desde=1, invertir=True)), 0.2),
                (partial(ModeloLineal, ConfigLineal()), 0.3))
    return ModeloExtracciones(partial(ModeloEnsamble, miembros)).ajustar(X, y, K, persona=persona)


def caso_de_filtrada(rng, F=12):
    """Una seña con manos que solo hallaron los recortes, de tamaños plausibles y no:
    la extracción filtrada de Python (conjunto.filtrada) para comparar con la página."""
    normal = rng.uniform(0.3, 0.7, (F, 2, 21, 3))
    normal[:, :, 9, :2] = normal[:, :, 0, :2] + [0.0, 0.05]  # palma de 0.05
    recortes = normal.copy()
    normal[[2, 3, 7], 0] = np.nan
    normal[[1, 5, 9, 10], 1] = np.nan
    for f, mano, palma in ((2, 0, 0.05), (3, 0, 0.01), (7, 0, 0.09), (1, 1, 0.026), (5, 1, 0.07), (9, 1, 0.2)):
        recortes[f, mano, 9, :2] = recortes[f, mano, 0, :2] + [palma, 0.0]
    recortes[10, 1] = np.nan  # tampoco la hallaron los recortes
    z = filtrada({"manos": normal, "inicio": np.array([0, F])}, {"manos": recortes})
    assert cortes(z) == [(0, F)]

    def lista(m):
        return [[None if np.isnan(mano).any() else mano.round(8).tolist() for mano in cuadro] for cuadro in m]
    return {"manos": lista(normal), "manos_recortes": lista(recortes), "filtrada": lista(z["manos"])}


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="que", required=True)
    m = sub.add_parser("modelo")
    m.add_argument("salida", type=Path)
    m.add_argument("--uaemex", type=Path, required=True)
    m.add_argument("--recortes", type=Path, required=True, help="la extracción de UAEMex con recortes")
    m.add_argument("--iteso", type=Path)
    m.add_argument("--cicese", type=Path, help="el CICESE (N16): el modelo publicado lo usa")
    m.add_argument("--propios", type=Path)
    m.add_argument("--no-se", type=Path, default=None,
                   help="P5 del ensamble de la página: temperatura y umbral del «no sé» "
                        "(por omisión, el P5 de la misma receta: con --cicese, p5_no_se_pagina_cicese.json)")
    c = sub.add_parser("compactar")
    c.add_argument("entrada", type=Path)
    c.add_argument("salida", type=Path)
    r = sub.add_parser("recalibrar", help="actualiza temperatura y umbral de un modelo ya entrenado")
    r.add_argument("entrada", type=Path)
    r.add_argument("salida", type=Path)
    r.add_argument("--no-se", type=Path, required=True, help="resultado P5 del mismo modelo")
    p = sub.add_parser("paridad")
    p.add_argument("salida", type=Path)
    args = ap.parse_args()

    if args.que == "modelo":
        args.no_se = ruta_no_se(args.no_se, args.cicese)
        if not args.no_se.is_file():
            ap.error(f"falta la calibración P5 del modelo de la página: {args.no_se}")
        datos = entrenar_final([args.uaemex] + [r for r in (args.iteso, args.cicese, args.propios) if r], args.recortes)
        datos["temperatura"], datos["umbral"] = calibracion(args.no_se)
    elif args.que == "compactar":
        datos = compactar(json.loads(args.entrada.read_text()))
    elif args.que == "recalibrar":
        datos = recalibrar_modelo(json.loads(args.entrada.read_text()), args.no_se)
    else:
        datos = generar_paridad()
    args.salida.parent.mkdir(parents=True, exist_ok=True)
    temporal = args.salida.with_name(args.salida.name + ".tmp")
    temporal.write_text(json.dumps(datos, ensure_ascii=False))
    temporal.replace(args.salida)
    print(f"escrito {args.salida} ({args.salida.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
