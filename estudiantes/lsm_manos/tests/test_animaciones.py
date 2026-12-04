"""Limpieza de trayectorias del avatar (src/lsm/palabras/animaciones.py)."""

import numpy as np

from lsm.palabras import animaciones as an

from lsm.palabras.animaciones import (CABEZA_CENTRO, CORONILLA, adelante_para_no_atravesar, con_quiralidad, con_rampas_al_reposo, descruzar,
                                      en_espacio_de_senas, extremos_en_reposo, reposo, sin_rachas_cortas,
                                      profundidad, quiralidad, sin_saltos)


def test_quita_detecciones_sueltas():
    presente = np.array([0, 1, 0, 1, 1, 1, 0, 1], bool)
    assert sin_rachas_cortas(presente).tolist() == [False, False, False, True, True, True, False, False]


def test_quita_un_salto_aislado():
    trayectoria = np.zeros((8, 3))
    trayectoria[4] = [0.5, 0.5, 0.0]
    assert sin_saltos(trayectoria, np.ones(8, bool)).tolist() == [True] * 4 + [False] + [True] * 3


def test_sale_del_reposo_y_vuelve_en_vez_de_congelarse():
    presente = np.zeros(20, bool)
    presente[8:12] = True
    arriba = np.tile([0.0, 0.0, 0.3], (20, 1))
    t = con_rampas_al_reposo(arriba, presente, 1)
    assert np.allclose(t[0], reposo(1)) and np.allclose(t[-1], reposo(1))
    assert np.allclose(t[8:12], arriba[8:12])


def test_la_muneca_no_pasa_de_la_coronilla():
    assert en_espacio_de_senas(np.array([0.0, 0.5, 0.3]))[1] == CORONILLA


def test_empuja_la_mano_fuera_de_la_cabeza_y_del_torso():
    assert adelante_para_no_atravesar(np.array([CABEZA_CENTRO])) > 0.1
    assert adelante_para_no_atravesar(np.array([[0.0, -0.2, 0.05]])) > 0
    assert adelante_para_no_atravesar(np.array([[0.0, 0.22, 0.3]])) == 0


def test_cuenta_los_extremos_en_reposo():
    manos = np.full((5, 2, 21, 3), np.nan)
    manos[:, 1, 0, 1] = [1.5, 0.2, 0.1, 0.2, 1.4]  # abajo, arriba, abajo
    assert extremos_en_reposo(manos, np.zeros(2), 1.0, 1) == 2
    manos[:, 1, 0, 1] = -0.5  # siempre arriba de los hombros
    assert extremos_en_reposo(manos, np.zeros(2), 1.0, 1) == 0


def puno_derecho():
    """Mano derecha en ejes del avatar (x a la izquierda de la persona), palma a la
    cámara y dedos arriba: el índice queda hacia el centro (+x) y las puntas,
    dobladas hacia la palma (+z)."""
    mano = np.zeros((21, 3))
    nudillos = {5: 0.03, 9: 0.0, 13: -0.015, 17: -0.03}
    for base, x in nudillos.items():
        mano[base] = [x, 0.09, 0.0]
        mano[base + 1:base + 4] = [[x, 0.11, 0.02], [x, 0.09, 0.04], [x, 0.07, 0.04]]
    mano[1:5] = [[0.03, 0.02, 0.01], [0.05, 0.04, 0.02], [0.04, 0.06, 0.04], [0.02, 0.07, 0.05]]
    return mano


def test_la_quiralidad_distingue_derecha_de_izquierda():
    derecha = puno_derecho()
    assert quiralidad(derecha) > 0.1
    assert quiralidad(derecha * [-1, 1, 1]) < -0.1  # su espejo es una mano izquierda


def test_corrige_una_mano_del_lado_equivocado_sin_mover_la_palma():
    izquierda = puno_derecho() * [-1, 1, 1]
    corregida = con_quiralidad(izquierda, derecha=True)
    assert quiralidad(corregida) > 0.1
    np.testing.assert_allclose(corregida[[0, 5, 17]], izquierda[[0, 5, 17]], atol=1e-12)  # la palma se queda
    assert np.array_equal(con_quiralidad(izquierda, derecha=False), izquierda)


