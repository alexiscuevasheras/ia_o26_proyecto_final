"""Los clasificadores de palabras: todos reciben X (n, T, D) y glosas como índices.

- `gru`: la GRU desde cero de redneuronal/recurrente.py.
- `mlp`: la red densa de la unidad 10 sobre la secuencia aplanada (T·D).
- `lineal`: regresión ridge (forma cerrada) sobre resúmenes en el tiempo de
  cada columna (media, desviación, mínimo, máximo y la media por tramos).
- `ModeloEnsamble`: promedia, con pesos, el logaritmo de las probabilidades
  de varios modelos (ver `combinar`).
- Líneas base de scikit-learn (solo para comparar): kNN, regresión logística, SVM.

Las features se estandarizan con media y desviación del entrenamiento.
"""

from dataclasses import dataclass
from functools import partial

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.neighbors import KNeighborsClassifier
from sklearn.svm import SVC

from redneuronal import recurrente
from redneuronal.optimizador import entrenar as entrenar_densa
from redneuronal.perdida import Castigo, EntropiaCruzada
from redneuronal.red import predecir as predecir_densa
from redneuronal.red import red_inicial

from .aumento import aumentar
from .secuencias import con_geometria


@dataclass
class Estandar:
    media: np.ndarray
    desv: np.ndarray

    @staticmethod
    def ajustar(X):
        plano = X.reshape(-1, X.shape[-1])
        return Estandar(plano.mean(axis=0), plano.std(axis=0) + 1e-6)

    def __call__(self, X):
        return (X - self.media) / self.desv


@dataclass
class ConfigGRU:
    oculta: int = 128
    epocas: int = 60
    lote: int = 32
    eta: float = 2e-3
    mu: float = 1e-5
    aumentar: bool = True
    columnas_fuera: tuple = ()  # ablaciones: se ponen en cero después del aumento
    geometria: bool = False  # agregar ángulos y distancias de los dedos (secuencias.con_geometria)
    apagar: float = 0.0  # aumento: probabilidad de borrar una mano de un cuadro
    intensidad: float = 1.0  # aumento: multiplica los rangos de tiempo, posición y giro
    invertir: bool = False  # leer la seña al revés en el tiempo (otro punto de vista para un ensamble)
    semilla: int = 0


@dataclass
class ConfigMLP:
    anchos_ocultos: tuple = (256, 128)
    epocas: int = 60
    lote: int = 32
    eta: float = 0.02
    mu: float = 1e-4
    aumentar: bool = True
    semilla: int = 0


@dataclass
class ConfigLineal:
    geometria: bool = True
    tramos: tuple = (2, 3)  # además, la media de cada mitad y de cada tercio de la seña
    lam_por_columna: float = 0.3  # λ = lam_por_columna · número de columnas del resumen
    copias_aumentadas: int = 0  # copias del entrenamiento con aumento de datos
    semilla: int = 0


def softmax_filas(S):
    S = S - S.max(axis=1, keepdims=True)
    E = np.exp(S)
    return E / E.sum(axis=1, keepdims=True)


def combinar(probabilidades, pesos):
    """softmax(Σ w_i log P_i). Como log softmax(z) = z − (una constante por
    fila), esto es lo mismo que softmax(Σ w_i z_i): el ensamble entero es una
    sola capa softmax sobre los resúmenes de los miembros puestos uno tras
    otro (así lo corre y lo adapta la página)."""
    piso = np.finfo(float).tiny  # solo evita log(0) si una probabilidad se fue a cero por redondeo
    return softmax_filas(sum(w * np.log(np.maximum(P, piso)) for P, w in zip(probabilidades, pesos)))


