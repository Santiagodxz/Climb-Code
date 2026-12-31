"""Comprueba que todas las lecciones estén bien: python verificar.py

Ejecuta cada ejemplo, cada pregunta y cada solución, y confirma que:
- los ejemplos muestran la salida que promete la teoría y dejan los archivos que dice;
- las respuestas correctas de los cuestionarios lo son de verdad;
- las líneas para ordenar tienen un solo orden posible;
- cada solución pasa todas sus pruebas;
- el código inicial de cada reto todavía NO las pasa;
- en Algoritmia, las pruebas de escritorio dicen lo que de verdad pasa en cada línea, los
  pasos son los que se cuentan y una solución lenta no cabe en el límite.

Las lecciones de HTML, JavaScript, TypeScript, React, SQL y Git, y los dibujos de las de
Algoritmia, los revisan los programas de la carpeta revisores/ en Chrome o Edge, sin abrir
ninguna ventana. Además, todo lo que las lecciones de Git escriben en la terminal se repite
en el Git de verdad, en carpetas temporales, y debe dar lo mismo.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from itertools import permutations
from pathlib import Path

RAIZ = Path(__file__).parent
sys.path[:0] = [str(RAIZ / "web" / "motor" / "python"), str(RAIZ / "revisores")]
sys.stdout.reconfigure(encoding="utf-8")

from calificador import ARCHIVO, _usar, calificar, ejecutar, misma_salida, mismo_archivo, mismo_valor, seguir_pasos  # noqa: E402
from contenido import cargar_cursos  # noqa: E402
from git_real import buscar_git, comparar_todos  # noqa: E402
from iniciar import Manejador, Servidor  # noqa: E402
from pasos import Contador  # noqa: E402
from pseudo import ErrorDePseudo, traducir  # noqa: E402

BLOQUE = re.compile(r"^```(\w+)(?: ([\w.-]+))?\n(.*?)^```$", re.M | re.S)
EJECUTABLES = ("python", "pseudo")
DIBUJOS = ("casillas", "arbol", "grafo", "diagrama", "crecimiento", "tabla")  # los prueba revisores/algoritmia.js
CONOCIDOS = (*EJECUTABLES, "entrada", "salida", "error", "archivo", "queda", "rastro", "vista", *DIBUJOS)

fallos = []
cuenta = Counter()


def exigir(condicion, donde, mensaje):
    if not condicion:
        fallos.append(f"{donde}: {mensaje}")


def revisar_teoria(donde, teoria):
    bloques = BLOQUE.findall(teoria)
    archivos = {}  # los que ya mostró la lección; sirven para todos los ejemplos que siguen
    for i, (lenguaje, marca, codigo) in enumerate(bloques):
        exigir(lenguaje in CONOCIDOS, donde, f"bloque desconocido «{lenguaje}»")
        if lenguaje == "archivo":
            archivos[marca] = codigo
        if lenguaje == "diagrama":
            exigir_pseudo(donde, codigo)
        if lenguaje not in EJECUTABLES:
            continue
        cuenta["ejemplos"] += 1
        siguientes = bloques[i + 1 : i + 7]
        entrada = siguientes.pop(0)[2] if siguientes and siguientes[0][0] == "entrada" else ""
        r = ejecutar(codigo, entrada, archivos, mostrar_entrada=True, lenguaje=lenguaje)
        propios = {}
        for tipo, _, texto in siguientes:
            if tipo in EJECUTABLES:
                break
            propios.setdefault(tipo, texto)
        if "rastro" in propios:
            revisar_rastro(donde, codigo, entrada, lenguaje, propios["rastro"])
        exigir(marca == "pasos" or "vista" not in propios, donde, f"tiene una vista, pero le falta la marca `pasos`:\n{codigo}")
        if marca == "pasos":
            revisar_vista(donde, codigo, entrada, lenguaje, propios.get("vista", ""))
        esperada = siguientes[0][2] if siguientes and siguientes[0][0] == "salida" else None
        cambiados = {n: t for n, t in r["archivos"].items() if archivos.get(n) != t}
        for tipo, nombre, texto in siguientes[esperada is not None :]:
            if tipo != "queda":
                break
            exigir(misma_salida(cambiados.pop(nombre, ""), texto), donde, f"{nombre} no queda así:\n{codigo}→ {r['archivos'].get(nombre)!r}")
        exigir(not cambiados, donde, f"falta mostrar cómo quedan {list(cambiados)}:\n{codigo}")
        if esperada is not None:
            exigir(misma_salida(r["salida"], esperada), donde, f"la salida no coincide:\n{codigo}→ {r['salida']!r}")
        if marca == "error":
            exigir(r["error"], donde, f"el ejemplo debería fallar:\n{codigo}")
            mensaje = next((b[2].strip() for b in siguientes[:2] if b[0] == "error"), None)
            if mensaje and r["error"]:
                e = r["error"]
                real = f"{e['tipo']}, línea {e['linea']}: {e['detalle']}"
                exigir(real.startswith(mensaje), donde, f"mensaje de error distinto: {real}")
        else:
            exigir(not r["error"], donde, f"el ejemplo falla: {r['error']}\n{codigo}")
            exigir(esperada is not None or not r["salida"], donde, f"falta mostrar la salida de:\n{codigo}")


def exigir_pseudo(donde, codigo):
    try:
        traducir(codigo)
    except ErrorDePseudo as e:
        exigir(False, donde, f"el pseudocódigo está mal escrito, línea {e.linea}: {e}\n{codigo}")


def rastro_real(codigo, entrada, lenguaje, columnas):
    """La prueba de escritorio de un programa: una fila por cada línea que cambia algo de lo que se anota."""
    r = seguir_pasos(codigo, entrada, lenguaje=lenguaje)
    pantalla = ejecutar(codigo, entrada, lenguaje=lenguaje)["salida"]
    escrito, filas, antes = 0, [], {}
    comillas = str.maketrans("", "", "\"'")
    for paso in r["pasos"][1:]:
        todas = {n: v for marco in paso["estado"] for n, v in marco["variables"].items()}
        ahora = {n: en_texto(todas[n]).translate(comillas) for n in columnas if n in todas}
        fila = [ahora[n] if ahora.get(n) != antes.get(n) and n in ahora else "" for n in columnas]
        # Sin lo que se leyó, la pantalla es lo que muestra el programa.
        if "pantalla" in columnas and paso["linea"] in _lineas_que_muestran(codigo):
            linea, _, _ = pantalla[escrito:].partition("\n")
            escrito += len(linea) + 1
            fila[columnas.index("pantalla")] = linea
        if any(fila):
            filas.append([str(paso["linea"]), *fila])
        antes = ahora
    return filas


def _lineas_que_muestran(codigo):
    return {i for i, linea in enumerate(codigo.split("\n"), 1) if re.match(r"\s*(print\(|Escribir\b)", linea)}


def en_texto(v):
    """Un valor de los que anota el seguidor, en una sola línea."""
    if isinstance(v, str):
        return v
    if datos := next((v[t] for t in ("lista", "cola") if t in v), None):
        return f"[{', '.join(map(en_texto, datos))}]"
    if "pares" in v:
        return "{" + ", ".join(f"{k}: {en_texto(x)}" for k, x in v["pares"]) + "}"
    return "[]" if "lista" in v or "cola" in v else "{" + ", ".join(v["conjunto"]) + "}" if "conjunto" in v else "(" + ", ".join(map(en_texto, v["tupla"])) + ")"


def revisar_rastro(donde, codigo, entrada, lenguaje, texto):
    columnas, *filas = [[c.strip().removeprefix("?") for c in linea.split("|")] for linea in texto.strip().split("\n")]
    exigir(columnas[0] == "línea", donde, "la prueba de escritorio empieza por la columna «línea»")
    reales = rastro_real(codigo, entrada, lenguaje, columnas[1:])
    if filas != reales:
        asi = "\n".join(" | ".join(f) for f in [columnas, *reales])
        exigir(False, donde, f"la prueba de escritorio es otra:\n{codigo}\n{asi}")


def revisar_vista(donde, codigo, entrada, lenguaje, vista):
    r = seguir_pasos(codigo, entrada, lenguaje=lenguaje)
    exigir(not r["cortado"], donde, f"son demasiados pasos para seguirlos:\n{codigo}")
    existen = {n for p in r["pasos"] for m in p["estado"] for nombre, v in m["variables"].items() for n in _nombres(nombre, v)}
    for linea in vista.strip().split("\n") if vista.strip() else []:
        que, *resto = linea.split()
        nombrados = {
            "grafo": lambda: [resto[0], *(x.split("=")[1] for x in resto[1:])],
            "titulos": lambda: [x for x in resto if x != "-"],
            "tramo": lambda: [re.sub(r"[+-]\d+$", "", x) for x in resto],
            "hechas": lambda: [resto[0], re.sub(r"[+-]\d+$", "", resto[2])],
            "barras": lambda: resto, "monton": lambda: resto, "oculta": lambda: resto,
        }.get(que, list)()
        for n in nombrados:
            exigir(n in existen or n.isdigit(), donde, f"la vista nombra `{n}`, que no existe en:\n{codigo}")


def _nombres(nombre, v):
    yield nombre
    if isinstance(v, dict) and "objeto" in v:
        for dentro, x in v["datos"].items():
            yield from _nombres(f"{nombre}.{dentro}", x) if not (isinstance(x, dict) and "objeto" in x) else ()


def da_la_salida(orden, p, lenguaje="python"):
    """Un orden equivocado puede no terminar nunca: se corta a las 5000 líneas."""
    quedan = 5000
    codigo = "\n".join(orden)
    try:
        compile(codigo if lenguaje == "python" else traducir(codigo)[0], ARCHIVO, "exec")
    except (SyntaxError, ErrorDePseudo):  # la mayoría: así no hace falta prepararles una carpeta
        return False

    def contar(marco, *_):
        nonlocal quedan
        if marco.f_code.co_filename != ARCHIVO:
            return None
        quedan -= 1
        if quedan < 0:
            raise TimeoutError
        return contar

    sys.settrace(contar)
    try:
        r = ejecutar(codigo, p.get("entrada", ""), p.get("archivos"), lenguaje=lenguaje)
    finally:
        sys.settrace(None)
    return not r["error"] and misma_salida(r["salida"], p["salida"])


def lo_que_da(p, lenguaje):
    """Lo que se pregunta de un código: lo que muestra, lo que devuelve si se llama o cuántos pasos da."""
    contador = Contador() if p.get("mide") == "pasos" else None
    r = ejecutar(p["codigo"], p.get("entrada", ""), p.get("archivos"), lenguaje=lenguaje, llama=p.get("llama", ""), contador=contador)
    da = str(contador.pasos) if contador else repr(r["valor"]) if p.get("llama") else r["salida"]
    return da if not r["error"] else f"error: {r['error']}"


def revisar_pregunta(donde, p, lenguaje):
    cuenta["preguntas"] += 1
    lenguaje = p.get("lenguaje", lenguaje)
    exigir(p.get("explica"), donde, "falta la explicación")
    for tipo, _, texto in BLOQUE.findall(p.get("dibujo", "")):
        exigir(tipo in DIBUJOS, donde, f"dibujo desconocido «{tipo}»")
        if tipo == "diagrama":
            exigir_pseudo(donde, texto)
            exigir(not p.get("oculto") or texto.strip() == p["codigo"].strip(), donde, "el diagrama no es el del código que se ejecuta")
    if lenguaje == "pseudo" and p.get("codigo") and p["tipo"] == "opcion" and not p.get("comprobar"):
        exigir_pseudo(donde, p["codigo"])
    if p["tipo"] == "opcion":
        exigir(0 <= p["correcta"] < len(p["opciones"]), donde, "la respuesta correcta no existe")
        exigir(len(set(p["opciones"])) == len(p["opciones"]) >= 2, donde, "opciones repetidas o insuficientes")
        if p.get("comprobar"):
            da = lo_que_da(p, lenguaje)
            exigir(misma_salida(da, p["opciones"][p["correcta"]]), donde, f"la correcta no coincide con {da!r}")
    elif p["tipo"] == "escribe":
        exigir("\n" not in p["respuesta"], donde, "la respuesta tiene varias líneas y la casilla solo admite una")
        da = lo_que_da(p, lenguaje)
        exigir(misma_salida(da, p["respuesta"]), donde, f"la respuesta no coincide con {da!r}")
    elif p["tipo"] == "rastro":
        exigir("?" in p["rastro"], donde, "no hay ninguna casilla por completar")
        revisar_rastro(donde, p["codigo"].strip("\n"), p.get("entrada", ""), lenguaje, p["rastro"])
    elif p["tipo"] == "ordena":
        r = ejecutar("\n".join(p["lineas"]), p.get("entrada", ""), p.get("archivos"), lenguaje=lenguaje)
        exigir(not r["error"] and misma_salida(r["salida"], p["salida"]), donde, f"el orden correcto no da la salida: {r['salida']!r} {r['error']}")
        exigir(len(set(p["lineas"])) == len(p["lineas"]), donde, "líneas repetidas")
        for orden in permutations(p["lineas"]):
            if orden != tuple(p["lineas"]) and da_la_salida(orden, p, lenguaje):
                exigir(False, donde, "otro orden también da la salida:\n" + "\n".join(orden))
                break
    else:
        exigir(False, donde, f"tipo de pregunta desconocido: {p['tipo']}")


def revisar_reto(donde, reto, lenguaje):
    cuenta["pruebas"] += len(reto["pruebas"])
    lenguaje = reto.get("lenguaje", lenguaje)
    exigir(reto["pruebas"] and reto["pistas"], donde, "faltan pruebas o pistas")
    comunes = (reto["pruebas"], reto.get("revisiones", []), reto.get("archivos"), lenguaje)
    con_solucion = calificar(reto["solucion"], *comunes)
    exigir(con_solucion["ok"], donde, f"la solución no pasa: {con_solucion}")
    exigir(not calificar(reto["inicial"], *comunes)["ok"], donde, "el código inicial ya pasa las pruebas")
    for p in con_solucion["pruebas"]:
        if p.get("limite") and p["ok"]:
            exigir(p["pasos"] <= p["limite"] * 0.75, donde, f"el límite de {p['limite']} está muy cerca de los {p['pasos']} pasos de la solución")
    if any("limite" in p for p in reto["pruebas"]):
        exigir("lenta" in reto, donde, "con un límite de pasos hace falta una solución `lenta` que no lo cumpla")
    if "lenta" in reto:
        r = calificar(reto["lenta"], *comunes)
        exigir(any(p.get("lento") for p in r["pruebas"]), donde, "la solución lenta cabe en el límite")
        exigir(all(p["ok"] or p.get("lento") for p in r["pruebas"]), donde, f"la solución lenta falla por otra cosa: {[p for p in r['pruebas'] if not p['ok']]}")
    if "llama" in reto["pruebas"][0]:
        revisar_usos(donde, reto)
    if "vista" in reto:
        revisar_vista(donde, f"{reto['solucion']}\n{reto['pruebas'][0].get('llama', '')}", reto["pruebas"][0].get("entrada", ""), lenguaje, reto["vista"])
    # El resultado que muestra el enunciado debe ser el de la primera prueba.
    primera = reto["pruebas"][0]
    for bloque, marca, texto in BLOQUE.findall(reto["enunciado"]):
        exigir(bloque in CONOCIDOS, donde, f"bloque desconocido «{bloque}»")
        if bloque == "salida" and "salida" in primera:
            exigir(misma_salida(texto, primera["salida"]), donde, "el enunciado muestra otra salida")
        if bloque == "queda":
            exigir(mismo_archivo(marca, texto, primera.get("quedan", {}).get(marca, "")), donde, f"el enunciado muestra otro {marca}")


def revisar_usos(donde, reto):
    """Donde el enunciado dice «`esto` devuelve `aquello`», la solución lo cumple."""
    variables = ejecutar(reto["solucion"])["variables"]
    for uso, valor in re.findall(r"`([^`]+\))` devuelve `([^`]+)`", reto["enunciado"]):
        try:
            da = _usar(uso, variables)
            exigir(mismo_valor(da, _usar(valor, {})), donde, f"el enunciado dice que {uso} devuelve {valor}, y da {da!r}")
        except Exception as e:
            exigir(False, donde, f"no se pudo probar {uso}: {e!r}")


def revisar_capitulo(capitulo):
    fallos.clear()
    cuenta.clear()
    for leccion in capitulo["lecciones"]:
        cuenta["lecciones"] += 1
        donde = f"{capitulo['id']}/{leccion['id']}"
        lenguaje = leccion.get("lenguaje", "python")
        revisar_teoria(donde, leccion["teoria"])
        for i, pregunta in enumerate(leccion["preguntas"], 1):
            revisar_pregunta(f"{donde} pregunta {i}", pregunta, lenguaje)
        cuenta["retos"] += 1
        revisar_reto(f"{donde} reto", leccion["reto"], lenguaje)
        if "extra" in leccion:
            cuenta["extras"] += 1
            revisar_reto(f"{donde} extra", leccion["extra"], lenguaje)
    return list(fallos), Counter(cuenta)


# ------------------------------------ HTML, JavaScript, TypeScript, React y SQL

PAGINA = """<!doctype html><meta charset="utf-8"><body><script>
const fallar = (m) => fetch('/informe', { method: 'POST', body: JSON.stringify({ fallos: [`revisores: ${m}`], cuenta: {}, guiones: [] }) });
addEventListener('error', (e) => fallar(e.message));
addEventListener('unhandledrejection', (e) => fallar(e.reason?.stack ?? e.reason));
</script><script type="module" src="/revisores/inicio.js" onerror="fallar('no se pudieron cargar')"></script>"""


def recorridos():
    """Los programas de Algoritmia que se pueden seguir paso a paso, con lo que pasa en cada uno."""
    lista = []

    def anotar(donde, codigo, entrada, lenguaje, vista):
        lista.append({"donde": donde, "codigo": codigo, "lenguaje": lenguaje, "vista": vista, "informe": seguir_pasos(codigo, entrada, lenguaje=lenguaje)})

    curso = next(c for c in cargar_cursos() if c["id"] == "algoritmia")
    for capitulo in (c for parte in curso["partes"] for c in parte["capitulos"]):
        for leccion in capitulo["lecciones"]:
            donde = f"{capitulo['id']}/{leccion['id']}"
            bloques = BLOQUE.findall(leccion["teoria"])
            for i, (tipo, marca, codigo) in enumerate(bloques):
                if marca == "pasos":
                    siguen = dict((b[0], b[2]) for b in reversed(_los_suyos(bloques[i + 1:])))
                    anotar(f"{donde} teoría", codigo.rstrip("\n"), siguen.get("entrada", ""), tipo, siguen.get("vista", ""))
            for cual in ("reto", "extra"):
                if reto := leccion.get(cual):
                    prueba = reto["pruebas"][0]
                    codigo = f"{reto['solucion'].strip()}\n\n{prueba.get('llama', '').strip()}".rstrip()
                    anotar(f"{donde} {cual}", codigo, prueba.get("entrada", ""), reto.get("lenguaje", leccion.get("lenguaje", "python")), reto.get("vista", ""))
    return json.dumps(lista, ensure_ascii=False)


def _los_suyos(bloques):
    """De los bloques que siguen a un ejemplo, los que hablan de él."""
    fin = next((i for i, b in enumerate(bloques) if b[0] not in ("entrada", "salida", "queda", "rastro", "vista")), len(bloques))
    return bloques[:fin]


def buscar_navegador():
    for nombre in ("chrome", "msedge", "google-chrome", "chromium", "chromium-browser", "microsoft-edge"):
        if ruta := shutil.which(nombre):
            return ruta
    for carpeta in ("ProgramFiles", "ProgramFiles(x86)", "LocalAppData"):
        for programa in ("Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"):
            ruta = Path(os.environ.get(carpeta, ""), programa)
            if ruta.is_file():
                return str(ruta)
    mac = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    return str(mac) if mac.is_file() else None


# Cada parte va en su propio navegador, y varias a la vez: así se termina mucho antes.
PARTES = ["git", "react-0-4", "react-1-4", "react-2-4", "react-3-4", "algoritmia", "paginas", "hilos", "html-0-3", "html-1-3", "html-2-3"]
# Sin ventana, el navegador cree que nadie mira la página y la haría trabajar más despacio.
SIN_PAUSAS = ["--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-background-timer-throttling"]


def revisar_en_navegador(parte, contenido, espera=90):
    """Abre los revisores en un navegador sin ventana y espera el informe de su parte: fallos, cuenta y guiones de Git."""
    navegador = buscar_navegador()
    if not navegador:
        return [f"La parte «{parte}» quedó sin revisar. Hace falta Chrome o Edge."], Counter(), []
    informe = {}
    llego = threading.Event()

    class ConInforme(Manejador):
        def do_GET(self):
            if self.path.startswith("/verificar.html"):
                self.responder(200, "text/html", PAGINA)
            elif self.path == "/cursos.json":
                self.responder(200, "application/json", contenido)
            elif self.path == "/pasos.json":
                with ProcessPoolExecutor(1) as aparte:  # los programas cambian de carpeta: van en otro proceso
                    self.responder(200, "application/json", aparte.submit(recorridos).result())
            elif self.path.startswith("/revisores/"):
                archivo = RAIZ / "revisores" / Path(self.path).name
                self.responder(200, "text/javascript", archivo.read_text(encoding="utf-8"))
            else:
                super().do_GET()

        def do_POST(self):
            informe.update(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            self.responder(200, "text/plain", "")
            llego.set()

    servidor = Servidor(("127.0.0.1", 0), ConInforme)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as perfil:
        proceso = subprocess.Popen(
            [navegador, "--headless=new", "--disable-gpu", "--no-first-run", *SIN_PAUSAS, f"--user-data-dir={perfil}",
             f"http://127.0.0.1:{servidor.server_port}/verificar.html?parte={parte}"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        try:
            if not llego.wait(espera):
                return [f"La parte «{parte}» quedó sin revisar: el navegador no respondió en {espera} segundos."], Counter(), []
        finally:
            proceso.terminate()
            proceso.wait()
            servidor.shutdown()
    return informe["fallos"], Counter(informe["cuenta"]), informe["guiones"]


def revisar_parte(parte, contenido):
    fallos, cuenta, guiones = revisar_en_navegador(parte, contenido)
    return fallos + (comparar_todos(guiones) or []), cuenta


def main():
    todo = cargar_cursos()
    contenido = json.dumps({"cursos": todo}, ensure_ascii=False)
    cursos = {c["id"]: [cap for parte in c["partes"] for cap in parte["capitulos"]] for c in todo}
    problemas = []
    total = Counter()
    # Un proceso por capítulo: cada programa cambia de carpeta y no deben estorbarse.
    a_la_vez = max(1, min(3, (os.cpu_count() or 1) // 4))  # con más, el equipo se satura y tarda lo mismo
    with ProcessPoolExecutor(max_workers=4) as procesos, ThreadPoolExecutor(max_workers=a_la_vez) as navegadores:
        de_python = procesos.map(revisar_capitulo, cursos["python"] + cursos["algoritmia"])
        for suyos, cantidades in [*navegadores.map(lambda parte: revisar_parte(parte, contenido), PARTES), *de_python]:
            problemas += suyos
            total += cantidades

    ids = Counter(leccion["id"] for caps in cursos.values() for c in caps for leccion in c["lecciones"])
    problemas += [f"{i}: id repetido" for i, veces in ids.items() if veces > 1]

    print("Revisado: " + ", ".join(f"{total[que]} {que}" for que in ("lecciones", "ejemplos", "preguntas", "retos", "extras", "pruebas")))
    if problemas:
        print(f"\n{len(problemas)} problemas:\n")
        print("\n\n".join(problemas))
        sys.exit(1)
    print("Todo está bien." if buscar_git() else "Todo está bien, pero las terminales no se compararon con el Git de verdad: no está instalado.")


if __name__ == "__main__":
    main()
