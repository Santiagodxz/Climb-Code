"""Lee las lecciones de la carpeta contenido/. Cada curso es una carpeta."""

import sqlite3
import tomllib
from pathlib import Path

CARPETA = Path(__file__).parent / "contenido"
CURSOS = ("python", "algoritmia", "html", "javascript", "typescript", "react", "sql", "git")  # en el orden en que aparecen en la página


def cargar_cursos():
    return [_cargar(nombre) for nombre in CURSOS]


def _cargar(nombre):
    curso = {"id": nombre, **_leer(nombre, "curso")}
    for parte in curso["partes"]:
        parte["capitulos"] = [_leer(nombre, capitulo) for capitulo in parte["capitulos"]]
    if (CARPETA / nombre / "bases.toml").exists():
        curso["bases"] = {base: {"sql": sql, "tablas": _tablas(sql)} for base, sql in _leer(nombre, "bases").items()}
    return curso


def _tablas(sql):
    """Lo que contiene una base de datos, para dibujarlo sin tener que abrirla en el navegador."""
    db = sqlite3.connect(":memory:")
    try:
        db.executescript(sql)
        tablas = {}
        for (nombre,) in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid").fetchall():
            filas = db.execute(f'SELECT * FROM "{nombre}"')
            columnas = [c[0] for c in filas.description]
            # Un número va con su texto: así 2.0 no se convierte en 2 al llegar a la página.
            tablas[nombre] = {"columnas": columnas, "filas": [[{"numero": str(c)} if isinstance(c, (int, float)) else c for c in f] for f in filas]}
        return tablas
    finally:
        db.close()


def _leer(curso, nombre):
    with open(CARPETA / curso / f"{nombre}.toml", "rb") as f:
        return tomllib.load(f)
