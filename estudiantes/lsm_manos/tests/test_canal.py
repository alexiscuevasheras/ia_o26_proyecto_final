"""Videos del canal de enseñanza de LSM (alias B): el manifiesto y cómo se leen sus señas."""

import json
from pathlib import Path

import pytest

from lsm.palabras import conjunto
from lsm.palabras.extraer import muestras_canal

MANIFIESTO = Path(__file__).resolve().parent.parent / "resultados" / "canal_lsm_anotaciones.json"


def test_el_manifiesto_es_coherente():
    datos = json.loads(MANIFIESTO.read_text())
    glosas = {fila["glosa"] for fila in conjunto.leer_vocabulario().values()}
    for v in datos["videos"]:
        assert v["interprete"] in datos["interpretes"] and len(v["interprete"]) == 1, "solo alias"
        assert v["url"].endswith(v["id"])
        tramos = []
        for s in v["senas"]:
            assert s["glosa"] in glosas, s["glosa"]
            assert 0 <= s["t_inicio"] < s["t_fin"]
            if "parte_de" in s:  # p. ej. BUENOS, la primera parte de BUENOS-DIAS: va dentro de su tramo
                padre = [x for x in v["senas"] if x["glosa"] == s["parte_de"]]
                assert padre and padre[0]["t_inicio"] <= s["t_inicio"] and s["t_fin"] <= padre[0]["t_fin"], s
                continue
            tramos.append((s["t_inicio"], s["t_fin"]))
        distintos = sorted(set(tramos))
        for (a1, b1), (a2, b2) in zip(distintos, distintos[1:]):
            assert b1 <= a2, "dos señas distintas no pueden traslaparse"
    texto = MANIFIESTO.read_text().lower()
    assert "nombre\"" not in texto


def test_una_muestra_por_sena_con_su_tramo(tmp_path):
    manifiesto = tmp_path / "m.json"
    manifiesto.write_text(json.dumps({"videos": [{"id": "abc", "url": "https://x/abc", "interprete": "B", "senas": [
        {"glosa": "YO", "texto": "YO", "t_inicio": 1.0, "t_fin": 2.0},
        {"glosa": "TU", "texto": "TÚ", "t_inicio": 3.0, "t_fin": 4.5}]}]}))
    m = muestras_canal(manifiesto, carpeta=tmp_path)
    assert [(x.dataset, x.clase, x.persona, x.ident, x.tramo) for x in m] == [
        ("canal", "YO", "B", "abc/00", (1.0, 2.0)), ("canal", "TU", "B", "abc/01", (3.0, 4.5))]
    assert m[0].archivos == (tmp_path / "abc.mp4",) and m[0].recorte is None


def test_la_clase_del_canal_ya_es_la_glosa():
    assert conjunto.glosa_de({}, "canal", "NOSOTROS") == "NOSOTROS"


def _sena_con_una_mano(x):
    """Cinco cuadros con hombros fijos y solo la mano derecha (ranura 1), en x (fracción de la imagen)."""
    import numpy as np
    cuerpo = np.full((5, 33, 4), np.nan)
    cuerpo[:, 11, :2], cuerpo[:, 12, :2] = [0.6, 0.4], [0.4, 0.4]
    cuerpo[:, 23, :2], cuerpo[:, 24, :2] = [0.58, 0.9], [0.42, 0.9]
    manos = np.full((5, 2, 21, 3), np.nan)
    manos[:, 1, :, 0], manos[:, 1, :, 1], manos[:, 1, :, 2] = x, 0.7, 0.0
    manos[:, 1, 9, 1] = 0.62  # palma de largo distinto de cero
    return cuerpo, manos


def test_en_el_canal_la_mano_se_queda_en_el_lado_de_la_pose():
    """Una mano derecha que entra sola cerca del centro, un poco hacia el lado izquierdo de la imagen:
    el seguimiento por continuidad la manda al brazo izquierdo; con el lado de la pose se queda en el derecho."""
    import numpy as np
    from lsm.palabras.animaciones import LADO_DE_LA_POSE_EN, con_lado_de_la_pose
    from lsm.palabras.secuencias import preparar_sena
    assert "canal" in LADO_DE_LA_POSE_EN
    cuerpo, manos = _sena_con_una_mano(0.56)
    _, _, _, origen = preparar_sena(cuerpo, manos, 1.0)
    assert (origen[:, 0] == 1).all(), "si esto cambia, la prueba ya no muestra el problema"
    m, _, _, origen = con_lado_de_la_pose(cuerpo, manos, 1.0)
    assert (origen == [-1, 1]).all()
    assert np.isnan(m[:, 0]).all() and np.isfinite(m[:, 1]).all()


