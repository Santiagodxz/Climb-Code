"""Ejecuta y califica el código de los retos.

Este archivo se usa en dos sitios: en el navegador (dentro de Pyodide) y en
verificar.py. Por eso solo depende de la biblioteca estándar de Python.
"""

import ast
import builtins
import contextlib
import difflib
import io
import json
import re
import tokenize

ARCHIVO = "<tu código>"
MAX_SALIDA = 20_000


class SalidaExcesiva(Exception):
    """El programa escribió demasiado texto."""


class _Salida(io.StringIO):
    def write(self, texto):
        if self.tell() + len(texto) > MAX_SALIDA:
            raise SalidaExcesiva
        return super().write(texto)


# ---------------------------------------------------------------- ejecución


def ejecutar(codigo, entrada="", mostrar_entrada=False):
    """Ejecuta `codigo` y devuelve su salida, sus variables y el error, si hubo.

    Con `mostrar_entrada`, lo que lee input() también aparece en la salida,
    como en una terminal. Al calificar no se muestra, para que el mensaje de
    un input("Nombre: ") no cuente como un error.
    """
    salida = _Salida()
    pendientes = iter(entrada.splitlines())

    def leer(mensaje=""):
        if mostrar_entrada:
            salida.write(str(mensaje))
        try:
            valor = next(pendientes)
        except StopIteration:
            raise EOFError("EOF when reading a line") from None
        if mostrar_entrada:
            salida.write(valor + "\n")
        return valor

    variables = {"__name__": "__main__", "input": leer}
    error = None
    with contextlib.redirect_stdout(salida):
        try:
            exec(compile(codigo, ARCHIVO, "exec"), variables)
        except SystemExit:
            pass
        except BaseException as e:  # el error se le explica a quien aprende
            error = describir_error(e, variables)
    return {"salida": salida.getvalue(), "variables": variables, "error": error}


# ---------------------------------------------------------- errores en español


def describir_error(e, variables=None):
    if isinstance(e, SyntaxError):
        linea, detalle = e.lineno, e.msg
    else:
        linea, detalle = _linea_del_error(e), str(e)
    return {
        "tipo": type(e).__name__,
        "linea": linea,
        "detalle": detalle,
        "explicacion": _explicar(e, detalle or "", variables or {}),
    }


def _linea_del_error(e):
    linea, tb = None, e.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == ARCHIVO:
            linea = tb.tb_lineno
        tb = tb.tb_next
    return linea


def _explicar(e, detalle, variables):
    if isinstance(e, SalidaExcesiva):
        return "Tu programa escribió demasiado texto. ¿Hay algo que se repite sin parar?"

    if isinstance(e, IndentationError):
        if "unexpected indent" in detalle:
            return "Hay espacios de más al comienzo de esta línea. Bórralos."
        return "Los espacios al comienzo de esta línea no coinciden con lo que Python espera."

    if isinstance(e, SyntaxError):
        if "was never closed" in detalle:
            return "Abriste un paréntesis o corchete y falta cerrarlo."
        if "unterminated string" in detalle:
            return "Falta la comilla que cierra el texto."
        if "unmatched" in detalle:
            return "Hay un paréntesis o corchete de cierre que sobra."
        if "Missing parentheses" in detalle:
            return "A `print` le faltan los paréntesis: `print(...)`."
        if "decimal literal" in detalle:
            return "Un nombre no puede empezar con un número."
        if "forgot a comma" in detalle:
            return "Parece que falta una coma, una comilla o un operador entre dos datos."
        if "cannot assign" in detalle:
            return (
                "A la izquierda del `=` debe ir el nombre de una variable. "
                "Si querías comparar, usa `==`."
            )
        return "Python no entiende cómo está escrita esta línea. Revisa comillas, paréntesis y espacios."

    if isinstance(e, NameError):
        nombre = getattr(e, "name", None) or ""
        conocidos = [n for n in list(variables) + dir(builtins) if not n.startswith("_")]
        parecido = _parecido(nombre, conocidos)
        texto = f"Python no conoce el nombre `{nombre}`."
        if parecido:
            return f"{texto} ¿Querías escribir `{parecido}`?"
        return f"{texto} Si es una variable, créala antes de usarla. Si es un texto, ponlo entre comillas."

    if isinstance(e, TypeError):
        if "concatenate str" in detalle or (
            "unsupported operand" in detalle and "'str'" in detalle
        ):
            return "Estás mezclando texto con números en una operación. Convierte el número con `str(...)`."
        if "unsupported operand" in detalle and "NoneType" in detalle:
            return "Estás operando con `None`, que significa «sin valor»."
        if "not supported between" in detalle:
            return "Estás comparando dos tipos de dato que no se pueden ordenar entre sí."
        return "Estás usando un dato de un tipo que esta operación no acepta."

    if isinstance(e, ZeroDivisionError):
        return "No se puede dividir entre cero."
    if isinstance(e, EOFError):
        return "Tu programa pidió más datos con `input()` de los que había disponibles."
    if isinstance(e, ValueError):
        return "El dato tiene el tipo correcto, pero su contenido no sirve para esta operación."
    return "El programa se detuvo en esta línea."


