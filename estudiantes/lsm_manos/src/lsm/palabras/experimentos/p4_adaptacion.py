"""P4 · ¿Cuánto mejora la GRU con k ejemplos por palabra de la persona nueva?

Hace falta que cada persona tenga varias repeticiones de cada palabra y que
se sepa quién es quién. UAEMex tiene una sola repetición por persona y
palabra, e ITESO no identifica a las personas (ver docs/DATOS.md), así que
P4 usa el dataset propio grabado con web/grabar.html. Para cada persona del
dataset propio:

- red base: UAEMex (sin las personas de prueba), ITESO si se da, y las otras
  personas del dataset propio;
- adaptación: k repeticiones al azar por glosa de esa persona (solo V y c,
  igual que la página);
- evaluación: las repeticiones que quedan después de las K_MAXIMO primeras,
  las mismas para todo k.

Se repite con 3 semillas y se promedia. k = 0 es la red base en las mismas
señas de evaluación.

Con --pagina (N3) la red base es el modelo de la página (palabras.json, el ensamble
de P9) y se adapta igual que en la página (adaptar_salida_pagina, web/adaptar.js).
No se reentrena nada: ese modelo nunca vio al dataset propio. Las sesiones del
grabador no guardan la búsqueda de manos en recortes, así que las 3 extracciones
de cada seña son la misma (la página en vivo sí la hace). Se reporta además el
top-1 compitiendo solo entre las glosas de la persona: la adaptación solo ve esas,
así que es la referencia justa para comparar k = 0 con k > 0.

Uso:
    python -m lsm.palabras.experimentos.p4_adaptacion datos/secuencias_uaemex.npz \\
        datos/secuencias_propias.npz --iteso datos/secuencias_iteso.npz
    python -m lsm.palabras.experimentos.p4_adaptacion --pagina modelos/palabras.json \\
        datos/secuencias_propias.npz
"""

import argparse
import json
from pathlib import Path

import numpy as np

from ...experimentos.comun import entorno
from .. import pagina
from ..adaptar import adaptar_salida, adaptar_salida_pagina
from ..conjunto import EXTRACCIONES, cargar
from ..modelos import ModeloGRU
from .comun import preparar

KS = [0, 1, 2, 5]
SEMILLAS = [0, 1, 2]
K_MAXIMO = max(KS)


def particion(y, k, rng):
    """k índices por glosa para adaptar (de las que tienen más de K_MAXIMO) y el resto."""
    adaptar, evaluar = [], []
    for g in np.unique(y):
        idx = rng.permutation(np.flatnonzero(y == g))
        if len(idx) <= K_MAXIMO:
            continue  # sin repeticiones suficientes no se puede evaluar igual para todo k
        adaptar.extend(idx[:k])
        evaluar.extend(idx[K_MAXIMO:])
    return np.array(adaptar, int), np.array(evaluar, int)


def curva_de_persona(base, X, y):
    """Top-1 medio por k sobre las semillas."""
    por_k = {k: [] for k in KS}
    for semilla in SEMILLAS:
        for k in KS:
            idx_a, idx_e = particion(y, k, np.random.default_rng(semilla))
            modelo = base if k == 0 else adaptar_salida(base, X[idx_a], y[idx_a])
            por_k[k].append(float(np.mean(modelo.probabilidades(X[idx_e]).argmax(axis=1) == y[idx_e])))
    return {str(k): float(np.mean(v)) for k, v in por_k.items()}, len(idx_e)


def aciertos_pagina(params, R, y, columnas=None):
    """Top-1 y top-5 de la capa de salida sobre los resúmenes R. Con `columnas`, compiten
    solo esas glosas (y debe venir en índices del modelo)."""
    Z = R @ params["V"].T + params["c"]  # la temperatura no cambia cuál gana
    if columnas is not None:
        Z = np.where(np.isin(np.arange(Z.shape[1]), columnas), Z, -np.inf)
    mejores = np.argsort(-Z, axis=1)
    return float(np.mean(mejores[:, 0] == y)), float(np.mean((mejores[:, :5] == y[:, None]).any(axis=1)))


def curva_de_persona_pagina(modelo, R, y):
    """Como curva_de_persona, con el modelo de la página y sus resúmenes ya calculados."""
    base = pagina.descompactar(modelo)["params"]
    suyas = np.unique(y)
    por_k = {k: {"top1": [], "top5": [], "top1_solo_sus_glosas": []} for k in KS}
    for semilla in SEMILLAS:
        for k in KS:
            idx_a, idx_e = particion(y, k, np.random.default_rng(semilla))
            params = base if k == 0 else adaptar_salida_pagina(modelo, R[idx_a], y[idx_a])["params"]
            top1, top5 = aciertos_pagina(params, R[idx_e], y[idx_e])
            por_k[k]["top1"].append(top1)
            por_k[k]["top5"].append(top5)
            por_k[k]["top1_solo_sus_glosas"].append(aciertos_pagina(params, R[idx_e], y[idx_e], suyas)[0])
    return {str(k): {m: float(np.mean(v)) for m, v in d.items()} for k, d in por_k.items()}, len(idx_e)


