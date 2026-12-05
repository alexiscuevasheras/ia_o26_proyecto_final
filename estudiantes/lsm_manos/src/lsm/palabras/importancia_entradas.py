"""¿En qué se fija el modelo de la página? Importancia por permutación de cada parte de la entrada.

No entrena nada. Usa los modelos por pliegue de la simulación en vivo
(datos/simulacion_vivo/uaemex-0{7,8,9}/palabras.json: la receta de la página entrenada con UAEMex
01–09 menos esa persona, sin ITESO; `simulacion_vivo modelo`) sobre las señas de esa persona, con
sus 3 extracciones. A una parte de la entrada se le ponen los valores de OTRA seña de la misma
persona, elegida al azar, en las dos manos y en las 3 extracciones, y se mide cuánto baja el top-1.
Si casi no baja, el modelo casi no usa esa parte. Permutar, en vez de borrar, deja los valores
dentro de lo que el modelo conoce.

Partes (los parámetros de una seña):
- lugar: la posición media de la muñeca (se cambia por la de la otra seña; el recorrido se queda);
- movimiento: el recorrido de la muñeca alrededor de su posición media (el de la otra seña,
  cuadro a cuadro);
- trayectoria: lugar y movimiento juntos (la muñeca de la otra seña en cada cuadro);
- orientacion: el giro de la mano (la forma de esta seña con el giro de la otra, cuadro a cuadro);
- forma: la forma de la mano sin giro (la forma de la otra seña con el giro de esta);
- otra_mano: todo el bloque de la mano no dominante, toda la seña;
- todo: toda la entrada de la otra seña (control: debe caer casi al azar).
Solo se cambian los cuadros donde se ve la mano en las dos señas (presencia 1); los demás quedan
igual, así que la caída es un piso de lo que esa parte importa.

uaemex-07..09 ya se usaron (confirmación de P9 y simulación): es un análisis, no se elige nada.

Uso (desde estudiantes/lsm_manos):
    PYTHONPATH=src .venv/bin/python -m lsm.palabras.importancia_entradas [--repeticiones 5]
"""

import argparse
import json
from pathlib import Path

import numpy as np

from ..experimentos.comun import entorno
from .experimentos.comun import preparar
from .experimentos.p9_confirmacion import CONFIRMACION, RECORTES, UAEMEX
from .pagina import probabilidades
from .secuencias import POR_MANO

SALIDA = Path("resultados/importancia_entradas.json")
MODELOS = Path("datos/simulacion_vivo")
PARTES = ("lugar", "movimiento", "trayectoria", "orientacion", "forma", "otra_mano", "todo")
REPETICIONES = 5
DESCRIPCION = {
    "lugar": "posición media de la muñeca, de otra seña (el recorrido se queda)",
    "movimiento": "recorrido de la muñeca alrededor de su posición media, de otra seña",
    "trayectoria": "lugar y movimiento juntos: la posición de la muñeca en cada cuadro, de otra seña",
    "orientacion": "giro de la mano, de otra seña (la forma se queda)",
    "forma": "forma de la mano sin giro, de otra seña (el giro se queda)",
    "otra_mano": "todo el bloque de la mano no dominante, de otra seña",
    "todo": "toda la entrada, de otra seña (control)",
}
PRESENTE = 0.999  # al remuestrear, los cuadros de orilla mezclan mano y ceros: esos no se tocan


def otra_sena(n, rng):
    """A cada seña, otra distinta al azar (una permutación sin puntos fijos)."""
    orden = rng.permutation(n)
    j = np.empty(n, dtype=int)
    j[orden] = orden[np.roll(np.arange(n), -1)]
    return j


def _unitario(v):
    norma = np.linalg.norm(v, axis=-1, keepdims=True)
    return np.divide(v, norma, out=np.zeros_like(v), where=norma > 0)


def marco_de_mano(puntos):
    """(…, 20, 3) puntos 1–20 respecto a la muñeca → (…, 3, 3) con filas e1 (hacia la base del
    dedo medio), e2 y e3 (normal de la palma): el giro de la mano."""
    e1 = _unitario(puntos[..., 8, :])
    normal = np.cross(puntos[..., 4, :], puntos[..., 16, :])
    e3 = _unitario(normal - (normal * e1).sum(-1, keepdims=True) * e1)
    e2 = np.cross(e3, e1)
    return np.stack([e1, e2, e3], axis=-2)


