"""Cuenta los pasos de un programa y lo sigue línea por línea.

Un paso es una línea que se ejecuta. Lo que Python recorre por dentro también
cuenta: buscar con `in` en una lista de mil datos no es gratis, aunque ocupe
una sola línea.
"""

import ast
import bisect
import builtins
import heapq
import sys
from collections import deque
from math import ceil, log2

ARCHIVO = "<tu código>"


class DemasiadosPasos(BaseException):
    """El programa pasó de su límite. Un `except Exception` no la atrapa."""


# ------------------------------------------------------------------ contar


class Contador:
    def __init__(self, limite=None):
        self.pasos = 0
        self.limite = limite

    def sumar(self, cuantos=1):
        self.pasos += cuantos
        if self.limite is not None and self.pasos > self.limite:
            raise DemasiadosPasos

    # Lo que se pone en el programa, con nombres que nadie usaría.
    def ayudantes(self):
        return {"_paso_": self.sumar, "_mira_": self.mirar, "_vueltas_": self.dar_vueltas, "_en_": self.buscar, "_llama_": self.llamar, "_copia_": self.copiar}

    def mirar(self, valor):
        self.sumar()
        return valor

    def dar_vueltas(self, datos):
        for dato in datos:
            self.sumar()
            yield dato
        self.sumar()  # la última vez se mira y ya no queda nada

    def buscar(self, dato, donde):
        esta = dato in donde
        if isinstance(donde, (list, tuple, deque)):
            self.sumar(donde.index(dato) + 1 if esta else len(donde))
        elif isinstance(donde, str):
            self.sumar(len(donde))
        return esta

    def copiar(self, valor):
        if isinstance(valor, (list, tuple, str)):
            self.sumar(len(valor))
        return valor

    def llamar(self, funcion, *datos, **opciones):
        self.sumar(_costo(funcion, datos))
        return funcion(*datos, **opciones)


def _logaritmo(n):
    return ceil(log2(n + 1))


def _ordenar(n):
    return n * _logaritmo(n)


_RECORREN = {sum, min, max, any, all, list, tuple, set, dict, frozenset}
_CON_MONTON = {heapq.heappush, heapq.heappop, heapq.heapreplace, heapq.heappushpop}
_POR_MITADES = {bisect.bisect_left, bisect.bisect_right}
_AL_INSERTAR = {bisect.insort_left, bisect.insort_right}
_DE_TEXTO = {"count", "find", "index", "replace", "split", "strip", "lower", "upper", "startswith", "endswith"}


def _costo(funcion, datos):
    """Los datos que esa llamada recorre por dentro."""
    primero = datos[0] if datos and hasattr(datos[0], "__len__") else None
    if primero is not None:
        try:
            if funcion in _RECORREN:
                return len(primero) if len(datos) == 1 or funcion is sum else 0
            if funcion is builtins.sorted:
                return _ordenar(len(primero))
            if funcion in _CON_MONTON:
                return _logaritmo(len(primero))
            if funcion is heapq.heapify:
                return len(primero)
            if funcion in _POR_MITADES:
                return _logaritmo(len(primero))
            if funcion in _AL_INSERTAR:
                return _logaritmo(len(primero)) + len(primero)
        except TypeError:  # algo que no puede estar en un conjunto
            return 0
    suyo, nombre = getattr(funcion, "__self__", None), getattr(funcion, "__name__", "")
    if isinstance(suyo, (list, deque)):
        n = len(suyo)
        if nombre in ("index", "count", "remove", "copy", "reverse"):
            return n
        if nombre == "sort":
            return _ordenar(n)
        if nombre in ("extend", "extendleft"):
            return len(primero) if primero is not None else 0
        # Meter o sacar en medio de una lista corre todos los que siguen.
        if isinstance(suyo, list) and nombre in ("insert", "pop") and datos and isinstance(datos[0], int):
            lugar = datos[0] if datos[0] >= 0 else n + datos[0]
            return max(0, n - lugar - (nombre == "pop"))
    if isinstance(suyo, str):
        if nombre == "join":
            return len(primero) if primero is not None else 0
        return len(suyo) if nombre in _DE_TEXTO else 0
    return 0


_SIN_CONTAR = (ast.Pass, ast.FunctionDef, ast.ClassDef, ast.Import, ast.ImportFrom, ast.Global, ast.Nonlocal, ast.While, ast.For)
_NO_TOCAR = ("super", "locals", "globals", "vars", "dir", "len", "range", "print", "input", "int", "str", "float")


