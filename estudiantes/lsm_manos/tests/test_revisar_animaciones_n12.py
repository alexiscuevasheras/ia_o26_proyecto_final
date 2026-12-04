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
