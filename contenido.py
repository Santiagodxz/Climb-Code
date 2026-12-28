"""Lee las lecciones de la carpeta contenido/ y las une en un solo curso."""

import tomllib
from pathlib import Path

CARPETA = Path(__file__).parent / "contenido"


def cargar_curso():
    curso = _leer("curso")
    for parte in curso["partes"]:
        parte["capitulos"] = [_leer(nombre) for nombre in parte["capitulos"]]
    return curso


def _leer(nombre):
    with open(CARPETA / f"{nombre}.toml", "rb") as f:
        return tomllib.load(f)