class _Contable(ast.NodeTransformer):
    """Le agrega a un programa lo que hace falta para contar sus pasos."""

    def _con(self, nombre, nodo, *datos):
        return ast.copy_location(ast.Call(ast.Name(nombre, ast.Load()), list(datos), []), nodo)

    def generic_visit(self, nodo):
        super().generic_visit(nodo)
        for campo in ("body", "orelse", "finalbody"):
            lineas = getattr(nodo, campo, None)
            if isinstance(lineas, list):
                setattr(nodo, campo, [x for linea in lineas for x in self._contada(linea)])
        return nodo

    def _contada(self, linea):
        es_comentario = isinstance(linea, ast.Expr) and isinstance(linea.value, ast.Constant)
        if isinstance(linea, _SIN_CONTAR) or es_comentario:
            return [linea]
        return [ast.copy_location(ast.Expr(self._con("_paso_", linea)), linea), linea]

    def visit_While(self, nodo):
        self.generic_visit(nodo)
        nodo.test = self._con("_mira_", nodo.test, nodo.test)
        return nodo

    def visit_For(self, nodo):
        self.generic_visit(nodo)
        nodo.iter = self._con("_vueltas_", nodo.iter, nodo.iter)
        return nodo

    def visit_comprehension(self, nodo):
        self.generic_visit(nodo)
        nodo.iter = self._con("_vueltas_", nodo.iter, nodo.iter)
        return nodo

    def visit_Compare(self, nodo):
        self.generic_visit(nodo)
        if len(nodo.ops) != 1 or not isinstance(nodo.ops[0], (ast.In, ast.NotIn)):
            return nodo
        esta = self._con("_en_", nodo, nodo.left, nodo.comparators[0])
        return esta if isinstance(nodo.ops[0], ast.In) else ast.copy_location(ast.UnaryOp(ast.Not(), esta), nodo)

    def visit_Call(self, nodo):
        self.generic_visit(nodo)
        if isinstance(nodo.func, ast.Name) and nodo.func.id in _NO_TOCAR:
            return nodo
        return ast.copy_location(ast.Call(ast.Name("_llama_", ast.Load()), [nodo.func, *nodo.args], nodo.keywords), nodo)

    def visit_Subscript(self, nodo):
        self.generic_visit(nodo)
        es_tramo = isinstance(nodo.slice, ast.Slice) and isinstance(nodo.ctx, ast.Load)
        return self._con("_copia_", nodo, nodo) if es_tramo else nodo

    def visit_BinOp(self, nodo):
        self.generic_visit(nodo)
        numero = any(isinstance(x, ast.Constant) and isinstance(x.value, (int, float)) for x in (nodo.left, nodo.right))
        une = isinstance(nodo.op, ast.Add) and not numero
        repite = isinstance(nodo.op, ast.Mult) and any(isinstance(x, ast.List) for x in (nodo.left, nodo.right))
        return self._con("_copia_", nodo, nodo) if une or repite else nodo


def compilar_contando(codigo):
    arbol = _Contable().visit(ast.parse(codigo, ARCHIVO))
    return compile(ast.fix_missing_locations(arbol), ARCHIVO, "exec")


# ------------------------------------------------------------------ seguir

MAX_DATOS = 40  # de una lista larga basta con decir cuántos tiene


def apuntadores(codigo):
    """Qué variables dicen una posición de una lista: en `lista[i]`, `i` señala a `lista`."""
    parejas = {}

    def anotar(lista, posiciones):
        for i, p in enumerate(posiciones):
            if isinstance(p, ast.Name):
                parejas.setdefault(lista, {})[p.id] = "fila" if len(posiciones) > 1 and i == 0 else "columna" if len(posiciones) > 1 else "lugar"

    for n in ast.walk(ast.parse(codigo)):
        if isinstance(n, ast.Subscript) and not isinstance(n.slice, ast.Slice):
            if isinstance(n.value, ast.Name):
                anotar(n.value.id, [n.slice])
            elif isinstance(n.value, ast.Subscript) and isinstance(n.value.value, ast.Name):
                anotar(n.value.value.id, [n.value.slice, n.slice])
    return parejas


def _sin_interes(codigo):
    """Las líneas que solo presentan algo: funciones, clases y módulos."""
    return {n.lineno for n in ast.parse(codigo).body if isinstance(n, (ast.FunctionDef, ast.ClassDef, ast.Import, ast.ImportFrom))} | {
        d.lineno for n in ast.parse(codigo).body for d in getattr(n, "decorator_list", [])}


