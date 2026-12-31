"""Pseudocódigo en español que se puede ejecutar.

Sigue la forma de PSeInt, el programa con que más se enseña en América Latina.
Cada línea se traduce a una sola de Python: así los errores y el paso a paso
dicen la línea que escribió quien aprende.
"""

import keyword
import math
import random
import re
import unicodedata


class ErrorDePseudo(Exception):
    """El pseudocódigo está mal escrito en esa línea."""

    def __init__(self, linea, explicacion):
        super().__init__(explicacion)
        self.linea = linea


def sin_tildes(texto):
    """El mismo texto, letra por letra, sin tildes. La ñ se queda."""
    sueltas = unicodedata.normalize("NFD", texto)
    return unicodedata.normalize("NFC", "".join(c for c in sueltas if unicodedata.category(c) != "Mn" or c == "\u0303"))


# ------------------------------------------------------------- lo que se usa


def mostrar(valor):
    """Un valor como se ve en la pantalla."""
    if isinstance(valor, bool):
        return "Verdadero" if valor else "Falso"
    if isinstance(valor, float):
        return str(int(valor)) if valor == int(valor) else str(round(valor, 10))
    return str(valor)


def mostrar_dato(valor):
    """Un valor como se escribe en el pseudocódigo: los textos llevan comillas."""
    return f'"{valor}"' if isinstance(valor, str) else mostrar(valor)


def _escribir(*valores, final="\n"):
    print("".join(mostrar(v) for v in valores), end=final)


def _leer(texto):
    """Lo que se lee es un número si lo parece. Si no, un texto."""
    limpio = texto.strip()
    if re.fullmatch(r"[+-]?\d+", limpio):
        return int(limpio)
    if re.fullmatch(r"[+-]?\d+[.,]\d+", limpio):
        return float(limpio.replace(",", "."))
    return {"verdadero": True, "falso": False}.get(limpio.lower(), limpio)


def _hasta(inicio, fin, paso=1):
    """Los números de un `Para`, con el último incluido."""
    while inicio <= fin if paso > 0 else inicio >= fin:
        yield inicio
        inicio += paso


FUNCIONES = {
    "rc": "_raiz_", "raiz": "_raiz_", "abs": "abs", "trunc": "_trunc_", "redon": "_redon_", "azar": "_azar_",
    "longitud": "len", "mayusculas": "_mayusculas_", "minusculas": "_minusculas_", "subcadena": "_subcadena_",
}
AYUDANTES = {
    "_escribir_": _escribir,
    "_leer_": _leer,
    "_hasta_": _hasta,
    "_raiz_": math.sqrt,
    "_trunc_": math.trunc,
    "_redon_": lambda n: math.floor(n + 0.5),
    "_azar_": random.randrange,
    "_mayusculas_": str.upper,
    "_minusculas_": str.lower,
    "_subcadena_": lambda texto, desde, hasta: texto[desde : hasta + 1],
}
PALABRAS = {"y": "and", "o": "or", "no": "not", "mod": "%", "verdadero": "True", "falso": "False"}
SIGNOS = {"=": "==", "<>": "!=", "^": "**", "&": "and", "|": "or", "~": "not"}
RESERVADAS = {
    "algoritmo", "finalgoritmo", "proceso", "finproceso", "leer", "escribir", "si", "entonces", "sino", "finsi", "mientras", "hacer", "finmientras",
    "repetir", "hasta", "que", "para", "con", "paso", "finpara", "segun", "de", "otro", "modo", "finsegun", "funcion", "finfuncion", "definir", "como",
}

FICHA = re.compile(r"""\s*(?:(?P<texto>"[^"]*"|'[^']*')|(?P<numero>\d+(?:\.\d+)?)|(?P<nombre>[^\W\d]\w*)|(?P<signo><-|<=|>=|<>|!=|==|[-+*/^%=<>&|~(),\[\]:]))""")


# ---------------------------------------------------------------- traducir


