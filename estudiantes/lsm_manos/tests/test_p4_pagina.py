"""P4 con el modelo de la página (N3): las métricas y la curva, con una capa de salida falsa."""

import numpy as np

from lsm.palabras.experimentos import p4_adaptacion as p4


def test_solo_sus_glosas_quita_a_las_demas_de_la_competencia():
    params = {"V": np.eye(3), "c": np.zeros(3)}
    R = np.array([[0.0, 1.0, 0.9], [0.0, 0.2, 1.0]])  # la 1.ª gana la glosa 1; la 2.ª, la 2
    y = np.array([2, 2])
    assert p4.aciertos_pagina(params, R, y)[0] == 0.5
    assert p4.aciertos_pagina(params, R, y, columnas=[0, 2])[0] == 1.0


def test_la_curva_parte_del_modelo_sin_tocar_y_adaptar_ayuda():
    rng = np.random.default_rng(0)
    K, D, por_glosa = 6, 4, 10
    y = np.repeat([1, 3, 4], por_glosa)
    R = rng.normal(0, 1, (len(y), D)) + 3 * np.eye(D)[y % D]  # cada glosa en su dirección
    modelo = {"glosas": [f"G{k}" for k in range(K)], "grus": [], "tcns": [],
              "params": {"V": rng.normal(0, 0.1, (K, D)).tolist(), "c": [0.0] * K}}
    curva, evaluadas = p4.curva_de_persona_pagina(modelo, R, y)
    assert evaluadas == 3 * (por_glosa - p4.K_MAXIMO)
    for k in curva:
        assert curva[k]["top1_solo_sus_glosas"] >= curva[k]["top1"]
    assert curva["5"]["top1"] > curva["0"]["top1"]
