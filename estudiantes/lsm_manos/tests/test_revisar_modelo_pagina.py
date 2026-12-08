"""N16: el modelo de la página con el CICESE, revisado solo con validación."""

import json
from pathlib import Path

import numpy as np

from lsm.descargar_modelos import HUELLAS
from lsm.palabras.revisar_modelo_pagina import no_se

RESULTADOS = Path(__file__).resolve().parents[1] / "resultados"


def test_no_se_como_la_pagina():
    P = np.array([[0.6, 0.3, 0.1], [0.25, 0.4, 0.35], [0.2, 0.2, 0.6], [0.5, 0.25, 0.25]])
    y = np.array([0, 1, 1, 1])
    r = no_se(P, y, umbral=0.45)  # responde la 0, la 2 y la 3; acierta solo la 0
    assert r["top1"] == 0.5 and r["responde"] == 0.75
    assert np.isclose(r["acierta_al_responder"], 1 / 3)
    assert r["no_se_cuando_fallaria"] == 0.0  # falla en la 2 y la 3, y responde en las dos


def test_el_modelo_publicado_es_el_de_p14_cicese_y_la_pagina_da_lo_mismo():
    n16 = json.loads((RESULTADOS / "n16_modelo_pagina.json").read_text(encoding="utf-8"))
    p14 = json.loads((RESULTADOS / "p14_cicese.json").read_text(encoding="utf-8"))["decision"]["webcam"]
    nuevo = n16["nuevo"]
    assert np.isclose(nuevo["top1"], p14["cicese"]["top1"])
    assert all(n16["armado"]["mismos_datos_que_entrenar_final"].values())
    assert n16["armado"]["objeto_contra_p14_cicese"]["misma_glosa"] == 1.0
    assert nuevo["paridad_js"]["misma_glosa"] == 1.0 and nuevo["paridad_js"]["max_diferencia"] < 1e-5
    tamano, prefijo = HUELLAS["palabras.json"]  # lo que verifica make modelos
    assert nuevo["bytes"] == tamano and nuevo["sha256"].startswith(prefijo)
    assert n16["anterior"]["sha256"].startswith("70eae6361b4dde1a")


def test_solo_validacion():
    n16 = json.loads((RESULTADOS / "n16_modelo_pagina.json").read_text(encoding="utf-8"))
    assert set(n16["nuevo"]["top1_por_persona"]) == {"propio-p1", "propio-p2"}
    assert n16["senas"] == 220
    texto = json.dumps(n16)
    assert "uaemex-10" not in texto and "uaemex-11" not in texto and "p4" not in texto