def resumen_temporal(X, tramos=()):
    """(n, T, D) → (n, (4 + Σ tramos)·D): media, desviación, mínimo y máximo de
    cada columna en el tiempo y, para cada número de tramos m, la media de cada
    uno de los m pedazos iguales de la seña (el orden: qué pasa al inicio y qué
    al final)."""
    partes = [X.mean(axis=1), X.std(axis=1), X.min(axis=1), X.max(axis=1)]
    for m in tramos:
        cortes = np.linspace(0, X.shape[1], m + 1).astype(int)
        partes += [X[:, a:b].mean(axis=1) for a, b in zip(cortes[:-1], cortes[1:])]
    return np.concatenate(partes, axis=1)


def sin_columnas(X, columnas):
    if not columnas:
        return X
    X = X.copy()
    X[:, :, list(columnas)] = 0
    return X


class ModeloGRU:
    def __init__(self, config=ConfigGRU()):
        self.config = config

    def entrada(self, X):
        """De la secuencia (n, T, D) a lo que lee la red, antes de estandarizar.
        Va después del aumento: las columnas quitadas se vuelven a poner en cero
        (o la estandarización, con desviación ≈ 0, las haría enormes) y la
        geometría se calcula sobre la mano ya aumentada."""
        c = self.config
        X = sin_columnas(X, c.columnas_fuera)
        if c.geometria:
            X = con_geometria(X)
        return X[:, ::-1] if c.invertir else X

    def ajustar(self, X, y, K, al_terminar_epoca=None):
        c = self.config
        self.estandar = Estandar.ajustar(self.entrada(X))
        rng = np.random.default_rng(c.semilla)
        red = recurrente.gru_inicial(self.estandar.media.size, c.oculta, K, c.semilla)
        opt = recurrente.Adam(eta=c.eta)
        for epoca in range(c.epocas):
            Xe = self.entrada(aumentar(X, rng, c.apagar, c.intensidad) if c.aumentar else X)
            Xe = np.transpose(self.estandar(Xe), (1, 2, 0))  # T × D × n
            Y = np.eye(K)[:, y]
            orden = rng.permutation(len(y))
            for i in range(0, len(y), c.lote):
                idx = orden[i:i + c.lote]
                _, g = recurrente.gradiente(red, Xe[:, :, idx], Y[:, idx], c.mu)
                opt.paso(red.p, g)
            if al_terminar_epoca:
                self.red = red
                al_terminar_epoca(epoca, self)
        self.red = red
        return self

    def probabilidades(self, X):
        """(n, K)."""
        Xe = np.transpose(self.estandar(self.entrada(X)), (1, 2, 0))
        return np.concatenate([recurrente.predecir(self.red, Xe[:, :, i:i + 512]).T
                               for i in range(0, Xe.shape[2], 512)])


class ModeloLineal:
    """Ridge sobre el resumen temporal: W = (AᵀA + λI)⁻¹ AᵀY con A estandarizada
    y Y en one-hot. Resume la seña completa, así que no le afectan los cuadros
    perdidos ni que la seña vaya más rápido o más lento, y se equivoca en
    cosas distintas que la GRU. Sus puntuaciones se dividen entre su desviación
    en el entrenamiento para usarlas como logits."""

    def __init__(self, config=ConfigLineal()):
        self.config = config

    def resumen(self, X):
        return resumen_temporal(con_geometria(X) if self.config.geometria else X, self.config.tramos)

    def ajustar(self, X, y, K, al_terminar_epoca=None):
        c = self.config
        rng = np.random.default_rng(c.semilla)
        X = np.concatenate([X] + [aumentar(X, rng) for _ in range(c.copias_aumentadas)])
        y = np.tile(y, c.copias_aumentadas + 1)
        F = self.resumen(X)
        self.estandar = Estandar.ajustar(F)
        A = self.estandar(F)
        Y = np.eye(K)[y]
        lam = c.lam_por_columna * A.shape[1]
        self.W = np.linalg.solve(A.T @ A + lam * np.eye(A.shape[1]), A.T @ (Y - Y.mean(axis=0)))
        self.b = Y.mean(axis=0)
        self.escala = float((A @ self.W + self.b).std())
        return self

    def logits(self, X):
        return (self.estandar(self.resumen(X)) @ self.W + self.b) / self.escala

    def probabilidades(self, X):
        return softmax_filas(self.logits(X))


