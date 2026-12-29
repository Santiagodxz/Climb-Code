"""Lee las lecciones de la carpeta contenido/. Cada curso es una carpeta."""

import tomllib
from pathlib import Path

CARPETA = Path(__file__).parent / "contenido"
CURSOS = ("python", "javascript")  # en el orden en que aparecen en la página


def cargar_cursos():
    return [_cargar(nombre) for nombre in CURSOS]


def _cargar(nombre):
    curso = {"id": nombre, **_leer(nombre, "curso")}
    for parte in curso["partes"]:
        parte["capitulos"] = [_leer(nombre, capitulo) for capitulo in parte["capitulos"]]
    return curso


def _leer(curso, nombre):
    with open(CARPETA / curso / f"{nombre}.toml", "rb") as f:
        return tomllib.load(f)