def test_una_mano_que_apunta_a_la_camara_sigue_apuntando_a_la_camara():
    """N12: reflejar z la dejaba apuntando al pecho (HACER, «mano caída»)."""
    izquierda = puno_derecho() * [-1, 1, 1]
    # Girarla para que los nudillos apunten a la cámara (+z en ejes del avatar).
    a = np.radians(80)
    R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    hacia_camara = izquierda @ R.T
    eje = hacia_camara[9] - hacia_camara[0]
    assert eje[2] > 0.5 * np.linalg.norm(eje)
    corregida = con_quiralidad(hacia_camara, derecha=True)
    nuevo = corregida[9] - corregida[0]
    assert quiralidad(corregida) > 0.1
    assert np.dot(nuevo, eje) / (np.linalg.norm(nuevo) * np.linalg.norm(eje)) > 0.9


def test_la_mano_a_la_altura_de_la_cara_queda_cerca_de_ella():
    nariz_z = 0.10
    assert 0.05 < profundidad(-0.5) - nariz_z < 0.15  # ~12 cm delante de la nariz, como en ITESO
    assert profundidad(1.5) == 0.04  # en reposo, junto al muslo


def test_descruza_las_manos_que_el_seguimiento_intercambio():
    # Manos en ejes de MediaPipe: EJES = (1, −1, −1) es una rotación, no cambia la quiralidad.
    derecha_img, izquierda_img = puno_derecho() * [1, -1, -1], puno_derecho() * [-1, -1, -1]
    manos_3d = np.stack([derecha_img, izquierda_img])[None]  # brazo 0 con la derecha: cruzadas
    manos = np.zeros((1, 2, 21, 3))
    manos[0, 0, 0, 0], manos[0, 1, 0, 0] = 0.4, 0.6  # y la del brazo derecho a la derecha de la imagen
    m, m3 = descruzar(manos, manos_3d)
    assert np.array_equal(m3[0, 1], derecha_img) and m[0, 1, 0, 0] == 0.4
    manos[0, 0, 0, 0], manos[0, 1, 0, 0] = 0.6, 0.4  # sin cruzarse en la imagen no se toca
    assert np.array_equal(descruzar(manos, manos_3d)[1], manos_3d)


def test_el_video_propio_pasa_a_15_fps_y_solo_las_fotos_de_uaemex_se_estiran():
    assert an.cuadros_del_clip("uaemex", 14) == an.CUADROS_UAEMEX
    assert an.cuadros_del_clip("propio", 60) == 30  # 2 s a 30 fps → 2 s a 15 fps
    assert an.cuadros_del_clip("iteso", 40) is None


def test_lo_propio_se_prefiere_sobre_iteso_y_uaemex():
    assert an.PRIORIDAD["propio"] > an.PRIORIDAD["iteso"] > an.PRIORIDAD["uaemex"]
    X = np.zeros((16, 3))
    candidatos = [(an.PRIORIDAD["uaemex"], X, None, "uaemex-01/clip", 0, 2),
                  (an.PRIORIDAD["propio"], X, None, "propio-p1/sesion", 1, 0)]
    assert an.elegir_candidato(candidatos)[3] == "propio-p1/sesion"
    assert an.elegir_candidato(candidatos[::-1])[3] == "propio-p1/sesion"


def test_no_exporta_si_faltan_grabaciones_propias():
    glosas = {"YO": {"origen": "propio-p1/sesion/1"},
              "COMER": {"origen": "uaemex-02/clip/3"}}
    assert an.contar_origenes(glosas) == {"propio": 1, "uaemex": 1}
    an.exigir_cobertura_propia(glosas, 1)
    import pytest
    with pytest.raises(ValueError, match="propias: 1; se requieren 2"):
        an.exigir_cobertura_propia(glosas, 2)


def test_remuestrear_manos_gira_la_mano_sin_encogerla():
    rng = np.random.default_rng(0)
    mano = rng.normal(size=(21, 3)) * 0.03
    mano[0] = 0
    mano[9] = [0, 0.09, 0]
    giro = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float)  # 90° en y, luego 90° en x
    giro = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float) @ giro
    formas = np.stack([np.stack([mano, mano]), np.stack([mano @ giro.T, mano @ giro.T])])
    medio = an.remuestrear_manos(formas, 3)[1, 0]
    lineal = an.remuestrear_en_tiempo(formas, 3)[1, 0]
    largo = np.linalg.norm(mano[9] - mano[0])
    assert abs(np.linalg.norm(medio[9] - medio[0]) - largo) < 1e-6  # el slerp conserva la mano
    assert np.linalg.norm(lineal[9] - lineal[0]) < 0.9 * largo  # el promedio la encogía
    np.testing.assert_allclose(an.remuestrear_manos(formas, 3)[[0, 2]], formas, atol=1e-9)  # los extremos no cambian
