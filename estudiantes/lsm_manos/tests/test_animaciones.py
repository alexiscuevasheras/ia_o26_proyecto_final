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


def test_una_glosa_propia_fijada_a_otro_clip_sigue_contando_como_cubierta():
    """PAPA y MAYO usan el canal C por CLIP_FIJO, pero su sesión propia sí se pasó: --min-glosas-propias no debe fallar."""
    glosas = {"YO": {"origen": "propio-p1/sesion/1"}, "PAPA": {"origen": an.CLIP_FIJO["PAPA"]}}
    candidatos = {"YO": [(None, None, None, "propio-p1/sesion/1", 0, 0)],
                  "PAPA": [(None, None, None, "propio-p1/sesion/16", 0, 0), (None, None, None, an.CLIP_FIJO["PAPA"], 0, 0)]}
    an.exigir_cobertura_propia(glosas, 2, candidatos)
    import pytest
    with pytest.raises(ValueError, match="propias: 1; se requieren 2"):
        an.exigir_cobertura_propia(glosas, 2)


def test_los_clips_fijados_son_los_que_eligio_la_integrante():
    """Revisiones del 2026-12-08: PAPÁ con una sola mano (canal C), MAYO y PANTALÓN del canal C, AYUDAR y CONSTRUIR de
    ITESO (los del canal B no sirven), CARPINTERO del canal D y CORRER del canal C."""
    assert an.CLIP_FIJO == {
        "PAPA": "canal-C/Zav7eyTr6po/00", "MAYO": "canal-C/dkLoFfU4uio/00", "PANTALON": "canal-C/_cxw20l5pz0/02",
        "AYUDAR": "iteso-0/Ayudar/32", "CONSTRUIR": "iteso-1/Construir/2_1", "CARPINTERO": "canal-D/bDt77K_llS8/00",
        "CORRER": "canal-C/SDySXhAhJTA/00"}
    assert not set(an.CLIP_FIJO) & set(an.REPETICION_FIJA), "cada glosa se fija de una sola forma"


def test_el_clip_fijo_gana_aunque_otra_fuente_tenga_mas_prioridad():
    """CLIP_FIJO le gana incluso a una grabación propia. Si el clip fijado no está entre las candidatas (no se pasó
    su .npz), decide la regla normal y clips_fijos_faltantes lo reporta para el aviso."""
    X = np.zeros((16, 3))
    propia = (an.prioridad_de("propio", "propio-p1"), X, None, "propio-p1/sesion/0016", 0, 2)
    papa_c = (an.prioridad_de("canal", "canal-C"), X, None, an.CLIP_FIJO["PAPA"], 1, 0)
    otra_c = (an.prioridad_de("canal", "canal-C"), X, None, "canal-C/tz4EH6uNSxY/01", 0, 2)
    assert an.elegir_de_glosa("PAPA", [propia, otra_c, papa_c])[3] == an.CLIP_FIJO["PAPA"]
    assert an.elegir_de_glosa("PAPA", [propia, otra_c])[3] == "propio-p1/sesion/0016"
    assert an.elegir_de_glosa("MAMA", [papa_c, propia])[3] == "propio-p1/sesion/0016", "sin fijar decide la prioridad"
    assert an.clips_fijos_faltantes({"PAPA": [propia, otra_c], "MAMA": [propia]}) == [("PAPA", an.CLIP_FIJO["PAPA"])]
    assert an.clips_fijos_faltantes({"PAPA": [otra_c, papa_c]}) == []


