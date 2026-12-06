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