# ---------- Limpieza de manos del canal en extraer.py ----------

def _mano_en(x, y, palma=0.04):
    """21 puntos de una mano 2D chica, con la muñeca en (x, y) y los dedos hacia arriba."""
    import numpy as np
    mano = np.zeros((21, 3), np.float32)
    mano[:, 0] = x + np.linspace(-0.3, 0.3, 21) * palma
    mano[:, 1] = y - np.linspace(0, 1.8, 21) * palma
    mano[0, :2], mano[9, :2] = (x, y), (x, y - palma)
    return mano


def _cuerpo(cuadros=1, izq_visible=True, der_visible=True):
    import numpy as np
    cuerpo = np.full((cuadros, 33, 4), np.nan, np.float32)
    cuerpo[:, 11] = [0.6, 0.4, 0, 1]
    cuerpo[:, 12] = [0.4, 0.4, 0, 1]
    cuerpo[:, 15] = [0.6, 0.75, 0, 1] if izq_visible else [0.7, 1.3, 0, 0.1]
    cuerpo[:, 16] = [0.4, 0.75, 0, 1] if der_visible else [0.3, 1.3, 0, 0.1]
    return cuerpo


def test_fraccion_de_piel_separa_piel_de_tela():
    import numpy as np
    from lsm.palabras.extraer import fraccion_de_piel
    imagen = np.full((100, 100, 3), 245, np.uint8)  # tela blanca
    imagen[:, :50] = (224, 172, 140)  # piel (RGB)
    assert fraccion_de_piel(imagen, _mano_en(0.25, 0.8, 0.1)) == 1.0
    assert fraccion_de_piel(imagen, _mano_en(0.75, 0.8, 0.1)) == 0.0


def test_acomodar_quita_lo_que_esta_lejos_de_las_dos_munecas():
    """PIES: el dibujo del pie en la orilla del video, lejos de las dos muñecas que la pose sí ve."""
    import numpy as np
    from lsm.palabras.extraer import acomodar_manos
    manos = np.full((1, 2, 21, 3), np.nan, np.float32)
    manos[0, 1], manos[0, 0] = _mano_en(0.42, 0.74), _mano_en(0.9, 0.3)
    m, m3 = acomodar_manos(_cuerpo(), manos, manos.copy(), 1.0)
    assert np.isfinite(m[0, 1, 0, 0]) and np.isnan(m[0, 0, 0, 0]) and np.isnan(m3[0, 0, 0, 0])


def test_acomodar_junta_dos_manos_encimadas():
    import numpy as np
    from lsm.palabras.extraer import acomodar_manos
    manos = np.full((1, 2, 21, 3), np.nan, np.float32)
    manos[0, 1], manos[0, 0] = _mano_en(0.42, 0.74), _mano_en(0.425, 0.745)
    m, _ = acomodar_manos(_cuerpo(), manos, manos.copy(), 1.0)
    assert np.isfinite(m[0, 1, 0, 0]) and np.isnan(m[0, 0, 0, 0])


def test_con_manos_juntas_no_se_juntan_las_encimadas():
    """PIES: una mano sobre la otra. Marcada a mano en el manifiesto, la regla de las encimadas no se aplica."""
    import numpy as np
    from lsm.palabras.extraer import acomodar_manos
    manos = np.full((1, 2, 21, 3), np.nan, np.float32)
    manos[0, 1], manos[0, 0] = _mano_en(0.42, 0.74), _mano_en(0.425, 0.745)
    m, _ = acomodar_manos(_cuerpo(), manos, manos.copy(), 1.0, manos_juntas=True)
    assert np.isfinite(m[0, 1, 0, 0]) and np.isfinite(m[0, 0, 0, 0])


def test_tapar_pinta_solo_la_caja():
    import numpy as np
    from lsm.palabras.extraer import tapar
    bgr = np.full((100, 200, 3), 7, np.uint8)
    t = tapar(bgr, ((0.5, 0.2, 1.0, 0.6),))
    assert (t[20:60, 100:200] == 128).all() and (t[:20] == 7).all() and (t[60:] == 7).all() and (t[:, :100] == 7).all()
    assert (bgr == 7).all() and tapar(bgr, ()) is bgr  # no toca el original; sin cajas, igual


def test_el_manifiesto_pasa_tapar_y_manos_juntas(tmp_path):
    manifiesto = tmp_path / "m.json"
    manifiesto.write_text(json.dumps({"videos": [{"id": "abc", "interprete": "B", "senas": [
        {"glosa": "PIES", "t_inicio": 1.0, "t_fin": 2.0, "tapar": [[0.7, 0.2, 0.9, 0.7]], "manos_juntas": True},
        {"glosa": "MANO", "t_inicio": 3.0, "t_fin": 4.0}]}]}))
    pies, otra = muestras_canal(manifiesto, tmp_path)
    assert pies.tapar == ((0.7, 0.2, 0.9, 0.7),) and pies.manos_juntas
    assert otra.tapar == () and not otra.manos_juntas