def permutar(X, j, parte):
    """Copia de X (n, E, T, D) con `parte` tomada de la seña j[i] para cada seña i."""
    Y = X.copy()
    if parte == "todo":
        return X[j].copy()
    if parte == "otra_mano":
        Y[..., POR_MANO:] = X[j][..., POR_MANO:]
        return Y
    otra = X[j]
    for b in (0, POR_MANO):
        aqui = X[..., b + 62] >= PRESENTE
        alla = otra[..., b + 62] >= PRESENTE
        ambos = aqui & alla
        if parte in ("lugar", "movimiento", "trayectoria"):
            def media(Z, pres):
                n = pres.sum(axis=-1, keepdims=True)
                return np.divide((Z[..., b:b + 2] * pres[..., None]).sum(axis=-2), n,
                                 out=np.zeros(Z.shape[:-2] + (2,)), where=n > 0)
            mi, mj = media(X, aqui), media(otra, alla)  # (n, E, 2)
            tiene = (aqui.any(-1) & alla.any(-1))[..., None, None]
            if parte == "lugar":
                nueva = X[..., b:b + 2] + (mj - mi)[..., None, :]
                cambia = aqui[..., None] & tiene
            elif parte == "movimiento":
                nueva = mi[..., None, :] + (otra[..., b:b + 2] - mj[..., None, :])
                cambia = ambos[..., None] & tiene
            else:  # trayectoria: la muñeca de la otra seña donde se ven las dos; si no, solo su lugar
                nueva = np.where(ambos[..., None], otra[..., b:b + 2], X[..., b:b + 2] + (mj - mi)[..., None, :])
                cambia = aqui[..., None] & tiene
            Y[..., b:b + 2] = np.where(cambia, nueva, X[..., b:b + 2])
        else:
            P = X[..., b + 2:b + 62].reshape(*X.shape[:-1], 20, 3)
            Q = otra[..., b + 2:b + 62].reshape(*X.shape[:-1], 20, 3)
            Ri, Rj = marco_de_mano(P), marco_de_mano(Q)
            Ci = np.einsum("...kc,...rc->...kr", P, Ri)  # coordenadas en el marco de la mano
            Cj = np.einsum("...kc,...rc->...kr", Q, Rj)
            forma, giro = (Ci, Rj) if parte == "orientacion" else (Cj, Ri)
            nueva = np.einsum("...kr,...rc->...kc", forma, giro).reshape(*X.shape[:-1], 60)
            Y[..., b + 2:b + 62] = np.where(ambos[..., None], nueva, X[..., b + 2:b + 62])
    return Y


def top1(modelo, X, y):
    return float(np.mean(probabilidades(modelo, X).argmax(axis=1) == y))


def analizar(repeticiones=REPETICIONES, salida=SALIDA, semilla=0):
    datos, y, glosas, _ = preparar([UAEMEX], recortes=RECORTES)
    rng = np.random.default_rng(semilla)
    por_persona = {}
    for persona in CONFIRMACION:
        carpeta = MODELOS / persona
        modelo = json.loads((carpeta / "palabras.json").read_text())
        assert modelo["glosas"] == list(glosas), "el modelo del pliegue no tiene las glosas de UAEMex"
        fuera = datos.persona == persona
        X, yp = datos.X[fuera], y[fuera]
        base = top1(modelo, X, yp)
        python = np.load(carpeta / "python.npz")
        r = {"senas": int(fuera.sum()), "top1": base,
             "top1_de_python": float(np.mean(python["P"].argmax(1) == python["y"]))}
        for parte in PARTES:
            valores = [top1(modelo, permutar(X, otra_sena(len(X), rng), parte), yp) for _ in range(repeticiones)]
            r[parte] = {"top1": float(np.mean(valores)), "caida": float(base - np.mean(valores)),
                        "desv": float(np.std(valores))}
        por_persona[persona] = r
        print(persona, {k: (round(v["caida"], 3) if isinstance(v, dict) else v) for k, v in r.items()}, flush=True)
    media = {p: float(np.mean([r[p]["caida"] for r in por_persona.values()])) for p in PARTES}
    resultado = {
        "que_es": __doc__.split("\n\n")[0],
        "modelos": "datos/simulacion_vivo/<persona>/palabras.json (receta de la página sin la persona, sin ITESO)",
        "repeticiones": repeticiones,
        "partes": DESCRIPCION,
        "caida_media_de_top1": media,
        "por_persona": por_persona,
        "entorno": entorno(),
    }
    if salida:
        Path(salida).write_text(json.dumps(resultado, indent=1, ensure_ascii=False))
    return resultado


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--repeticiones", type=int, default=REPETICIONES)
    ap.add_argument("--salida", default=str(SALIDA))
    args = ap.parse_args()
    r = analizar(args.repeticiones, args.salida)
    print(json.dumps(r["caida_media_de_top1"], indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
