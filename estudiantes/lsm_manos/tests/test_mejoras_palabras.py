"""Piezas de P8: geometría de la mano, cuadros apagados, cabeza lineal y ensamble."""

from functools import partial

import numpy as np

from lsm.palabras.aumento import apagar_cuadros
from lsm.palabras.modelos import (ConfigGRU, ConfigLineal, ModeloEnsamble, ModeloGRU, ModeloLineal, combinar,
                                  resumen_temporal, softmax_filas)
from lsm.palabras.secuencias import D, D_CON_GEOMETRIA, POR_MANO, con_geometria, geometria_de_mano


def _forma(rng):
    return rng.normal(0, 1, 60)


def test_la_geometria_no_cambia_con_giro_ni_escala():
    rng = np.random.default_rng(0)
    forma = _forma(rng).reshape(20, 3)
    a = np.deg2rad(37)
    giro = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    g = geometria_de_mano(forma.reshape(60), np.array(1.0))
    angulos_girados = geometria_de_mano((2.5 * forma @ giro.T).reshape(60), np.array(1.0))
    np.testing.assert_allclose(angulos_girados[:15], g[:15], atol=1e-5)  # ángulos: iguales (salvo el ε)
    np.testing.assert_allclose(angulos_girados[15:], 2.5 * g[15:], rtol=1e-9)  # distancias: escalan


def test_una_mano_ausente_tiene_geometria_cero_y_la_entrada_se_conserva():
    rng = np.random.default_rng(1)
    x = rng.normal(0, 1, (16, D))
    x[:, 62], x[:, POR_MANO + 62] = 1, 0
    ampliada = con_geometria(x)
    assert ampliada.shape == (16, D_CON_GEOMETRIA)
    np.testing.assert_array_equal(ampliada[:, :D], x)
    assert np.all(ampliada[:, D + 30:] == 0) and np.all(ampliada[:, D:D + 30] != 0)


def test_apagar_cuadros_borra_manos_enteras():
    rng = np.random.default_rng(2)
    x = rng.normal(0, 1, (200, D))
    x[:, [62, POR_MANO + 62]] = 1
    apagado = apagar_cuadros(x.copy(), 0.3, rng)
    for b in (0, POR_MANO):
        borrados = apagado[:, b + 62] == 0
        assert 0.15 < borrados.mean() < 0.45
        assert np.all(apagado[borrados, b:b + POR_MANO] == 0)
        np.testing.assert_array_equal(apagado[~borrados, b:b + POR_MANO], x[~borrados, b:b + POR_MANO])


def test_resumen_temporal_con_tramos():
    X = np.arange(2 * 6 * 1, dtype=float).reshape(2, 6, 1)
    F = resumen_temporal(X, tramos=(2, 3))
    assert F.shape == (2, 4 + 2 + 3)
    np.testing.assert_allclose(F[0], [2.5, np.std(np.arange(6)), 0, 5, 1, 4, 0.5, 2.5, 4.5])


def _datos_separables(rng, n=60, K=3):
    y = np.arange(n) % K
    X = rng.normal(0, 0.3, (n, 8, D))
    X[:, :, 0] += y[:, None]  # la muñeca dominante se mueve distinto en cada clase
    X[:, :, [62, POR_MANO + 62]] = 1
    return X, y


def test_la_cabeza_lineal_aprende_un_problema_facil():
    rng = np.random.default_rng(3)
    X, y = _datos_separables(rng)
    modelo = ModeloLineal(ConfigLineal(copias_aumentadas=1)).ajustar(X, y, 3)
    P = modelo.probabilidades(X)
    assert np.mean(P.argmax(axis=1) == y) > 0.9
    np.testing.assert_allclose(P.sum(axis=1), 1)


def test_combinar_es_una_softmax_de_logits_sumados():
    rng = np.random.default_rng(4)
    z1, z2 = rng.normal(0, 3, (5, 7)), rng.normal(0, 3, (5, 7))
    np.testing.assert_allclose(combinar([softmax_filas(z1), softmax_filas(z2)], [0.3, 0.7]),
                               softmax_filas(0.3 * z1 + 0.7 * z2), atol=1e-12)


def test_el_ensamble_combina_a_sus_miembros():
    rng = np.random.default_rng(5)
    X, y = _datos_separables(rng, n=30)
    miembros = ((partial(ModeloGRU, ConfigGRU(oculta=8, epocas=2, geometria=True, apagar=0.15)), 0.5),
                (partial(ModeloLineal, ConfigLineal()), 0.5))
    ensamble = ModeloEnsamble(miembros).ajustar(X, y, 3)
    gru, lineal = ensamble.modelos
    np.testing.assert_allclose(ensamble.probabilidades(X),
                               combinar([gru.probabilidades(X), lineal.probabilidades(X)], [0.5, 0.5]))