class Traductor:
    def __init__(self, codigo):
        self.lineas = unicodedata.normalize("NFC", codigo).split("\n")
        self.python = []
        self.abiertos = []  # los bloques que faltan por cerrar
        self.nombres = {}  # cómo se escribió cada variable la primera vez
        self.usadas = []  # la palabra con que empieza cada línea

    def fallar(self, explicacion, linea=None):
        raise ErrorDePseudo(linea or self.n, explicacion)

    def traducir(self):
        for self.n, original in enumerate(self.lineas, 1):
            linea = self._sin_comentario(original).strip().rstrip(";").strip()
            self.margen = sum(a["hondo"] for a in self.abiertos)  # con el que queda esta línea
            escrita = self._linea(linea) if linea else ""
            self.python.append("    " * self.margen + escrita)
        if self.abiertos:
            abierto = self.abiertos[-1]
            self.fallar(f"Este `{abierto['que']}` no se cierra. Al final de su bloque va `{abierto['cierra']}`.", abierto["linea"])
        python = "\n".join(self.python)
        try:
            compile(python, "", "exec")
        except SyntaxError as e:
            self.fallar("No entiendo cómo está escrita esta línea. Revisa los paréntesis, las comas y los signos.", e.lineno)
        return python

    def _sin_comentario(self, linea):
        return re.sub(r"""("[^"]*"|'[^']*')|//.*""", lambda m: m[1] or "", linea)

    # ---- expresiones

    def _fichas(self, texto):
        fichas, i = [], 0
        while texto[i:].strip():
            m = FICHA.match(texto, i)
            if not m:
                resto = texto[i:].strip()
                if resto[0] in "\"'":
                    self.fallar("Falta la comilla que cierra el texto.")
                self.fallar(f"No entiendo `{resto[0]}` en esta línea.")
            fichas.append((m.lastgroup, m[m.lastgroup]))
            i = m.end()
        return fichas

    def _nombre(self, escrito):
        simple = sin_tildes(escrito).lower()
        if simple in RESERVADAS:
            self.fallar(f"`{escrito}` es una palabra del pseudocódigo. Ponle otro nombre a la variable, o revisa si falta algo en la línea.")
        # Python tiene sus propias palabras: con un guion al final, nunca chocan.
        en_python = f"{simple}_" if keyword.iskeyword(simple) or simple in ("print", "input", "len", "abs") else simple
        self.nombres.setdefault(en_python, escrito)
        return en_python

    def _expresion(self, texto, donde):
        """Traduce una cuenta o una condición."""
        fichas = self._fichas(texto)
        if not fichas:
            self.fallar(f"Falta {donde}.")
        partes, abiertos, antes = [], 0, None
        for i, (tipo, valor) in enumerate(fichas):
            es_dato = tipo in ("texto", "numero") or (tipo == "nombre" and sin_tildes(valor).lower() not in ("y", "o", "no", "mod")) or valor == "("
            if es_dato and antes == "dato" and valor != "(":
                self.fallar(f"Entre `{fichas[i - 1][1]}` y `{valor}` falta un signo o una coma.")
            if tipo == "signo" and valor == "<-":
                self.fallar("La flecha `<-` guarda un dato y va al comienzo, después del nombre. Para comparar se usa `=`.")
            if valor == "(":
                abiertos += 1
            if valor == ")":
                abiertos -= 1
                if abiertos < 0:
                    self.fallar("Hay un paréntesis de cierre que sobra.")
            siguiente = fichas[i + 1][1] if i + 1 < len(fichas) else ""
            partes.append(self._ficha(tipo, valor, siguiente))
            antes = "dato" if (es_dato and valor != "(") or valor == ")" else "signo"
        if abiertos:
            self.fallar("Abriste un paréntesis y falta cerrarlo.")
        if antes == "signo":
            self.fallar(f"Después de `{fichas[-1][1]}` falta un dato.")
        if fichas[0][0] == "signo" and fichas[0][1] not in ("(", "-", "+", "~"):
            self.fallar(f"Antes de `{fichas[0][1]}` falta un dato.")
        return " ".join(partes)

    def _ficha(self, tipo, valor, siguiente):
        if tipo == "texto":
            return repr(valor[1:-1])
        if tipo == "numero":
            return valor if "." in valor else str(int(valor))
        if tipo == "signo":
            return SIGNOS.get(valor, valor)
        simple = sin_tildes(valor).lower()
        if simple in PALABRAS:
            return PALABRAS[simple]
        if siguiente == "(" and simple in FUNCIONES:
            return FUNCIONES[simple]
        return self._nombre(valor)

    def _partir(self, texto):
        """Separa por las comas que no están dentro de un paréntesis ni de un texto."""
        partes, hondo, actual, comilla = [], 0, "", None
        for c in texto:
            if comilla:
                comilla = None if c == comilla else comilla
            elif c in "\"'":
                comilla = c
            elif c in "([":
                hondo += 1
            elif c in ")]":
                hondo -= 1
            elif c == "," and hondo == 0:
                partes.append(actual)
                actual = ""
                continue
            actual += c
        return [*partes, actual]

    # ---- instrucciones

    def _abrir(self, que, cierra, **mas):
        self.abiertos.append({"que": que, "cierra": cierra, "linea": self.n, "hondo": 1, "vacio": True, **mas})

    def _linea(self, linea):
        plana = sin_tildes(linea).lower()
        palabra = re.match(r"[a-z]*", plana)[0]
        dos = " ".join(plana.split()[:2])
        es_cierre = palabra.startswith("fin") and palabra not in ("fin", "final") or dos == "hasta que"
        if self.abiertos and not es_cierre and palabra != "sino":
            self.abiertos[-1]["vacio"] = False
        for forma, hacer in self.FORMAS:
            if re.match(forma, plana):
                self.usadas.append("hastaque" if dos == "hasta que" else palabra)
                return hacer(self, linea, plana)
        guarda = re.match(r"\s*([^\W\d]\w*)\s*(<-|:=|←|=)(.*)", linea)
        if guarda:
            if guarda[2] == "=":
                self.fallar(f"Para guardar un dato se usa la flecha: `{guarda[1]} <- {guarda[3].strip()}`. El `=` compara.")
            self.usadas.append("<-")
            return f"{self._nombre(guarda[1])} = {self._expresion(guarda[3], f'lo que se guarda en `{guarda[1]}`')}"
        if re.match(r"\s*[^\W\d]\w*\s*\(", linea):
            self.usadas.append("llamada")
            return self._expresion(linea, "la llamada")
        cerca = {"escriba": "Escribir", "escribe": "Escribir", "imprimir": "Escribir", "mostrar": "Escribir", "lea": "Leer", "lee": "Leer", "else": "Sino", "if": "Si", "while": "Mientras", "for": "Para", "print": "Escribir", "fin": "FinSi"}
        if palabra in cerca:
            self.fallar(f"No conozco la instrucción `{linea.split()[0]}`. ¿Querías escribir `{cerca[palabra]}`?")
        self.fallar("No entiendo esta línea. Debe empezar con una instrucción, como `Leer`, `Escribir` o `Si`, o guardar un dato con `<-`.")

    def _titulo(self, linea, plana):
        if self.abiertos:
            self.fallar("El título va en la primera línea.")
        return "pass"

    def _final(self, linea, plana):
        if self.abiertos:
            a = self.abiertos[-1]
            self.fallar(f"Antes del final falta cerrar el `{a['que']}` de la línea {a['linea']} con `{a['cierra']}`.")
        return "pass"

    def _leer(self, linea, plana):
        nombres = [n.strip() for n in linea[4:].split(",")]
        if not all(re.fullmatch(r"[^\W\d]\w*", n) for n in nombres):
            self.fallar("Después de `Leer` va el nombre de una variable, sin comillas ni cuentas. Si son varias, separadas con comas.")
        destinos = [self._nombre(n) for n in nombres]
        return "; ".join(f"{d} = _leer_(input())" for d in destinos)

    def _escribir(self, linea, plana):
        seguido = re.match(r"escribir\s+sin\s+saltar\b", plana)
        partes = self._partir(linea[seguido.end() if seguido else 8 :])
        datos = ", ".join(self._expresion(p, "lo que se muestra") for p in partes)
        return f"_escribir_({datos}, final='')" if seguido else f"_escribir_({datos})"

    def _si(self, linea, plana):
        m = re.match(r"si\b(.*)\bentonces$", plana)
        if not m:
            self.fallar("Al final de un `Si` va la palabra `Entonces`.")
        condicion = self._expresion(linea[2 : m.end(1)], "la condición")
        self._abrir("Si", "FinSi")
        return f"if {condicion}:"

    def _sino(self, linea, plana):
        a = self.abiertos[-1] if self.abiertos else None
        if not a or a["que"] != "Si":
            self.fallar("Este `Sino` no está dentro de ningún `Si`." if not a else f"Este `Sino` está dentro de un `{a['que']}` que falta cerrar con `{a['cierra']}`.")
        if a.get("sino"):
            self.fallar("Este `Si` ya tiene un `Sino`.")
        if plana != "sino":
            self.fallar("`Sino` va solo en su línea, sin condición. Para hacer otra pregunta, pon un `Si` adentro.")
        self._no_vacio(a)
        a.update(sino=True, vacio=True)
        self.margen -= 1
        return "else:"

    def _no_vacio(self, a):
        if a["vacio"]:
            self.fallar(f"No hay nada adentro del `{a['que']}` de la línea {a['linea']}.")

    def _cerrar(self, linea, plana):
        cierra = re.match(r"fin\s*(\w+)", plana)[1]
        esperado = self.abiertos[-1] if self.abiertos else None
        if not esperado:
            self.fallar(f"`{linea}` no cierra nada: no hay ningún bloque abierto.")
        if sin_tildes(esperado["cierra"]).lower() != f"fin{cierra}":
            self.fallar(f"Aquí va `{esperado['cierra']}`, porque falta cerrar el `{esperado['que']}` de la línea {esperado['linea']}.")
        self._no_vacio(esperado)
        self.abiertos.pop()  # la línea queda al final del bloque, con el margen de adentro
        return f"return {esperado['da']}" if esperado.get("da") else "pass"

    def _mientras(self, linea, plana):
        m = re.match(r"mientras\b(.*)\bhacer$", plana)
        if not m:
            self.fallar("Al final de un `Mientras` va la palabra `Hacer`.")
        condicion = self._expresion(linea[8 : m.end(1)], "la condición")
        self._abrir("Mientras", "FinMientras")
        return f"while {condicion}:"

    def _repetir(self, linea, plana):
        if plana != "repetir":
            self.fallar("`Repetir` va solo en su línea. La condición va al final del bloque, en `Hasta Que`.")
        self._abrir("Repetir", "Hasta Que")
        return "while True:"

    def _hasta_que(self, linea, plana):
        a = self.abiertos[-1] if self.abiertos else None
        if not a or a["que"] != "Repetir":
            self.fallar("Este `Hasta Que` no cierra ningún `Repetir`." if not a else f"Antes falta cerrar el `{a['que']}` de la línea {a['linea']} con `{a['cierra']}`.")
        self._no_vacio(a)
        self.abiertos.pop()
        return f"if {self._expresion(linea[re.match(r'hasta\s+que', plana).end():], 'la condición')}: break"

    def _para(self, linea, plana):
        m = re.match(r"para\s+(\w+)\s*(?:<-|:=|←|=)(.+?)\bhasta\b(.+?)(?:\bcon\s+paso\b(.+?))?\bhacer$", plana)
        if not m:
            self.fallar("Un `Para` se escribe así: `Para i <- 1 Hasta 10 Hacer`. Si no va de uno en uno, agrega `Con Paso 2` antes de `Hacer`.")
        variable = self._nombre(linea[m.start(1) : m.end(1)])
        partes = [self._expresion(linea[m.start(i) : m.end(i)], "un número en el `Para`") for i in (2, 3, 4) if m[i]]
        self._abrir("Para", "FinPara")
        return f"for {variable} in _hasta_({', '.join(partes)}):"

    def _segun(self, linea, plana):
        m = re.match(r"segun\b(.*)\bhacer$", plana)
        if not m:
            self.fallar("Al final de un `Segun` va la palabra `Hacer`.")
        dato = self._expresion(linea[5 : m.end(1)], "el dato que decide")
        profundidad = len(self.abiertos)
        self._abrir("Segun", "FinSegun", hondo=0, casos=0, dato=f"_segun_{profundidad}")
        return f"_segun_{profundidad} = {dato}"

    def _caso(self, linea, plana):
        a = self.abiertos[-1] if self.abiertos else None
        if not a or a["que"] != "Segun":
            self.fallar("Los dos puntos `:` solo se usan en los casos de un `Segun`.")
        valores, resto = re.match(r"""((?:"[^"]*"|'[^']*'|[^:])*):(.*)""", linea).groups()
        if resto.strip():
            self.fallar("Después de los dos puntos, lo que se hace en ese caso va en la línea siguiente.")
        a["vacio"] = False
        es_otro = plana.startswith("de otro modo")
        if a.get("otro"):
            self.fallar("`De Otro Modo` va de último.")
        if es_otro:
            a["otro"] = True
            condicion = "else"
            if not a["casos"]:
                self.fallar("Antes de `De Otro Modo` va al menos un caso.")
        else:
            opciones = "".join(f"{self._expresion(v, 'el valor del caso')}, " for v in self._partir(valores))
            condicion = f"{'elif' if a['casos'] else 'if'} {a['dato']} in ({opciones})"
        self.margen -= a["hondo"]
        a["hondo"] = 1
        a["casos"] += 1
        return f"{condicion}:"

    def _funcion(self, linea, plana):
        if self.abiertos:
            self.fallar("Una función va aparte, antes del algoritmo, y no dentro de otro bloque.")
        m = re.fullmatch(r"funcion\s+(?:(\w+)\s*(?:<-|←|=)\s*)?(\w+)\s*\(([^)]*)\)", plana)
        if not m:
            self.fallar("Una función se escribe así: `Funcion resultado <- Nombre(dato)`.")
        da = self._nombre(linea[m.start(1) : m.end(1)]) if m[1] else None
        nombre = self._nombre(linea[m.start(2) : m.end(2)])
        datos = [self._nombre(p.strip()) for p in linea[m.start(3) : m.end(3)].split(",") if p.strip()]
        self._abrir("Funcion", "FinFuncion", da=da)
        return f"def {nombre}({', '.join(datos)}):"

    def _definir(self, linea, plana):
        if not re.fullmatch(r"definir\s+.+\s+como\s+\w+", plana):
            self.fallar("Se escribe así: `Definir edad Como Entero`.")
        return "pass"

    FORMAS = [
        (r"(algoritmo|proceso)\b", _titulo),
        (r"fin\s*(algoritmo|proceso)$", _final),
        (r"leer\b", _leer),
        (r"escribir\b", _escribir),
        (r"si\b(?!\s*<-)", _si),
        (r"sino\b", _sino),
        (r"mientras\b", _mientras),
        (r"repetir\b", _repetir),
        (r"hasta\s+que\b", _hasta_que),
        (r"para\b", _para),
        (r"segun\b", _segun),
        (r"funcion\b", _funcion),
        (r"definir\b", _definir),
        (r"fin\s*(si|mientras|para|segun|funcion)$", _cerrar),
        (r"de otro modo\s*:", _caso),
        (r"""("[^"]*"|'[^']*'|[^:"'(])+:""", _caso),
    ]


