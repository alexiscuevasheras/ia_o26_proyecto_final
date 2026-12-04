"""La revisión debe detectar modelos alterados y páginas faltantes."""

import hashlib
from io import BytesIO
from urllib.error import HTTPError

import pytest

from lsm.revisar_demo import revisar


def test_revisa_paginas_y_huellas():
    modelo = b"modelo correcto"
    archivos = {"index.html": b"<!doctype html><title>Inicio</title>",
                "web/index.html": b"<!doctype html><title>Demo</title>",
                "modelos/palabras.json": modelo}
    huellas = {"palabras.json": (len(modelo), hashlib.sha256(modelo).hexdigest()[:16])}

    def abrir(url, timeout):
        return BytesIO(archivos[url.removeprefix("https://demo/")])

    resultado = revisar("https://demo/", ["index.html", "web/index.html"], huellas, abrir)
    assert len(resultado["archivos"]) == 3
    assert resultado["archivos"][-1]["bytes"] == len(modelo)

    archivos["modelos/palabras.json"] = b"modelo alterado"
    with pytest.raises(ValueError, match="tamaño/SHA-256 incorrectos"):
        revisar("https://demo/", ["index.html", "web/index.html"], huellas, abrir)


def test_informa_pagina_ausente():
    def abrir(url, timeout):
        raise HTTPError(url, 404, "Not Found", None, None)

    with pytest.raises(ValueError, match="web/grabar.html: HTTP Error 404"):
        revisar("https://demo/", ["web/grabar.html"], {}, abrir)
