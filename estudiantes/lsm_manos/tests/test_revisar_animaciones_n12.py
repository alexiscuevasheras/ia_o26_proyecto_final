"""N12: las medidas nuevas de revisar_animaciones (giros bruscos, volteos y huecos cortos)."""

import numpy as np

from lsm.palabras.revisar_animaciones import HUECO_CORTO, giros_y_volteos, huecos

MANO = np.zeros((21, 3))
MANO[5], MANO[9], MANO[17] = [0.03, 0.08, 0], [0, 0.09, 0], [-0.03, 0.07, 0]


def girada(grados):
    a = np.radians(grados)
    R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    return (MANO @ R.T).tolist()


def clip(manos_derecha):
    return {"cuadros": [{"cuerpo": [], "manos": [None, m]} for m in manos_derecha]}


def test_un_giro_suave_no_cuenta_y_un_volteo_si():
    suave = clip([girada(g) for g in range(0, 100, 10)])  # 10° por cuadro
    assert giros_y_volteos(suave) == (0, 0)
    volteo = clip([girada(0), girada(5), girada(170), girada(10), girada(15)])
    assert giros_y_volteos(volteo) == (2, 1)  # va (>60°) y regresa (>60°); el que regresa no es volteo


def test_un_giro_brusco_que_se_queda_no_es_volteo():
    assert giros_y_volteos(clip([girada(0), girada(90), girada(95)])) == (1, 0)


def test_los_huecos_cortos_son_los_que_tienen_mano_a_los_dos_lados():
    m = girada(0)
    manos = [None, None, m, None, None, m] + [None] * (HUECO_CORTO + 1) + [m, None]
    sin, cortos = huecos(clip(manos))
    assert sin == manos.count(None) + len(manos)  # la mano izquierda nunca está
    assert cortos == 2  # solo el hueco de 2; el de 7 es largo y los de las orillas no tienen dos lados


# ---------- Los arreglos de animaciones.py ----------

from lsm.palabras.animaciones import HUECO_CORTO as HUECO, huecos_cortos, interpolar_manos, sin_volteos


def test_sin_volteos_quita_solo_el_cuadro_que_va_y_regresa():
    formas = np.array([girada(g) for g in (0, 5, 170, 10, 15, 100, 105)])
    limpio = sin_volteos(formas, np.ones(len(formas), bool))
    assert limpio.tolist() == [True, True, False, True, True, True, True]  # 15→100 se queda: no regresa


def test_huecos_cortos_con_mano_a_los_dos_lados():
    presente = np.array([0, 1, 0, 0, 1] + [0] * (HUECO + 1) + [1, 0], bool)
    assert huecos_cortos(presente).tolist() == [False, False, True, True] + [False] * (HUECO + 4)


def test_interpolar_manos_gira_en_el_hueco_sin_aplastar():
    formas = np.full((5, 2, 21, 3), np.nan)
    formas[0, 1], formas[4, 1] = girada(0), girada(120)
    lleno = interpolar_manos(formas)
    for t, g in zip(range(5), (0, 30, 60, 90, 120)):
        np.testing.assert_allclose(lleno[t, 1], girada(g), atol=1e-9)
    assert np.isnan(lleno[:, 0]).all()  # la mano que nunca se vio sigue sin forma