def _parecido(nombre, conocidos):
    for candidato in conocidos:
        if candidato.lower() == nombre.lower():
            return candidato
    cercanos = difflib.get_close_matches(nombre, conocidos, n=1, cutoff=0.75)
    return cercanos[0] if cercanos else None


# -------------------------------------------------------------- calificación


def _normalizar(texto):
    """Ignora los espacios al final de cada línea y las líneas vacías finales."""
    lineas = [linea.rstrip() for linea in texto.split("\n")]
    while lineas and not lineas[-1]:
        lineas.pop()
    return lineas


def misma_salida(obtenida, esperada):
    return _normalizar(obtenida) == _normalizar(esperada)


_OPERADORES = {
    "+": ast.Add,
    "-": ast.Sub,
    "*": ast.Mult,
    "/": ast.Div,
    "//": ast.FloorDiv,
    "%": ast.Mod,
    "**": ast.Pow,
    "==": ast.Eq,
    "!=": ast.NotEq,
    "<": ast.Lt,
    ">": ast.Gt,
    "<=": ast.LtE,
    ">=": ast.GtE,
}


def _ayudantes(codigo, resultado):
    """Nombres disponibles en el campo `codigo` de cada revisión."""
    arbol = ast.parse(codigo)
    nodos = list(ast.walk(arbol))

    def llamadas(nombre):
        return sum(
            isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == nombre
            for n in nodos
        )

    def usa(simbolo):
        if simbolo.endswith("=") and simbolo not in _OPERADORES:
            clase = _OPERADORES[simbolo[:-1]]
            return any(isinstance(n, ast.AugAssign) and isinstance(n.op, clase) for n in nodos)
        clase = _OPERADORES[simbolo]
        for n in nodos:
            if isinstance(n, ast.BinOp) and isinstance(n.op, clase):
                return True
            if isinstance(n, ast.Compare) and any(isinstance(op, clase) for op in n.ops):
                return True
        return False

    def lee(nombre):
        return any(
            isinstance(n, ast.Name) and n.id == nombre and isinstance(n.ctx, ast.Load)
            for n in nodos
        )

    comentarios = [
        t.string
        for t in tokenize.generate_tokens(io.StringIO(codigo).readline)
        if t.type == tokenize.COMMENT
    ]
    variables = resultado["variables"]
    return {
        "codigo": codigo,
        "comentarios": comentarios,
        "llamadas": llamadas,
        "usa": usa,
        "lee": lee,
        "var": variables.get,
        "variables": variables,
        "re": re,
    }


def calificar(codigo, pruebas, revisiones=()):
    informe = {"ok": False, "error": None, "pruebas": [], "revisiones": []}
    primero = None

    for prueba in pruebas:
        r = ejecutar(codigo, prueba.get("entrada", ""))
        primero = primero or r
        informe["pruebas"].append(
            {
                "entrada": prueba.get("entrada", ""),
                "esperada": prueba["salida"],
                "obtenida": r["salida"],
                "error": r["error"],
                "ok": r["error"] is None and misma_salida(r["salida"], prueba["salida"]),
            }
        )
        # Un error de sintaxis es igual en todas las pruebas: basta con mostrarlo una vez.
        if r["error"] and r["error"]["tipo"] in ("SyntaxError", "IndentationError", "TabError"):
            informe["error"] = r["error"]
            return informe

    if primero and primero["error"] is None:
        ayudantes = _ayudantes(codigo, primero)
        for revision in revisiones:
            try:
                ok = bool(eval(revision["codigo"], dict(ayudantes)))
            except Exception:
                ok = False
            informe["revisiones"].append({"texto": revision["texto"], "ok": ok})

    informe["ok"] = (
        all(p["ok"] for p in informe["pruebas"])
        and len(informe["revisiones"]) == len(revisiones)
        and all(r["ok"] for r in informe["revisiones"])
    )
    return informe


def atender(peticion_json):
    """Punto de entrada desde el navegador: recibe y devuelve JSON."""
    p = json.loads(peticion_json)
    if p["tipo"] == "calificar":
        respuesta = calificar(p["codigo"], p["pruebas"], p.get("revisiones", []))
    else:
        r = ejecutar(p["codigo"], p.get("entrada", ""), mostrar_entrada=True)
        respuesta = {"salida": r["salida"], "error": r["error"]}
    return json.dumps(respuesta, ensure_ascii=False)