def test_sin_la_otra_muneca_la_unica_mano_es_la_dominante():
    """Pronombres: la mano izquierda está fuera del cuadro; la mano que quedó en la ranura izquierda es la derecha."""
    import numpy as np
    from lsm.palabras.extraer import acomodar_manos
    manos = np.full((1, 2, 21, 3), np.nan, np.float32)
    manos[0, 0] = _mano_en(0.48, 0.6)
    m, m3 = acomodar_manos(_cuerpo(izq_visible=False, der_visible=False), manos, manos.copy(), 1.0)
    assert np.isnan(m[0, 0, 0, 0]) and np.allclose(m[0, 1], manos[0, 0]) and np.allclose(m3[0, 1], manos[0, 0])


def test_sin_la_otra_muneca_se_queda_la_que_sigue_de_donde_iba():
    """Dos manos con la izquierda fuera del cuadro: la segunda (la cara o el cuello) se va."""
    import numpy as np
    from lsm.palabras.extraer import acomodar_manos
    manos = np.full((2, 2, 21, 3), np.nan, np.float32)
    manos[0, 1] = _mano_en(0.30, 0.50)
    manos[1, 1], manos[1, 0] = _mano_en(0.31, 0.51), _mano_en(0.55, 0.45)
    m, _ = acomodar_manos(_cuerpo(2, izq_visible=False), manos, manos.copy(), 1.0)
    assert np.isnan(m[1, 0, 0, 0]) and np.allclose(m[1, 1], manos[1, 1])
    manos[1, 1], manos[1, 0] = manos[1, 0].copy(), manos[1, 1].copy()  # al revés de ranura: mismo resultado
    m, _ = acomodar_manos(_cuerpo(2, izq_visible=False), manos, manos.copy(), 1.0)
    assert np.isnan(m[1, 0, 0, 0]) and np.allclose(m[1, 1], manos[1, 0])


def test_el_canal_se_extrae_solo_con_piel_y_acomodado():
    from lsm.palabras.extraer import SOLO_PIEL_EN
    from lsm.palabras.animaciones import SIN_MANO_AJENA_EN
    assert "canal" in SOLO_PIEL_EN and "canal" not in SIN_MANO_AJENA_EN


def test_la_piel_tambien_se_reconoce_por_el_color_de_la_cara():
    """En videos con otra luz la piel queda fuera del rango fijo; cerca del color de la cara sí cuenta."""
    import cv2
    import numpy as np
    from lsm.palabras.extraer import fraccion_de_piel
    azulada = np.array([[[190, 137, 148]]], np.uint8)  # (Y, Cr, Cb) de la cara en Días y Meses: Cb fuera del rango fijo
    rgb = np.repeat(np.repeat(cv2.cvtColor(azulada, cv2.COLOR_YCrCb2RGB), 100, 0), 100, 1)
    mano = _mano_en(0.5, 0.8, 0.1)
    assert fraccion_de_piel(rgb, mano) == 0.0
    assert fraccion_de_piel(rgb, mano, cara=(185, 135, 150)) == 1.0
    blanca = np.full((100, 100, 3), 245, np.uint8)  # la tela blanca no se parece a ninguna de las dos
    assert fraccion_de_piel(blanca, mano, cara=(185, 135, 150)) == 0.0


def test_el_canal_gana_a_los_datasets_pero_no_a_nuestras_grabaciones():
    """Las señas del canal se cortaron y revisaron a mano: van antes que ITESO, CONADIS y UAEMex, pero
    después de las grabaciones propias."""
    import numpy as np
    from lsm.palabras import animaciones as an
    assert an.PRIORIDAD["propio"] > an.PRIORIDAD["canal"] > max(an.PRIORIDAD[d] for d in ("iteso", "conadis", "uaemex"))
    X = np.zeros(4)
    canal = (an.PRIORIDAD["canal"], X, None, "canal-B/abc/00", 2, 0)
    iteso = (an.PRIORIDAD["iteso"], X, None, "iteso-0/clip", 0, 3)
    propio = (an.PRIORIDAD["propio"], X, None, "propio-p1/sesion", 2, 0)
    assert an.elegir_candidato([iteso, canal])[3] == "canal-B/abc/00"
    assert an.elegir_candidato([iteso, canal, propio])[3] == "propio-p1/sesion"