def main_pagina(args, ruta_propios):
    modelo = json.loads(args.pagina.read_text())
    datos = cargar([ruta_propios])
    indice = {g: k for k, g in enumerate(modelo["glosas"])}
    conocidas = np.array([g in indice for g in datos.glosa])
    fuera = sorted(set(datos.glosa[~conocidas]))
    if fuera:
        print(f"glosas que el modelo no conoce (se quitan): {fuera}")
    datos = datos.filtrar(conocidas)
    y = np.array([indice[g] for g in datos.glosa])
    resultados = {}
    for p in sorted(set(datos.persona)):
        suyas = datos.persona == p
        X = np.repeat(datos.X[suyas][:, None], len(EXTRACCIONES), axis=1)
        curva, evaluadas = curva_de_persona_pagina(modelo, pagina.resumen(modelo, X), y[suyas])
        resultados[p] = {"glosas": len(set(y[suyas])), "repeticiones": int(suyas.sum()),
                         "por_k": curva, "senas_evaluadas": evaluadas}
        print(p, resultados[p]["glosas"], "glosas", {k: round(v["top1"], 3) for k, v in curva.items()}, flush=True)

    return {
        "experimento": "P4 con el modelo de la página: adaptar su capa de salida con k ejemplos por glosa "
                       "(adaptar_salida_pagina, igual que web/adaptar.js), dataset propio",
        "modelo": str(args.pagina), "datos": [str(ruta_propios)],
        "ks": KS, "semillas": SEMILLAS, "glosas_del_modelo": len(modelo["glosas"]),
        "glosas_fuera_del_modelo": fuera,
        "extracciones": "las 3 iguales: el grabador no guarda la búsqueda en recortes",
        "por_persona": resultados,
        "media_por_k": {str(k): {m: float(np.mean([r["por_k"][str(k)][m] for r in resultados.values()]))
                                 for m in ("top1", "top5", "top1_solo_sus_glosas")} for k in KS},
        "entorno": entorno(),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("archivos", type=Path, nargs="+",
                    help="uaemex.npz propios.npz; con --pagina, solo propios.npz")
    ap.add_argument("--iteso", type=Path)
    ap.add_argument("--pagina", type=Path, help="modelos/palabras.json: adaptar el modelo de la página")
    ap.add_argument("--salida", type=Path)
    args = ap.parse_args()

    if args.pagina:
        if len(args.archivos) != 1 or args.iteso:
            ap.error("con --pagina va solo el archivo del dataset propio")
        args.salida = args.salida or Path("resultados/p4_adaptacion_pagina.json")
        salida = main_pagina(args, args.archivos[0])
        args.salida.parent.mkdir(parents=True, exist_ok=True)
        args.salida.write_text(json.dumps(salida, indent=2, ensure_ascii=False))
        print(f"escrito {args.salida}")
        return
    if len(args.archivos) != 2:
        ap.error("van dos archivos: uaemex.npz y propios.npz")
    args.uaemex, args.propios = args.archivos
    args.salida = args.salida or Path("resultados/p4_adaptacion.json")

    rutas = [args.uaemex, args.propios] + ([args.iteso] if args.iteso else [])
    datos, y, glosas, _ = preparar(rutas)
    personas = sorted({p for p in datos.persona if p.startswith("propio-")})
    resultados = {}
    for p in personas:
        suyas = datos.persona == p
        base = ModeloGRU().ajustar(datos.X[~suyas], y[~suyas], len(glosas))
        curva, evaluadas = curva_de_persona(base, datos.X[suyas], y[suyas])
        resultados[p] = {"top1_por_k": curva, "senas_evaluadas": evaluadas}
        print(p, resultados[p], flush=True)

    args.salida.parent.mkdir(parents=True, exist_ok=True)
    args.salida.write_text(json.dumps({
        "experimento": "P4 adaptación de la capa de salida de la GRU con k ejemplos por glosa (dataset propio)",
        "datos": [str(r) for r in rutas],
        "ks": KS, "semillas": SEMILLAS, "glosas": len(glosas),
        "por_persona": resultados,
        "top1_medio_por_k": {str(k): float(np.mean([r["top1_por_k"][str(k)] for r in resultados.values()]))
                             for k in KS},
        "entorno": entorno(),
    }, indent=2, ensure_ascii=False))
    print(f"escrito {args.salida}")


if __name__ == "__main__":
    main()
