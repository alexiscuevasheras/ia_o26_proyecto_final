"""N7: el aumento que corre el inicio y el fin de una seña (aumento.recortar)."""

import numpy as np

from lsm.palabras.aumento import aumentar, correr_cortes, recortar
from lsm.palabras.secuencias import D, POR_MANO, T


def rampa():
    """Una seña falsa donde cada cuadro vale su número: 0, 1, …, T−1."""
    return np.repeat(np.arange(T, dtype=float)[:, None], 3, axis=1)


def test_sin_correr_queda_igual():
    np.testing.assert_allclose(recortar(rampa(), 0.0, 0.0), rampa())


def test_empezar_antes_repite_el_reposo_y_empezar_tarde_pierde_el_inicio():
    antes = recortar(rampa(), -0.2, 0.0)
    assert (antes[:3, 0] == 0).all()  # los primeros cuadros son copias del primero (el reposo)
    assert antes[-1, 0] == T - 1  # el fin no se movió
    tarde = recortar(rampa(), 0.2, 0.0)
    assert np.isclose(tarde[0, 0], 0.2 * (T - 1))  # empieza ya avanzada la seña
    assert tarde[-1, 0] == T - 1


def test_terminar_antes_pierde_el_final_y_terminar_despues_repite_el_ultimo():
    assert np.isclose(recortar(rampa(), 0.0, -0.2)[-1, 0], 0.8 * (T - 1))
    despues = recortar(rampa(), 0.0, 0.2)
    assert (despues[-3:, 0] == T - 1).all()


def test_al_azar_nunca_se_pasa_del_maximo():
    rng = np.random.default_rng(0)
    for _ in range(200):
        x = correr_cortes(rampa(), rng, 0.17)
        assert -1e-9 <= x[0, 0] <= 0.17 * (T - 1) + 1e-9
        assert 0.83 * (T - 1) - 1e-9 <= x[-1, 0] <= T - 1 + 1e-9


def test_sin_corrimiento_el_aumento_es_el_de_antes():
    """Con corrimiento 0 no se pide ningún número al azar extra: los modelos de
    P8–P10 y sus resultados no cambian."""
    X = np.random.default_rng(1).standard_normal((4, T, D))
    X[:, :, POR_MANO - 1] = X[:, :, 2 * POR_MANO - 1] = 1  # las dos manos presentes
    a = aumentar(X, np.random.default_rng(7), apagar=0.15)
    b = aumentar(X, np.random.default_rng(7), apagar=0.15, corrimiento=0.0)
    np.testing.assert_array_equal(a, b)
    c = aumentar(X, np.random.default_rng(7), apagar=0.15, corrimiento=0.17)
    assert not np.allclose(a, c)


def test_al_calificar_la_presencia_queda_en_0_o_1():
    """Al correr el corte, una mano que aparece a mitad de la seña queda con presencia entre
    0 y 1 por la interpolación; recortar_sena la redondea y apaga lo ausente."""
    from lsm.palabras.aumento import recortar_sena
    x = np.zeros((T, D))
    x[T // 2:, :POR_MANO - 1] = 1.0  # la mano dominante aparece a la mitad
    x[T // 2:, POR_MANO - 1] = 1.0
    y = recortar_sena(x, 0.1, 0.0)
    presencia = y[:, POR_MANO - 1]
    assert set(np.unique(presencia)) <= {0.0, 1.0}
    assert (y[presencia == 0, :POR_MANO] == 0).all()
