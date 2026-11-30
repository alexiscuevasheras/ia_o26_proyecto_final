"""Revisa sesiones de web/grabar.html antes de importarlas.

Uso:
    python -m lsm.palabras.revisar_sesion datos/propios/*.json

Por sesión: alias, repeticiones por glosa, cuántas se cortaron por tiempo (la
mano nunca volvió al reposo, así que la etiqueta no es confiable) y en qué
fracción de cuadros no se ve ninguna mano. Sale con código 1 si alguna sesión
no debería usarse. Las sesiones grabadas antes de que la página descartara los
cortes por tiempo pueden traerlos; las nuevas ya no.
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

MAXIMO_CUADROS = 150  # igual que MAXIMO en web/segmentador.js
MAX_FRACCION_CORTADAS = 0.1
MIN_REPETICIONES = 5  # P4 necesita varias por glosa para adaptar y evaluar


def revisar(sesion):
    """Resumen de una sesión y la lista de problemas (vacía si se puede usar)."""
    muestras = sesion["muestras"]
    largos = [len(m["cuadros"]) for m in muestras]
    cuadros = [c for m in muestras for c in m["cuadros"]]
    por_glosa = Counter(m["glosa"] for m in muestras)
    cortadas = sum(n >= MAXIMO_CUADROS for n in largos)
    sin_mano = sum(all(mano is None for mano in c["manos"]) for c in cuadros) / max(len(cuadros), 1)

    problemas = []
    if not sesion.get("alias"):
        problemas.append("sin alias")
    if not muestras:
        problemas.append("sin repeticiones")
    elif cortadas / len(muestras) > MAX_FRACCION_CORTADAS:
        problemas.append(f"{cortadas} de {len(muestras)} repeticiones cortadas por tiempo: "
                         "una mano no bajaba al reposo; hay que regrabarla")
    pocas = sorted(g for g, n in por_glosa.items() if n < MIN_REPETICIONES)
    if pocas:
        problemas.append(f"menos de {MIN_REPETICIONES} repeticiones: {', '.join(pocas)}")

    resumen = {"alias": sesion.get("alias", ""), "repeticiones": len(muestras), "glosas": len(por_glosa),
               "cortadas_por_tiempo": cortadas, "cuadros_sin_mano": round(sin_mano, 3),
               "segundos_por_repeticion": round(sorted(largos)[len(largos) // 2] / 30, 1) if largos else 0}
    return resumen, problemas


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("sesiones", type=Path, nargs="+")
    args = ap.parse_args()
    alguna_mala = False
    for ruta in args.sesiones:
        resumen, problemas = revisar(json.loads(ruta.read_text()))
        alguna_mala |= bool(problemas)
        print(f"{ruta.name}: {'NO USAR' if problemas else 'bien'}")
        print("  " + ", ".join(f"{k} {v}" for k, v in resumen.items()))
        for p in problemas:
            print(f"  - {p}")
    sys.exit(1 if alguna_mala else 0)


if __name__ == "__main__":
    main()