class ModeloEnsamble:
    """Miembros (fábrica, peso) que se entrenan por separado y se combinan con `combinar`."""

    def __init__(self, miembros):
        self.miembros = miembros

    def ajustar(self, X, y, K, al_terminar_epoca=None):
        self.modelos = [fabrica().ajustar(X, y, K) for fabrica, _ in self.miembros]
        return self

    def probabilidades(self, X):
        return combinar([m.probabilidades(X) for m in self.modelos], [w for _, w in self.miembros])


class ModeloMLP:
    def __init__(self, config=ConfigMLP()):
        self.config = config

    def ajustar(self, X, y, K, al_terminar_epoca=None):
        c = self.config
        self.estandar = Estandar.ajustar(X)
        rng = np.random.default_rng(c.semilla)
        anchos = (X.shape[1] * X.shape[2], *c.anchos_ocultos, K)
        red = red_inicial(anchos, ("relu",) * len(c.anchos_ocultos) + ("softmax",), c.semilla)
        Y = np.eye(K)[:, y]
        for epoca in range(c.epocas):
            Xe = aumentar(X, rng) if c.aumentar else X
            plano = self.estandar(Xe).reshape(len(y), -1).T
            red, _ = entrenar_densa(red, plano, Y, c.eta, EntropiaCruzada(), Castigo(c.mu), 1, c.lote,
                                    c.semilla + epoca)
            if al_terminar_epoca:
                self.red = red
                al_terminar_epoca(epoca, self)
        self.red = red
        return self

    def probabilidades(self, X):
        return predecir_densa(self.red, self.estandar(X).reshape(len(X), -1).T).T


class ModeloSklearn:
    """Envuelve un clasificador de scikit-learn sobre la secuencia aplanada."""

    def __init__(self, clase, **parametros):
        self.clase, self.parametros = clase, parametros

    def ajustar(self, X, y, K, al_terminar_epoca=None):
        self.estandar = Estandar.ajustar(X)
        self.K = K
        self.modelo = self.clase(**self.parametros).fit(self.estandar(X).reshape(len(X), -1), y)
        return self

    def probabilidades(self, X):
        plano = self.estandar(X).reshape(len(X), -1)
        P = np.zeros((len(X), self.K))
        if hasattr(self.modelo, "predict_proba"):
            P[:, self.modelo.classes_] = self.modelo.predict_proba(plano)
        else:
            P[np.arange(len(X)), self.modelo.predict(plano)] = 1
        return P


# El modelo de la página, elegido en P8: 6 GRU con geometría y cuadros apagados (3
# semillas, leyendo la seña hacia adelante y hacia atrás) y la cabeza lineal con
# aumento, mitad y mitad (pesos fijados de antemano).
GRUS_PAGINA = tuple(partial(ModeloGRU, ConfigGRU(geometria=True, apagar=0.15, invertir=invertir, semilla=s))
                    for invertir in (False, True) for s in range(3))
MIEMBROS_PAGINA = (*((gru, 0.5 / len(GRUS_PAGINA)) for gru in GRUS_PAGINA),
                   (partial(ModeloLineal, ConfigLineal(copias_aumentadas=4)), 0.5))
MODELO_PAGINA = partial(ModeloEnsamble, MIEMBROS_PAGINA)

# Fábricas con partial (no lambdas) para que se puedan mandar a otros procesos.
MODELOS = {
    "knn": partial(ModeloSklearn, KNeighborsClassifier, n_neighbors=1),
    "logistica": partial(ModeloSklearn, LogisticRegression, C=0.1, max_iter=2000),
    "svm": partial(ModeloSklearn, SVC, C=10, gamma="scale"),
    "mlp": ModeloMLP,
    "gru": ModeloGRU,
    "lineal": ModeloLineal,
    "pagina": MODELO_PAGINA,
}
