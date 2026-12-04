"""Revisa modelos/animaciones.json en busca de poses imposibles del avatar.

Cuenta los clips con la muñeca más arriba que la coronilla, con algún punto
de la mano dentro de la cabeza, con una mano que casi no se ve (menos de
30 % de los cuadros) o con una mano espejada (forma de mano izquierda en el
brazo derecho o al revés), y lista los peores con la grabación de la que
salen. Cuenta también los cuadros con una mano encogida (palma de menos de
ENCOGIDA por la mediana de su clip). También revisa que las letras sean manos derechas y, como prueba que
no depende de la quiralidad, que las manos en reposo tengan la palma hacia el
muslo, como una mano que cuelga relajada.
Sirve para comprobar que un cambio en animaciones.py no rompe el avatar
antes de mirarlo en web/voz.html.

Uso:
    python -m lsm.palabras.revisar_animaciones modelos/animaciones.json \
        [--salida resultados/revisar_animaciones.json]
"""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
from statistics import median

import numpy as np

from .animaciones import CABEZA_CENTRO, CABEZA_RADIOS, CORONILLA, QUIRALIDAD_DUDOSA, quiralidad

POCA_PRESENCIA = 0.3
ENCOGIDA = 0.8  # palma (muñeca → nudillo del medio) más corta que esto por la mediana de su clip


def encogidas(clip):
    """Cuadros con una mano encogida: promediar puntos de una mano que gira la achica, y
    el largo de la palma de una persona no cambia en dos segundos."""
    total = 0
    for brazo in (0, 1):
        manos = [np.array(c["manos"][brazo]) for c in clip["cuadros"] if c["manos"][brazo] is not None]
        if not manos:
            continue
        palmas = np.array([np.linalg.norm(m[9] - m[0]) for m in manos])
        total += int((palmas < ENCOGIDA * np.median(palmas)).sum())
    return total


def espejada(mano, derecha):
    q = quiralidad(np.array(mano))
    return abs(q) > QUIRALIDAD_DUDOSA and (q > 0) != derecha


COLGANDO = -0.35  # m: muñeca más abajo que esto, la mano está en reposo


def palma_hacia_el_cuerpo(mano, brazo):
    """La palma es el lado hacia el que se doblan los dedos; el cuerpo queda en +x
    para el brazo derecho (que está en −x) y en −x para el izquierdo."""
    mano = np.array(mano)
    n = np.cross(mano[5] - mano[0], mano[17] - mano[0])
    palma = n / np.linalg.norm(n) * np.sign(quiralidad(mano))
    return bool(palma[0] * (1 if brazo == 1 else -1) > 0.3)


def revisar(clips, indices):
    munecas = [indices.index(15), indices.index(16)]
    problemas = []
    for glosa, clip in clips.items():
        cuerpo = np.array([c["cuerpo"] for c in clip["cuadros"]])
        altura = float(cuerpo[:, munecas, 1].max())
        presencia = np.array([[m is not None for m in c["manos"]] for c in clip["cuadros"]]).mean(axis=0)
        puntos = [np.array(m) for c in clip["cuadros"] for m in c["manos"] if m is not None]
        colgando = [(brazo, m) for c in clip["cuadros"] for brazo, m in enumerate(c["manos"])
                    if m is not None and c["cuerpo"][munecas[brazo]][1] < COLGANDO]
        espejadas = sum(espejada(m, brazo == 1) for c in clip["cuadros"] for brazo, m in enumerate(c["manos"])
                        if m is not None)
        en_cabeza = any((((p - CABEZA_CENTRO) / CABEZA_RADIOS) ** 2).sum(axis=1).min() < 1 for p in puntos)
        problemas.append({
            "glosa": glosa, "origen": clip["origen"],
            "sobre_la_coronilla": altura > CORONILLA - 0.02,
            "mano_en_la_cabeza": bool(en_cabeza),
            "mano_casi_no_vista": bool(presencia.min() < POCA_PRESENCIA and presencia.max() > 0),
            "mano_espejada": espejadas > 0,
            "cuadros_mano": len(puntos), "cuadros_espejados": int(espejadas), "cuadros_encogidos": encogidas(clip),
            "cuadros_en_reposo": len(colgando),
            "reposo_palma_al_cuerpo": sum(palma_hacia_el_cuerpo(m, brazo) for brazo, m in colgando),
            "altura_maxima": round(altura, 3),
        })
    return problemas