def _candidatos_falsos(monkeypatch, filas, F=10):
    """candidatos_por_glosa sobre un .npz falso. `filas` = [(dataset, persona, clase, ident, altura)]: F cuadros por
    seña con las dos manos siempre `altura` bajo el centro (centro 0 y escala 1: 1.5 queda más abajo que ARRIBA)."""
    n = len(filas)
    manos = np.full((n * F, 2, 21, 3), 0.5)
    manos[..., 1] = np.repeat([f[4] for f in filas], F)[:, None, None]
    z = {"cuerpo": np.zeros((n * F, 33, 4)), "manos": manos, "cuerpo_3d": np.zeros((n * F, 33, 3)),
         "manos_3d": np.full((n * F, 2, 21, 3), np.nan), "inicio": np.arange(n + 1) * F, "aspecto": np.ones(n),
         "dataset": np.array([f[0] for f in filas]), "persona": np.array([f[1] for f in filas]),
         "clase": np.array([f[2] for f in filas]), "ident": np.array([f[3] for f in filas])}
    sin_cambio = lambda cuerpo, m, aspecto, respaldo=None: (
        m, np.zeros(2), 1.0, np.where(np.isfinite(m[:, :, 0, 0]), np.array([0, 1]), -1))
    monkeypatch.setattr(an, "leer_secuencias", lambda ruta: z)
    monkeypatch.setattr(an, "leer_vocabulario", dict)
    monkeypatch.setattr(an, "dominancia_por_persona", lambda z, personas, respaldo: {p: 1 for p in personas})
    monkeypatch.setattr(an, "con_lado_de_la_pose", sin_cambio)
    monkeypatch.setattr(an, "preparar_sena", sin_cambio)
    monkeypatch.setattr(an, "sin_mano_ajena", lambda cuerpo, m: m)
    monkeypatch.setattr(an, "secuencia", lambda *args, **kwargs: np.zeros((16, 4)))
    return an.candidatos_por_glosa(["falso.npz"])


def test_un_clip_fijado_entra_aunque_la_mano_no_se_levante(monkeypatch):
    """PANTALÓN se hace a la altura de la cadera: el filtro de mano levantada (MINIMO_ARRIBA) lo quitaba. Fijado entra;
    otro igual de abajo y sin fijar se sigue quitando."""
    assert an.CLIP_FIJO["PANTALON"] == "canal-C/_cxw20l5pz0/02"
    candidatos = _candidatos_falsos(monkeypatch, [("canal", "C", "PANTALON", "_cxw20l5pz0/02", 1.5),
                                                  ("canal", "C", "FALDA", "otro/00", 1.5)])
    assert [c[3] for c in candidatos["PANTALON"]] == ["canal-C/_cxw20l5pz0/02"]
    assert "FALDA" not in candidatos


def test_un_clip_fijado_de_conadis_entra_aunque_no_este_en_conadis_en_avatar(monkeypatch):
    """El filtro de CONADIS (solo las glosas de CONADIS_EN_AVATAR) tampoco quita un clip fijado; uno sin fijar, sí."""
    monkeypatch.setitem(an.CLIP_FIJO, "HOLA", "conadis-1/hola/00")
    assert "HOLA" not in an.CONADIS_EN_AVATAR and "ADIOS" not in an.CONADIS_EN_AVATAR
    candidatos = _candidatos_falsos(monkeypatch, [("conadis", "1", "HOLA", "hola/00", 0.5),
                                                  ("conadis", "1", "ADIOS", "adios/00", 0.5)])
    assert [c[3] for c in candidatos["HOLA"]] == ["conadis-1/hola/00"]
    assert "ADIOS" not in candidatos


def test_un_clip_fijado_de_los_canales_b_o_c_se_usa_entero(monkeypatch):
    """PANTALÓN acaba con las manos en la cadera: sin_reposo_largo le quitaba la bajada. Un clip fijado del B o del C ya
    viene cortado a la seña y se usa entero; el D (CARPINTERO trae 1.2 s de reposo), ITESO y los no fijados se recortan."""
    candidatos = _candidatos_falsos(monkeypatch, [("canal", "C", "PANTALON", "_cxw20l5pz0/02", 1.5),
                                                  ("canal", "D", "CARPINTERO", "bDt77K_llS8/00", 0.5),
                                                  ("canal", "C", "FALDA", "otro/00", 0.5)])
    entero = {glosa: lista[0][2][-1] for glosa, lista in candidatos.items()}
    assert entero == {"PANTALON": True, "CARPINTERO": False, "FALDA": False}
    # Las manos arriba los primeros 4 cuadros y abajo los otros 10: recortado quedan 4 + 3 de margen; entero, los 14.
    manos = np.full((14, 2, 21, 3), 0.5)
    manos[4:, :, :, 1] = 1.5
    manos_3d = np.full((14, 2, 21, 3), np.nan)
    assert len(an.clip_de_muestra(manos, manos_3d, np.zeros(2), 1.0, False, "canal")) == 7
    assert len(an.clip_de_muestra(manos, manos_3d, np.zeros(2), 1.0, False, "canal", True)) == 14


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