class Seguidor:
    """Anota qué línea se ejecuta y cuánto vale todo justo antes."""

    def __init__(self, codigo, limite, escrito, nombres=None, mostrar=repr):
        self.saltar = _sin_interes(codigo)
        self.vacias = {i for i, linea in enumerate(codigo.split("\n"), 1) if linea.strip() == "pass"}
        self.limite = limite
        self.escrito = escrito  # dice cuánto texto se ha mostrado
        self.nombres = nombres or {}
        self.mostrar = mostrar
        self.registros = []
        self.cortado = False

    def __call__(self, marco, evento, dato):
        funcion = marco.f_code.co_name
        if marco.f_code.co_filename != ARCHIVO or (funcion.startswith("<") and funcion != "<module>"):
            return None
        en_modulo = funcion == "<module>"
        if evento == "line" and marco.f_lineno not in self.vacias and not (en_modulo and marco.f_lineno in self.saltar):
            self._anotar(marco, {"linea": marco.f_lineno, "marco": id(marco)})
        elif evento == "return" and not en_modulo:
            ultimo = self.registros[-1] if self.registros else {}
            devuelve = None if dato is None else self.mostrar(dato)
            if ultimo.get("marco") == id(marco) and ultimo["linea"] == marco.f_lineno and "vuelve" not in ultimo:
                ultimo.update(vuelve=devuelve, de=funcion)
            else:
                self._anotar(marco, {"linea": marco.f_lineno, "marco": id(marco), "vuelve": devuelve, "de": funcion})
        return self

    def _anotar(self, marco, registro):
        if len(self.registros) >= self.limite:
            self.cortado = True
            raise DemasiadosPasos
        self.registros.append({**registro, "estado": self.estado(marco), "salida": self.escrito()})

    def estado(self, marco):
        marcos = []
        while marco:
            if marco.f_code.co_filename == ARCHIVO and not (marco.f_code.co_name.startswith("<") and marco.f_code.co_name != "<module>"):
                marcos.append(marco)
            marco = marco.f_back
        return [self.foto(m.f_code.co_name, m.f_locals) for m in reversed(marcos)]

    def foto(self, funcion, variables):
        modulo = funcion == "<module>"
        return {
            "nombre": "" if modulo else self.nombres.get(funcion, funcion),
            "variables": {
                self.nombres.get(n, n): self.valor(v)
                for n, v in list(variables.items())
                if not n.startswith("_") and not callable(v) and type(v).__name__ != "module"
            },
        }

    def valor(self, v, hondo=0):
        if hondo > 24:
            return "…"
        mas = hondo + 1
        if isinstance(v, (list, tuple, deque)):
            tipo = "cola" if isinstance(v, deque) else "tupla" if isinstance(v, tuple) else "lista"
            if len(v) > MAX_DATOS:
                return f"{tipo} de {len(v)} datos"
            if tipo == "tupla" and hondo:
                return self.mostrar(v)
            return {tipo: [self.valor(x, mas) for x in v]}
        if isinstance(v, dict):
            if len(v) > MAX_DATOS:
                return f"diccionario de {len(v)} datos"
            return {"pares": [[self.mostrar(k), self.valor(x, mas)] for k, x in v.items()]}
        if isinstance(v, (set, frozenset)):
            if len(v) > MAX_DATOS:
                return f"conjunto de {len(v)} datos"
            try:
                datos = sorted(v)
            except TypeError:
                datos = list(v)
            return {"conjunto": [self.mostrar(x) for x in datos]}
        if hasattr(v, "__dict__") and type(v).__module__ == "__main__":
            return {"objeto": type(v).__name__, "id": id(v), "datos": {n: self.valor(x, mas) for n, x in vars(v).items()}}
        return self.mostrar(v)

    def pasos(self, final, escrito):
        """Cada paso es una línea y cómo queda todo después de ella."""
        if not self.registros:
            return []
        despues = [*self.registros[1:], {"estado": final, "salida": escrito}]
        primero = {"linea": None, "estado": self.registros[0]["estado"], "salida": self.registros[0]["salida"]}
        pasos = [primero]
        for hecho, luego in zip(self.registros, despues):
            paso = {"linea": hecho["linea"], "estado": luego["estado"], "salida": luego["salida"]}
            if "vuelve" in hecho:
                paso.update(vuelve=hecho["vuelve"], de=self.nombres.get(hecho["de"], hecho["de"]))
            pasos.append(paso)
        return pasos


class siguiendo:
    """`with siguiendo(seguidor):` mira cada línea del programa que se ejecute adentro."""

    def __init__(self, seguidor):
        self.seguidor = seguidor

    def __enter__(self):
        self.antes = sys.gettrace()
        sys.settrace(self.seguidor)

    def __exit__(self, *_):
        sys.settrace(self.antes)
