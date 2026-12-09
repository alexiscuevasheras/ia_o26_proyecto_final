"""El sitio publicado conserva web/ junto a modelos/ para que las rutas ../modelos/ sirvan."""

import re
import shutil
from pathlib import Path

import pytest

from lsm.publicar_demo import MODELOS, RAIZ, armar_sitio


@pytest.fixture
def proyecto_falso(tmp_path):
    raiz = tmp_path / "proyecto"
    shutil.copytree(RAIZ / "web", raiz / "web")
    shutil.copy2(RAIZ / "LICENSE", raiz / "LICENSE")
    (raiz / "modelos").mkdir()
    for modelo in MODELOS:
        (raiz / "modelos" / modelo).write_text("{}")
    return raiz


def test_rutas_de_las_paginas_existen_en_el_sitio(proyecto_falso, tmp_path):
    sitio = tmp_path / "sitio"
    armar_sitio(sitio, proyecto_falso)
    for js in (sitio / "web").glob("*.js"):
        for ruta in re.findall(r'"(\.\./modelos/[^"]+)"', js.read_text(encoding="utf-8")):
            assert (sitio / "web" / ruta).resolve().is_file(), f"{js.name} pide {ruta}"
    assert (sitio / ".nojekyll").exists()
    assert "web/index.html" in (sitio / "index.html").read_text(encoding="utf-8")


def test_creditos_citan_los_datasets(proyecto_falso, tmp_path):
    sitio = tmp_path / "sitio"
    armar_sitio(sitio, proyecto_falso)
    leeme = (sitio / "README.md").read_text(encoding="utf-8")
    for doi in ("10.17632/6rj76z6y3n.1", "10.17632/g45jkzys4f.1", "10.5281/zenodo.10067508", "10.5281/zenodo.18330565"):
        assert doi in leeme
    assert "CC BY 4.0" in leeme


def test_falla_si_falta_un_modelo(proyecto_falso, tmp_path):
    (proyecto_falso / "modelos" / "palabras.json").unlink()
    with pytest.raises(FileNotFoundError, match="palabras.json"):
        armar_sitio(tmp_path / "sitio", proyecto_falso)


def test_no_copia_datos_personales_ni_de_mas(proyecto_falso, tmp_path):
    (proyecto_falso / "modelos" / "palabras_solo_uaemex.json").write_text("{}")
    archivos = armar_sitio(tmp_path / "sitio", proyecto_falso)
    nombres = {Path(a).name for a in archivos}
    assert "palabras_solo_uaemex.json" not in nombres
    assert not any(n.endswith((".npz", ".csv", ".jpg", ".mp4")) for n in nombres)
