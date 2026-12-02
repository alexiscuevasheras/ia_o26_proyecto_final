import json

import pytest

from lsm.palabras.analizar_vivo import analizar


def guardar(tmp_path, registros):
    ruta = tmp_path / "evaluacion.json"
    ruta.write_text(json.dumps({"version": 1, "tipo": "evaluacion_en_vivo_manual",
                                 "registros": registros}))
    return ruta


def intento(alias, fase, esperada="COMER", predicha="COMER", no_se=False, opciones=None):
    return {"alias": alias, "fase": fase, "esperada": esperada, "predicha": predicha,
            "noSe": no_se, "opciones": opciones or [], "top1": False}


def test_resumen_recalcula_y_separa_personas_y_fases(tmp_path):
    ruta = guardar(tmp_path, [intento("p1", "antes"),
                              intento("p1", "antes", predicha=None, no_se=True, opciones=["COMER"]),
                              intento("p1", "despues"),
                              intento("p2", "antes", predicha="DORMIR")])
    r = analizar([ruta])
    assert r["por_persona"]["p1"]["antes"]["top1"] == 0.5
    assert r["por_persona"]["p1"]["antes"]["top3"] == 1
    assert r["por_persona"]["p1"]["antes"]["no_se"] == 0.5
    assert r["por_persona"]["p1"]["antes"]["cobertura"] == 0.5
    assert r["por_persona"]["p1"]["antes"]["exactitud_respondidas"] == 1
    assert r["por_fase"]["antes"]["top1_media_por_persona"] == 0.25
    assert r["por_fase"]["antes"]["cobertura_media_por_persona"] == 0.75
    assert r["personas_con_ambas_fases"] == ["p1"]


def test_rechaza_formato_y_registro_incoherente(tmp_path):
    ruta = guardar(tmp_path, [intento("p1", "antes", predicha="COMER", no_se=True)])
    with pytest.raises(ValueError, match="no sé"):
        analizar([ruta])
    ruta.write_text(json.dumps({"registros": []}))
    with pytest.raises(ValueError, match="exportación"):
        analizar([ruta])


def test_sin_respuestas_no_inventa_exactitud(tmp_path):
    ruta = guardar(tmp_path, [intento("p1", "antes", predicha=None, no_se=True)])
    r = analizar([ruta])
    assert r["por_persona"]["p1"]["antes"]["cobertura"] == 0
    assert r["por_persona"]["p1"]["antes"]["exactitud_respondidas"] is None
    assert r["por_fase"]["antes"]["exactitud_respondidas_media_por_persona"] is None