def traducir(codigo):
    """El programa en Python, los nombres como se escribieron y las palabras que usa."""
    traductor = Traductor(codigo)
    return traductor.traducir(), traductor.nombres, traductor.usadas


# ----------------------------------------------------------------- errores


def explicar(e, nombres):
    """El nombre y la explicación de lo que salió mal al ejecutar."""
    detalle = str(e)
    if isinstance(e, NameError):
        nombre = nombres.get(e.name, e.name)
        if "()" in detalle:
            return "Función desconocida", f"No existe ninguna función llamada `{nombre}`."
        return "Variable sin valor", f"`{nombre}` todavía no tiene ningún valor. Léela o guárdale uno antes de usarla: `{nombre} <- 0`."
    if isinstance(e, ZeroDivisionError):
        return "División entre cero", "No se puede dividir entre cero. Comprueba antes que el número no sea 0."
    if isinstance(e, EOFError):
        return "Faltan datos", "El algoritmo pidió más datos de los que había. ¿Hay un `Leer` de más, o un ciclo que lee sin parar?"
    if isinstance(e, TypeError):
        if "not callable" in detalle:
            return "No es una función", "Hay un paréntesis después de una variable. ¿Falta un signo?"
        if "argument" in detalle:
            return "Datos de la función", "Le pasas a la función más o menos datos de los que recibe."
        if "not supported between" in detalle:
            return "Datos distintos", "Estás comparando un número con un texto, y no se sabe cuál va primero."
        return "Datos distintos", "Estás mezclando textos y números en una cuenta. Para mostrarlos juntos, sepáralos con comas: `Escribir \"Total: \", total`."
    if isinstance(e, ValueError):
        return "Cuenta imposible", "Esa operación no existe para ese número. Por ejemplo, un número negativo no tiene raíz cuadrada."
    if isinstance(e, RecursionError):
        return "Llamadas sin fin", "Una función se llama a sí misma sin parar."
    return "Algo salió mal", "El algoritmo se detuvo en esta línea."
