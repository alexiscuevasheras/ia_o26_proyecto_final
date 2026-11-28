"""Aumento de datos para secuencias: variaciones que una persona nueva o
una cámara distinta producirían sin cambiar la seña.

- Tiempo: unos hacen la seña más rápido al inicio o al final, así que se
  deforma el eje del tiempo con una curva monótona al azar.
- Posición: el cuerpo de otra persona, o la cámara a otra altura, mueve y
  escala la muñeca en el marco de los hombros (±10 %).
- Forma: un giro pequeño de la mano en el plano de la imagen (±10°) más un
  ruido chico en cada punto, como el error de MediaPipe.
- Cuadros perdidos (opcional, `apagar`): cada mano desaparece de cada cuadro
  con esa probabilidad, como cuando MediaPipe no la ve (en UAEMex no ve
  ninguna mano en el 15 % de los cuadros; ver P7 y P8).

`intensidad` multiplica los rangos de tiempo, posición y giro (1 = los de
arriba; P8 probó 2, como los aumentos más fuertes de los ganadores de GISLR).

Una mano ausente (presencia 0) se queda en ceros.
"""

import numpy as np

from .secuencias import POR_MANO

GIRO_MAXIMO = np.deg2rad(10)


def deformar_tiempo(X, rng, intensidad=1.0):
    """t' = t + a·sen(πt): los extremos quedan fijos y el medio se adelanta o atrasa.
    Interpolación lineal de todas las columnas a la vez."""
    T = X.shape[0]
    t = np.linspace(0, 1, T)
    nuevo = np.clip(t + rng.uniform(-0.15 * intensidad, 0.15 * intensidad) * np.sin(np.pi * t), 0, 1) * (T - 1)
    i = np.minimum(nuevo.astype(int), T - 2)
    f = (nuevo - i)[:, None]
    return X[i] * (1 - f) + X[i + 1] * f


def apagar_cuadros(x, prob, rng):
    """Pone en ceros (con presencia 0) cada mano de cada cuadro con probabilidad `prob`."""
    for mano in range(2):
        b = mano * POR_MANO
        x[rng.random(len(x)) < prob, b:b + POR_MANO] = 0
    return x


def aumentar_una(x, rng, apagar=0.0, intensidad=1.0):
    k = intensidad
    x = deformar_tiempo(x, rng, k)
    for mano in range(2):
        b = mano * POR_MANO
        presente = x[:, b + 62] > 0.5
        x[:, b:b + 2] = x[:, b:b + 2] * rng.uniform(1 - 0.1 * k, 1 + 0.1 * k) + rng.uniform(-0.1 * k, 0.1 * k, 2)
        forma = x[:, b + 2:b + 62].reshape(-1, 20, 3)
        a = rng.uniform(-GIRO_MAXIMO * k, GIRO_MAXIMO * k)
        c, s = np.cos(a), np.sin(a)
        xy = forma[..., :2] @ np.array([[c, s], [-s, c]])
        forma = np.concatenate([xy, forma[..., 2:]], axis=-1) + rng.normal(0, 0.02, forma.shape)
        x[:, b + 2:b + 62] = forma.reshape(-1, 60)
        x[~presente, b:b + POR_MANO] = 0
        x[presente, b + 62] = 1
    return apagar_cuadros(x, apagar, rng) if apagar else x


def aumentar(X, rng, apagar=0.0, intensidad=1.0):
    """X: (n, T, D). Devuelve una copia aumentada."""
    return np.stack([aumentar_una(x.copy(), rng, apagar, intensidad) for x in X])
