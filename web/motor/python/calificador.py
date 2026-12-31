"""Ejecuta y califica el código de los retos, en Python o en pseudocódigo.

Este archivo se usa en dos sitios: en el navegador (dentro de Pyodide) y en
verificar.py. Por eso solo depende de la biblioteca estándar de Python.
"""

import ast
import builtins
import contextlib
import difflib
import importlib
import io
import json
import os
import re
import sys
import tempfile
import tokenize
from math import isclose
from pathlib import Path

import pseudo
from pasos import ARCHIVO, Contador, DemasiadosPasos, Seguidor, apuntadores, compilar_contando, siguiendo

MAX_SALIDA = 20_000


class SalidaExcesiva(BaseException):
    """El programa escribió demasiado texto. Un `except Exception` no la atrapa."""


class _Salida(io.StringIO):
    def write(self, texto):
        if self.tell() + len(texto) > MAX_SALIDA:
            raise SalidaExcesiva
        return super().write(texto)


# ---------------------------------------------------------------- ejecución


def ejecutar(codigo, entrada="", archivos=None, mostrar_entrada=False, al_terminar=None, lenguaje="python", llama="", contador=None, seguir=0):
    """Ejecuta `codigo` y devuelve su salida, sus variables, sus archivos y el error, si hubo.

    Con `mostrar_entrada`, lo que lee input() también aparece en la salida,
    como en una terminal. Al calificar no se muestra, para que el mensaje de
    un input("Nombre: ") no cuente como un error.

    `archivos` son los que el programa encuentra al empezar: {nombre: texto}.
    `al_terminar` recibe el resultado mientras esos archivos todavía existen.

    `llama` son líneas que usan el programa; lo que vale la última queda en
    `valor`. Con un `contador` se cuentan los pasos, solo los de esa última
    si la hay, y con `seguir` se anotan los primeros pasos, con lo que vale todo.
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

    variables = {"__name__": "__main__"}
    error = valor = seguidor = None
    escrito, nombres = codigo, {}
    en_pseudo = lenguaje == "pseudo"
    if en_pseudo:
        try:
            codigo, nombres, _ = pseudo.traducir(codigo)
        except pseudo.ErrorDePseudo as e:
            mal = {"tipo": "No se entiende", "linea": e.linea, "detalle": "", "explicacion": str(e), "de_escritura": True}
            return {"salida": "", "variables": {}, "archivos": {}, "error": mal, "valor": None, "pasos": []}
        variables.update(pseudo.AYUDANTES)
    if contador:
        variables.update(contador.ayudantes())
    with _carpeta(archivos or {}) as carpeta, _con_input(leer):
        with contextlib.redirect_stdout(salida):
            try:
                limite = contador.limite if contador else None
                if llama and contador:
                    contador.limite = None  # solo cuenta la última línea de `llama`
                programa = compilar_contando(codigo) if contador else compile(codigo, ARCHIVO, "exec")
                if seguir:
                    seguidor = Seguidor(codigo, seguir, salida.tell, nombres, pseudo.mostrar_dato if en_pseudo else repr)
                    with siguiendo(seguidor):
                        exec(programa, variables)
                else:
                    exec(programa, variables)
                if llama:
                    valor = _usar(llama, variables, contador, limite)
            except SystemExit:
                pass
            except DemasiadosPasos:
                pass  # lo dice el contador o el seguidor
            except BaseException as e:  # el error se le explica a quien aprende
                error = describir_error(e, variables, codigo)
                if en_pseudo:
                    tipo, explicacion = pseudo.explicar(e, nombres)
                    error.update(tipo=tipo, detalle="", explicacion=error["explicacion"] if isinstance(e, SalidaExcesiva) else explicacion)
        _cerrar_archivos(variables)
        resultado = {
            "salida": salida.getvalue(),
            "variables": variables,
            "archivos": _leer_carpeta(carpeta),
            "error": error,
            "valor": valor,
            "pasos": seguidor.pasos([seguidor.foto("<module>", variables)], salida.tell()) if seguidor else [],
            "cortado": bool(seguidor and seguidor.cortado),
        }
        if al_terminar:
            with contextlib.redirect_stdout(io.StringIO()):
                al_terminar(resultado)
    return resultado


def _usar(llama, variables, contador=None, limite=None):
    """Ejecuta esas líneas y devuelve lo que vale la última, que es la que se cuenta: las otras preparan los datos."""
    lineas = ast.parse(llama).body
    ultima = lineas.pop() if isinstance(lineas[-1], ast.Expr) else None
    exec(compile(ast.Module(lineas, []), "<prueba>", "exec"), variables)
    if contador:
        contador.pasos, contador.limite = 0, limite
    return eval(compile(ast.Expression(ultima.value), "<prueba>", "eval"), variables) if ultima else None


@contextlib.contextmanager
def _carpeta(archivos):
    """Una carpeta temporal solo para este programa, con sus archivos dentro."""
    antes, sin_cache = os.getcwd(), sys.dont_write_bytecode
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as ruta:
        carpeta = Path(ruta).resolve()
        for nombre, texto in archivos.items():
            (carpeta / nombre).write_text(texto, encoding="utf-8")
        os.chdir(carpeta)
        sys.path.insert(0, str(carpeta))
        sys.dont_write_bytecode = True
        importlib.invalidate_caches()
        try:
            yield carpeta
        finally:
            os.chdir(antes)
            sys.path.remove(str(carpeta))
            sys.dont_write_bytecode = sin_cache
            # Los módulos propios se olvidan: el siguiente programa puede traer otros.
            for nombre in archivos:
                if nombre.endswith(".py"):
                    sys.modules.pop(nombre[:-3], None)


@contextlib.contextmanager
def _con_input(leer):
    original, builtins.input = builtins.input, leer
    try:
        yield
    finally:
        builtins.input = original


def _cerrar_archivos(variables):
    """Python cierra al final los archivos que quedaron abiertos. Aquí se imita."""
    for valor in list(variables.values()):
        if isinstance(valor, io.TextIOWrapper) and not valor.closed and valor.fileno() > 2:
            valor.close()


def _leer_carpeta(carpeta):
    textos = {}
    for ruta in sorted(carpeta.iterdir()):
        if ruta.is_file():
            textos[ruta.name] = ruta.read_text(encoding="utf-8", errors="replace")
    return textos


# ---------------------------------------------------------- errores en español


def describir_error(e, variables=None, codigo=""):
    if isinstance(e, SyntaxError):
        linea, detalle = e.lineno, e.msg
    else:
        linea, detalle = _linea_del_error(e), str(e)
    if _es_propio(e, codigo):
        explicacion = "Tu código lanzó este error con `raise` y ningún `except` lo atrapó."
    else:
        explicacion = _explicar(e, detalle or "", variables or {})
    return {
        "tipo": type(e).__name__,
        "linea": linea,
        "detalle": detalle,
        "explicacion": explicacion,
    }


def _es_propio(e, codigo):
    """¿El error salió de un `raise` escrito en el programa?"""
    tb = e.__traceback__
    while tb and tb.tb_next:
        tb = tb.tb_next
    if not tb or tb.tb_frame.f_code.co_filename != ARCHIVO:
        return False
    lineas = codigo.splitlines()
    return tb.tb_lineno <= len(lineas) and lineas[tb.tb_lineno - 1].strip().startswith("raise")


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

    if isinstance(e, TabError):
        return "Mezclaste tabulaciones y espacios al comienzo de las líneas. Usa siempre cuatro espacios."
    if isinstance(e, IndentationError):
        if "unexpected indent" in detalle:
            return "Hay espacios de más al comienzo de esta línea. Bórralos."
        if "expected an indented block" in detalle:
            return "Después de los dos puntos `:` va un bloque. Pon cuatro espacios al comienzo de esta línea."
        return "Los espacios al comienzo de esta línea no coinciden con los de ningún bloque anterior."

    if isinstance(e, SyntaxError):
        linea = (e.text or "").strip()
        if "expected ':'" in detalle:
            if linea.startswith("else"):
                return "`else` va solo, sin condición. Para hacer otra pregunta se usa `elif`."
            return "Faltan los dos puntos `:` al final de la línea."
        if "expected 'except'" in detalle:
            return "A este `try` le falta su `except`, alineado con él."
        if "dictionary key" in detalle:
            return "En un diccionario, cada clave va seguida de dos puntos `:` y su valor."
        if "invalid syntax" in detalle and linea.startswith("except"):
            return "`except` va justo después del bloque de su `try`, alineado con él."
        if "invalid syntax" in detalle and linea.startswith(("else", "elif")):
            return "`else` y `elif` van justo después del bloque de su `if`, alineados con él."
        if "Maybe you meant '=='" in detalle:
            return "Un solo `=` guarda un dato. Para comparar se usan dos: `==`."
        if "'return' outside" in detalle:
            return "`return` solo funciona dentro de una función. Revisa los espacios al comienzo de la línea."
        if "outside loop" in detalle or "not properly in loop" in detalle:
            return "`break` y `continue` solo funcionan dentro de un bucle. Revisa los espacios al comienzo de la línea."
        if "positional argument follows keyword" in detalle:
            return "Al llamar a una función, los datos con nombre van después de los demás."
        if "'else' after 'if' expression" in detalle:
            return "Un `if` antes del `for` necesita su `else`. Para dejar datos por fuera, ponlo al final, después de la lista."
        if "without a default" in detalle:
            return "Los parámetros con valor por defecto van al final, después de los demás."
        if "f-string" in detalle:
            return "Hay algo mal escrito en el texto con `f`. Revisa que cada llave `{` tenga su `}`."
        if "was never closed" in detalle:
            return "Abriste un paréntesis, corchete o llave y falta cerrarlo."
        if "unterminated string" in detalle:
            return "Falta la comilla que cierra el texto."
        if "unmatched" in detalle:
            return "Hay un paréntesis, corchete o llave de cierre que sobra."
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

    if isinstance(e, UnboundLocalError):
        nombre = re.search(r"'(\w+)'", detalle)
        cual = f"`{nombre[1]}`" if nombre else "una variable"
        return (
            f"La función usa {cual} antes de darle un valor. Lo que se guarda dentro de una función "
            "es aparte de lo que hay afuera: recíbelo como parámetro."
        )

    if isinstance(e, NameError):
        nombre = getattr(e, "name", None) or ""
        conocidos = [n for n in list(variables) + dir(builtins) if not n.startswith("_")]
        parecido = _parecido(nombre, conocidos)
        texto = f"Python no conoce el nombre `{nombre}`."
        if nombre in getattr(_objeto_actual(e), "__dict__", {}):
            return f"{texto} Es un dato del objeto: escribe `self.{nombre}`."
        if parecido:
            return f"{texto} ¿Querías escribir `{parecido}`?"
        if e.__traceback__ and _linea_del_error(e) is None:
            return f"{texto} La prueba lo necesita: créalo con ese mismo nombre, sin borrar el que venía."
        return f"{texto} Si es una variable, créala antes de usarla. Si es un texto, ponlo entre comillas."

    if isinstance(e, TypeError):
        sobre_clases = _explicar_clases(detalle, variables)
        if sobre_clases:
            return sobre_clases
        if "concatenate str" in detalle or (
            "unsupported operand" in detalle and "'str'" in detalle
        ):
            return (
                "Estás mezclando texto con números en una operación. Usa `int(...)` para calcular "
                "con el texto, o `str(...)` para unir el número."
            )
        if "unsupported operand" in detalle and "NoneType" in detalle:
            return "Estás operando con `None`, que significa «sin valor». ¿A una función le falta el `return`?"
        if "unsupported operand" in detalle and "datetime.date" in detalle:
            return "A una fecha solo se le suma o resta tiempo. Para sumar días usa `timedelta(days=...)`."
        for parte, explicacion in _ERRORES_DE_TIPO:
            if parte in detalle:
                return explicacion
        return "Estás usando un dato de un tipo que esta operación no acepta."

    if isinstance(e, ModuleNotFoundError):
        nombre = e.name or ""
        propios = [ruta.stem for ruta in Path().glob("*.py")]
        parecido = _parecido(nombre, propios + sorted(sys.stdlib_module_names))
        texto = f"No existe ningún módulo llamado `{nombre}`."
        return f"{texto} ¿Querías escribir `{parecido}`?" if parecido else f"{texto} Revisa cómo está escrito."
    if isinstance(e, ImportError):
        nombre = re.search(r"cannot import name '(\w+)' from '([\w.]+)'", detalle)
        if nombre:
            disponibles = [n for n in dir(sys.modules.get(nombre[2])) if not n.startswith("_")]
            parecido = _parecido(nombre[1], disponibles)
            texto = f"El módulo `{nombre[2]}` no tiene nada llamado `{nombre[1]}`."
            return f"{texto} ¿Querías escribir `{parecido}`?" if parecido else texto
        return "No se pudo traer ese módulo."

    if isinstance(e, AttributeError):
        if "'NoneType'" in detalle:
            return (
                "Esa variable guarda `None`. Suele pasar al guardar el resultado de `sort()` o "
                "`append()`: cambian la lista, pero no devuelven nada."
            )
        sin_cambio = re.search(r"property '(\w+)' of", detalle)
        if sin_cambio:
            return (
                f"`{sin_cambio[1]}` se calcula solo, así que no se le puede dar un valor. "
                "Cambia los datos de los que depende."
            )
        if "cannot assign to field" in detalle:
            return "Los objetos de esta clase no se pueden cambiar, porque se creó con `frozen=True`."
        nombre = e.name or ""
        parecido = _parecido(nombre, [n for n in dir(e.obj) if not n.startswith("_")])
        clase = type(e.obj).__name__
        if clase in _clases(variables):
            texto = f"Los objetos `{clase}` no tienen nada llamado `{nombre}`."
            if parecido:
                return f"{texto} ¿Querías escribir `{parecido}`?"
            if "__init__" in vars(type(e.obj)) and any(b.__name__ in _clases(variables) for b in type(e.obj).__bases__):
                return f"{texto} Si lo guarda la clase de la que hereda, falta `super().__init__(...)` en su `__init__`."
            return f"{texto} Si es un dato, guárdalo en `__init__` con `self.{nombre} = ...`."
        modulo = re.search(r"module '([\w.]+)' has no", detalle)
        texto = f"{f'El módulo `{modulo[1]}`' if modulo else 'Este tipo de dato'} no tiene nada llamado `{nombre}`."
        return f"{texto} ¿Querías escribir `{parecido}`?" if parecido else texto

    if isinstance(e, KeyError):
        return (
            f"No está `{detalle}`. Revisa cómo está escrito, con mayúsculas y tildes. "
            "Si puede faltar, compruébalo antes con `in`."
        )
    if isinstance(e, IndexError):
        if "empty sequence" in detalle:
            return "La lista está vacía: no hay nada que elegir."
        if "empty list" in detalle:
            return "La lista está vacía: no hay nada que sacar."
        return "Esa posición no existe. Se cuenta desde 0, así que la última es una menos que el largo."

    if isinstance(e, AssertionError):
        return "No se cumple lo que afirma este `assert`: la función no responde lo que se esperaba de ella."
    if isinstance(e, StopIteration):
        return "Ya no quedan datos por entregar, y `next(...)` pidió uno más."
    if isinstance(e, ZeroDivisionError):
        return "No se puede dividir entre cero."
    if isinstance(e, EOFError):
        return "Tu programa pidió más datos con `input()` de los que había disponibles."
    if isinstance(e, FileNotFoundError):
        presentes = sorted(os.listdir())
        sin_extension = [n for n in presentes if Path(n).stem == e.filename]
        parecido = sin_extension[0] if sin_extension else _parecido(str(e.filename), presentes)
        texto = f"No existe ningún archivo llamado `{e.filename}`."
        return f"{texto} ¿Querías escribir `{parecido}`?" if parecido else f"{texto} Revisa el nombre y su extensión."
    if isinstance(e, FileExistsError):
        return f"Ya existe un archivo llamado `{e.filename}`, y el modo `x` solo crea archivos nuevos."
    if isinstance(e, io.UnsupportedOperation):
        if "readable" in detalle:
            return "Abriste el archivo para escribir y estás intentando leerlo. Para leer se usa el modo `\"r\"`."
        return "Abriste el archivo para leer y estás intentando escribir en él. Usa el modo `\"w\"` o `\"a\"`."
    if isinstance(e, RuntimeError) and "changed size during iteration" in detalle:
        return "No agregues ni quites datos mientras recorres. Recorre una copia: `for x in list(...)`."
    if isinstance(e, json.JSONDecodeError):
        return "Ese texto no tiene formato JSON. ¿Está vacío, o le falta una comilla o una llave?"

    if isinstance(e, ValueError):
        if "mutable default" in detalle:
            return "Una lista o un diccionario por defecto se escribe `field(default_factory=list)`, para que cada objeto tenga el suyo."
        if "closed file" in detalle:
            return "El archivo ya está cerrado. Trabaja con él dentro del bloque `with`."
        if "isoformat" in detalle:
            return "La fecha debe tener la forma año-mes-día, como `2026-03-09`."
        if "out of range for month" in detalle or "month must be" in detalle:
            return "Esa fecha no existe en el calendario."
        if "math domain error" in detalle or "nonnegative input" in detalle:
            return "Esa operación no existe para este número. Por ejemplo, un número negativo no tiene raíz cuadrada."
        if "at least one data point" in detalle or "no median" in detalle:
            return "La lista está vacía: no hay datos para resumir."
        if "larger than population" in detalle:
            return "Pides más datos distintos de los que hay para elegir."
        if "invalid literal for int" in detalle:
            return "`int` no pudo convertir ese texto: solo acepta números enteros, sin letras ni punto."
        if "could not convert string to float" in detalle:
            return "`float` no pudo convertir ese texto: solo acepta números, con punto para los decimales."
        if "not in list" in detalle:
            return "Ese dato no está en la lista. Compruébalo antes con `in`."
        if "to unpack" in detalle:
            return "A la izquierda del `=` hay más o menos variables que datos a la derecha."
        if "is empty" in detalle or "empty sequence" in detalle:
            return "La lista está vacía, así que no tiene mayor ni menor."
        return "El dato tiene el tipo correcto, pero su contenido no sirve para esta operación."
    if isinstance(e, RecursionError):
        return "Una función se llama a sí misma sin parar. Revisa cuándo debe detenerse y que cada llamada se acerque a ese caso."
    return "El programa se detuvo en esta línea."


def _objeto_actual(e):
    """El `self` del método donde ocurrió el error, si ocurrió en uno."""
    actual, tb = None, e.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == ARCHIVO:
            actual = tb.tb_frame.f_locals.get("self")
        tb = tb.tb_next
    return actual


def _clases(variables):
    """Las clases que creó el programa, por nombre."""
    return {n: v for n, v in variables.items() if isinstance(v, type) and v.__module__ == "__main__"}


def _explicar_clases(detalle, variables):
    """Un TypeError que tiene que ver con las clases del programa, o None."""
    clases = _clases(variables)

    sin_datos = re.match(r"(\w+)\(\) takes no arguments", detalle)
    if sin_datos:
        return (
            f"La clase `{sin_datos[1]}` no recibe datos. Falta `__init__`, o está mal escrito: "
            "lleva dos guiones bajos a cada lado."
        )
    if "argument: 'self'" in detalle:
        return "Llamaste al método desde la clase, no desde un objeto. Créalo antes, con paréntesis y sus datos."
    de_mas = re.match(r"(\w+)\.(\w+)\(\) takes \d+ positional argument", detalle)
    if de_mas and de_mas[1] in clases:
        funcion = vars(clases[de_mas[1]]).get(de_mas[2])
        codigo = getattr(funcion, "__code__", None)
        if codigo and codigo.co_varnames[: codigo.co_argcount][:1] != ("self",):
            return f"Al método `{de_mas[2]}` le falta `self` como primer parámetro."
        return f"Le pasas a `{de_mas[2]}` más datos de los que recibe. `self` no se cuenta: lo pone Python."
    if re.search(r"__(str|repr)__ returned non-string", detalle):
        return "`__str__` debe devolver un texto con `return`. No lo muestra: de eso se encarga `print`."
    if "non-default argument" in detalle:
        return "En una clase con `@dataclass`, los campos con valor por defecto van al final."
    if re.search(r"'(method|function|builtin_function_or_method)'", detalle):
        return "Faltan los paréntesis después del nombre de una función o de un método: sin ellos no se ejecuta."
    if "'NoneType' object is not callable" in detalle:
        return "Eso vale `None` y no se puede llamar. ¿A la función que lo creó le falta el `return`?"

    propia = next((n for n in re.findall(r"'(\w+)'", detalle) if n in clases), None)
    if not propia:
        return None
    if "not supported between" in detalle:
        return f"Python no sabe cuál objeto `{propia}` va primero. Escribe `__lt__` en la clase, u ordena con `key`."
    if "unsupported operand" in detalle:
        return f"Python no sabe hacer esa operación con un objeto `{propia}`. Para `+`, la clase necesita `__add__`."
    if "has no len" in detalle:
        return f"Para usar `len` con un objeto `{propia}`, la clase necesita el método `__len__`."
    if "not iterable" in detalle:
        return f"Un objeto `{propia}` no se puede recorrer. Recorre la lista que tiene dentro, o escribe `__iter__` en la clase."
    if "subscriptable" in detalle:
        return f"Los datos de un objeto `{propia}` se leen con punto, no con corchetes."
    if "not callable" in detalle:
        return f"Hay paréntesis después de un objeto `{propia}`, que no es una función. ¿Falta un punto y el nombre de un método?"
    return None


# Partes del mensaje de un TypeError y lo que significan.
_ERRORES_DE_TIPO = [
    ("not supported between", "Estás comparando dos tipos de dato que no se pueden ordenar entre sí. Si uno viene de `input()`, conviértelo con `int(...)`."),
    ("multiply sequence", "Estás multiplicando dos textos. Convierte al menos uno con `int(...)`."),
    ("required positional argument", "A la función le faltan datos: compara lo que le pasas con los parámetros que recibe."),
    ("positional argument", "Le pasas a la función más datos de los que recibe."),
    ("unexpected keyword argument", "La función no tiene ningún parámetro con ese nombre."),
    ("'module' object is not callable", "Un módulo no se puede llamar. Usa una de las funciones que trae, como `random.randint(...)`."),
    ("not callable", "Hay paréntesis después de algo que no es una función. ¿Falta un operador, sobran los paréntesis, o le pusiste a una variable el nombre de una función?"),
    ("has no len", "`len` cuenta los datos de una lista, un texto o un diccionario, y este dato no es nada de eso."),
    ("unpack non-iterable", "A la izquierda del `=` hay varias variables y a la derecha, un solo dato."),
    ("not iterable", "Solo se puede recorrer algo que tenga varios datos: una lista, un texto, un diccionario o un `range(...)`."),
    ("interpreted as an integer", "Aquí hace falta un número entero. Si viene de `input()`, conviértelo con `int(...)`."),
    ("string indices must be integers", "Estás buscando una clave dentro de un texto. Al recorrer un diccionario, cada vuelta entrega la clave, no el dato."),
    ("list indices must be integers", "Una lista se lee por posición, no por nombre. ¿Falta escoger antes uno de sus datos?"),
    ("indices must be integers", "La posición entre corchetes debe ser un número entero."),
    ("'tuple' object does not support item", "Una tupla no se puede cambiar. Crea otra, o usa una lista."),
    ("'str' object does not support item", "Un texto no se puede cambiar por partes. Crea uno nuevo."),
    ("does not support item assignment", "Este tipo de dato no se puede cambiar con corchetes."),
    ("unhashable type", "Una lista o un diccionario no pueden ser clave ni estar en un conjunto, porque cambian. Usa una tupla."),
    ("write() argument must be str", "`write` solo guarda textos. Convierte el dato con `str(...)` o ponlo en un texto con `f`."),
    ("TextIOWrapper is not JSON", "En `json.dump` va primero el dato y después el archivo."),
    ("not JSON serializable", "JSON solo guarda textos, números, `True`, `False`, `None`, listas y diccionarios."),
    ("concatenate list", "`+` solo une una lista con otra lista. Para agregar un dato usa `append`."),
    ("expected str instance", "`join` solo une textos. Convierte antes cada dato con `str(...)`."),
    ("'set' object is not subscriptable", "Un conjunto no tiene posiciones. Conviértelo en lista con `sorted(...)`."),
    ("not subscriptable", "Los corchetes sirven con listas, textos, tuplas y diccionarios, y este dato no es nada de eso."),
]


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


def mismo_valor(uno, otro):
    """Compara lo que devuelve una función. `True` no es lo mismo que 1, y a los decimales se les perdona lo mínimo."""
    if isinstance(uno, float) or isinstance(otro, float):
        numeros = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (uno, otro))
        return numeros and (uno == otro or isclose(uno, otro, rel_tol=1e-9, abs_tol=1e-9))
    if type(uno) is not type(otro):
        return False
    if isinstance(uno, (list, tuple)):
        return len(uno) == len(otro) and all(map(mismo_valor, uno, otro))
    if isinstance(uno, dict):
        return uno.keys() == otro.keys() and all(mismo_valor(uno[k], otro[k]) for k in uno)
    return uno == otro


def mismo_archivo(nombre, obtenido, esperado):
    if obtenido is None:
        return False
    if nombre.endswith(".json"):  # importan los datos, no los espacios ni el orden
        try:
            return json.loads(obtenido) == json.loads(esperado)
        except json.JSONDecodeError:
            return False
    return misma_salida(obtenido, esperado)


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

_PALABRAS = {
    "if": ast.If,
    "for": ast.For,
    "while": ast.While,
    "break": ast.Break,
    "continue": ast.Continue,
    "def": ast.FunctionDef,
    "return": ast.Return,
    "and": ast.And,
    "or": ast.Or,
    "not": ast.Not,
    "in": ast.In,
    "try": ast.Try,
    "raise": ast.Raise,
    "with": ast.With,
    "class": ast.ClassDef,
    "lambda": ast.Lambda,
    "assert": ast.Assert,
    "yield": (ast.Yield, ast.YieldFrom),
    "f": ast.JoinedStr,  # un texto con f, como f"Hola, {nombre}"
    "[:]": ast.Slice,  # un tramo, como lista[1:4]
    "[for]": (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp),  # una comprensión
    "x if y else z": ast.IfExp,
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

    def metodo(nombre):
        return sum(
            isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == nombre
            for n in nodos
        )

    def cuantos(simbolo):
        return sum(isinstance(n, _PALABRAS[simbolo]) for n in nodos)

    def usa(simbolo):
        if simbolo in _PALABRAS:
            return cuantos(simbolo) > 0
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

    def decora(nombre):
        """¿Hay una función o una clase con @nombre encima? Con o sin paréntesis."""
        return any(
            re.match(rf"@{re.escape(nombre)}\b", "@" + ast.unparse(d))
            for n in nodos
            for d in getattr(n, "decorator_list", [])
        )

    def recursiva():
        """¿Alguna función o método se llama a sí mismo?"""
        for f in nodos:
            if isinstance(f, ast.FunctionDef):
                for n in ast.walk(f):
                    if isinstance(n, ast.Call) and f.name in (getattr(n.func, "id", ""), getattr(n.func, "attr", "")):
                        return True
        return False

    def lanza(error, accion):
        """¿Al ejecutar `accion` ocurre ese error, y no otro?"""
        try:
            accion()
        except Exception as e:
            return isinstance(e, error)
        return False

    def lee(nombre):
        return any(
            isinstance(n, ast.Name) and n.id == nombre and isinstance(n.ctx, ast.Load)
            for n in nodos
        )

    def importa(nombre):
        return any(
            (isinstance(n, ast.Import) and any(a.name == nombre for a in n.names))
            or (isinstance(n, ast.ImportFrom) and n.module == nombre)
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
        "nodos": nodos,  # el programa ya analizado, para lo que no cubren los demás
        "comentarios": comentarios,
        "llamadas": llamadas,
        "metodo": metodo,
        "importa": importa,
        "decora": decora,
        "lanza": lanza,
        "recursiva": recursiva,
        "cuantos": cuantos,
        "usa": usa,
        "lee": lee,
        "var": variables.get,
        "variables": variables,
        "re": re,
    }


def _ayudantes_de_pseudo(codigo, resultado):
    _, nombres, usadas = pseudo.traducir(codigo)

    def cuantos(palabra):
        return usadas.count(pseudo.sin_tildes(palabra).lower().replace(" ", ""))

    return {"codigo": codigo, "cuantos": cuantos, "usa": lambda palabra: cuantos(palabra) > 0, "variables": list(nombres.values()), "re": re}


def _probar_llamada(codigo, prueba, archivos, al_terminar):
    """Usa el programa como dice `llama` y compara lo que da. Con `limite`, tampoco puede dar más pasos que esos."""
    limite = prueba.get("limite")
    contador = Contador(limite) if limite else None
    r = ejecutar(codigo, prueba.get("entrada", ""), archivos, al_terminar=al_terminar, llama=prueba["llama"], contador=contador)
    lento = bool(contador and not r["error"] and contador.pasos > limite)
    obtenida = "" if r["error"] or lento else repr(r["valor"])
    return {
        "llama": prueba["llama"],
        "texto": prueba.get("texto"),
        "entrada": prueba.get("entrada", ""),
        "archivos": {},
        "esperada": prueba["da"],
        "obtenida": obtenida if len(obtenida) < 2000 else f"{obtenida[:2000]}…",
        "quedan": [],
        "error": r["error"],
        "pasos": contador.pasos if contador else None,
        "limite": limite,
        "lento": lento,
        "ok": not r["error"] and not lento and mismo_valor(r["valor"], ast.literal_eval(prueba["da"])),
    }


def calificar(codigo, pruebas, revisiones=(), archivos=None, lenguaje="python"):
    """Compara el programa con cada prueba. `archivos` son los que existen en todas."""
    informe = {"ok": False, "error": None, "pruebas": [], "revisiones": []}

    def revisar(resultado):
        if resultado["error"]:
            return
        ayudantes = (_ayudantes_de_pseudo if lenguaje == "pseudo" else _ayudantes)(codigo, resultado)
        for revision in revisiones:
            try:
                ok = bool(eval(revision["codigo"], dict(ayudantes)))
            except Exception:
                ok = False
            informe["revisiones"].append({"texto": revision["texto"], "ok": ok})

    for i, prueba in enumerate(pruebas):
        dados = {**(archivos or {}), **prueba.get("archivos", {})}
        if "llama" in prueba:
            p = _probar_llamada(codigo, prueba, dados, None if i else revisar)
            informe["pruebas"].append(p)
            if _de_escritura(p["error"]):
                informe["error"] = p["error"]
                return informe
            continue
        r = ejecutar(codigo, prueba.get("entrada", ""), dados, al_terminar=None if i else revisar, lenguaje=lenguaje)
        quedan = [
            {
                "nombre": nombre,
                "esperada": texto,
                "obtenida": r["archivos"].get(nombre),
                "ok": mismo_archivo(nombre, r["archivos"].get(nombre), texto),
            }
            for nombre, texto in prueba.get("quedan", {}).items()
        ]
        informe["pruebas"].append(
            {
                "entrada": prueba.get("entrada", ""),
                "archivos": dados,
                "esperada": prueba["salida"],
                "obtenida": r["salida"],
                "quedan": quedan,
                "error": r["error"],
                "ok": r["error"] is None
                and misma_salida(r["salida"], prueba["salida"])
                and all(q["ok"] for q in quedan),
            }
        )
        # Un error de sintaxis es igual en todas las pruebas: basta con mostrarlo una vez.
        if _de_escritura(r["error"]):
            informe["error"] = r["error"]
            return informe

    informe["ok"] = (
        all(p["ok"] for p in informe["pruebas"])
        and len(informe["revisiones"]) == len(revisiones)
        and all(r["ok"] for r in informe["revisiones"])
    )
    return informe


def _de_escritura(error):
    return bool(error) and (error.get("de_escritura", False) or error["tipo"] in ("SyntaxError", "IndentationError", "TabError"))


MAX_SEGUIR = 800


def seguir_pasos(codigo, entrada="", archivos=None, lenguaje="python"):
    """El programa línea por línea: qué se ejecuta y cómo queda todo después."""
    r = ejecutar(codigo, entrada, archivos, mostrar_entrada=True, lenguaje=lenguaje, seguir=MAX_SEGUIR)
    escrito = _de_escritura(r["error"])
    marcas = {}
    if not escrito:
        python, nombres = (pseudo.traducir(codigo)[:2]) if lenguaje == "pseudo" else (codigo, {})
        marcas = {nombres.get(lista, lista): {nombres.get(i, i): que for i, que in suyas.items()} for lista, suyas in apuntadores(python).items()}
    return {"pasos": r["pasos"], "salida": r["salida"], "error": r["error"], "cortado": r.get("cortado", False), "marcas": marcas}


def _llamada_mal_escrita(llama):
    try:
        ast.parse(llama or "0")
    except SyntaxError as e:
        return {"tipo": "Prueba mal escrita", "linea": None, "detalle": e.msg, "explicacion": "Lo que falla no es tu función, sino las líneas con que la pruebas. Revisa sus paréntesis, comas y comillas."}
    return None


def atender(peticion_json):
    """Punto de entrada desde el navegador: recibe y devuelve JSON."""
    p = json.loads(peticion_json)
    archivos, lenguaje = p.get("archivos", {}), p.get("lenguaje", "python")
    if p["tipo"] == "calificar":
        respuesta = calificar(p["codigo"], p["pruebas"], p.get("revisiones", []), archivos, lenguaje)
    elif p["tipo"] == "seguir":
        respuesta = seguir_pasos(p["codigo"], p.get("entrada", ""), archivos, lenguaje)
    elif mal := _llamada_mal_escrita(p.get("llama")):
        respuesta = {"salida": "", "error": mal, "archivos": {}}
    else:
        contador = Contador() if p.get("contar") else None
        r = ejecutar(p["codigo"], p.get("entrada", ""), archivos, mostrar_entrada=True, lenguaje=lenguaje, llama=p.get("llama", ""), contador=contador)
        cambiados = {n: texto for n, texto in r["archivos"].items() if archivos.get(n) != texto}
        respuesta = {"salida": r["salida"], "error": r["error"], "archivos": cambiados}
        if p.get("llama") and not r["error"]:
            respuesta["valor"] = repr(r["valor"])
        if contador:
            respuesta["pasos"] = contador.pasos
    return json.dumps(respuesta, ensure_ascii=False)