def resumen(datos, problemas, ruta):
    claves = ("sobre_la_coronilla", "mano_en_la_cabeza", "mano_casi_no_vista", "mano_espejada")
    duraciones = {}
    for clip in datos["glosas"].values():
        origen = clip["origen"].split("-", 1)[0]
        duraciones.setdefault(origen, []).append(len(clip["cuadros"]))
    return {
        "animaciones": str(ruta),
        "sha256": hashlib.sha256(ruta.read_bytes()).hexdigest()[:16],
        "clips": len(problemas),
        "clips_por_origen": {origen: len(n) for origen, n in sorted(duraciones.items())},
        "duracion_mediana_cuadros_por_origen": {origen: median(n) for origen, n in sorted(duraciones.items())},
        "clips_con": {clave: sum(p[clave] for p in problemas) for clave in claves},
        "cuadros_mano": sum(p["cuadros_mano"] for p in problemas),
        "cuadros_espejados": sum(p["cuadros_espejados"] for p in problemas),
        "cuadros_encogidos": sum(p["cuadros_encogidos"] for p in problemas),
        "cuadros_encogidos_por_origen": dict(Counter(
            p["origen"].split("-")[0] for p in problemas for _ in range(p["cuadros_encogidos"]))),
        "cuadros_en_reposo": sum(p["cuadros_en_reposo"] for p in problemas),
        "reposo_palma_al_cuerpo": sum(p["reposo_palma_al_cuerpo"] for p in problemas),
        "letras": len(datos["letras"]),
        "letras_izquierdas": [letra for letra, forma in datos["letras"].items()
                              if espejada(forma["mano"], derecha=True)],
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("animaciones", type=Path)
    ap.add_argument("--salida", type=Path, help="guarda el resumen en este JSON")
    args = ap.parse_args()

    datos = json.loads(args.animaciones.read_text())
    problemas = revisar(datos["glosas"], datos["cuerpo_indices"])
    for clave in ("sobre_la_coronilla", "mano_en_la_cabeza", "mano_casi_no_vista", "mano_espejada"):
        malos = [p for p in problemas if p[clave]]
        por_dataset = Counter(p["origen"].split("-")[0] for p in malos)
        print(f"{clave}: {len(malos)} de {len(problemas)} {dict(por_dataset)}")
        for p in sorted(malos, key=lambda p: -p["altura_maxima"])[:5]:
            print(f"   {p['glosa']:<14} {p['origen']}  muñeca hasta {p['altura_maxima']} m")
    total = resumen(datos, problemas, args.animaciones)
    print(f"glosas por origen: {total['clips_por_origen']}")
    print(f"duración mediana en cuadros por origen: {total['duracion_mediana_cuadros_por_origen']}")
    print(f"cuadros con la mano espejada: {total['cuadros_espejados']} de {total['cuadros_mano']}")
    print(f"cuadros con la mano encogida: {total['cuadros_encogidos']} de {total['cuadros_mano']} "
          f"{total['cuadros_encogidos_por_origen']}")
    print(f"manos en reposo con la palma hacia el cuerpo: {total['reposo_palma_al_cuerpo']} de {total['cuadros_en_reposo']}")
    print(f"letras con forma de mano izquierda: {len(total['letras_izquierdas'])} de {total['letras']} "
          f"{total['letras_izquierdas']}")
    if args.salida:
        args.salida.write_text(json.dumps(total, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
