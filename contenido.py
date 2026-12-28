"""Lee las lecciones de la carpeta contenido/ y las une en un solo curso."""

import tomllib
from pathlib import Path

CARPETA = Path(__file__).parent / "contenido"


def cargar_curso():
    with open(CARPETA / "curso.toml", "rb") as f:
        curso = tomllib.load(f)
    capitulos = []
    for nombre in curso.pop("capitulos"):
        with open(CARPETA / f"{nombre}.toml", "rb") as f:
            capitulos.append(tomllib.load(f))
    curso["capitulos"] = capitulos
    return curso
