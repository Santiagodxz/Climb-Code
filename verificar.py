"""Comprueba que todas las lecciones estén bien: python verificar.py

Ejecuta cada ejemplo, cada pregunta y cada solución, y confirma que:
- los ejemplos muestran la salida que promete la teoría y dejan los archivos que dice;
- las respuestas correctas de los cuestionarios lo son de verdad;
- las líneas para ordenar tienen un solo orden posible;
- cada solución pasa todas sus pruebas;
- el código inicial de cada reto todavía NO las pasa.

Las lecciones de HTML, JavaScript, TypeScript, SQL y Git las revisan los programas de la
carpeta revisores/ en Chrome o Edge, sin abrir ninguna ventana. Además, todo lo que las
lecciones de Git escriben en la terminal se repite en el Git de verdad, en carpetas
temporales, y debe dar lo mismo.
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

from calificador import ARCHIVO, calificar, ejecutar, misma_salida, mismo_archivo  # noqa: E402
from contenido import cargar_cursos  # noqa: E402
from git_real import buscar_git, comparar_todos  # noqa: E402
from iniciar import Manejador, Servidor  # noqa: E402

BLOQUE = re.compile(r"^```(\w+)(?: ([\w.-]+))?\n(.*?)^```$", re.M | re.S)
CONOCIDOS = ("python", "entrada", "salida", "error", "archivo", "queda")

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
        if lenguaje != "python":
            continue
        cuenta["ejemplos"] += 1
        siguientes = bloques[i + 1 : i + 5]
        entrada = siguientes.pop(0)[2] if siguientes and siguientes[0][0] == "entrada" else ""
        r = ejecutar(codigo, entrada, archivos, mostrar_entrada=True)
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


def da_la_salida(orden, p):
    """Un orden equivocado puede no terminar nunca: se corta a las 5000 líneas."""
    quedan = 5000
    codigo = "\n".join(orden)
    try:
        compile(codigo, ARCHIVO, "exec")
    except SyntaxError:  # la mayoría: así no hace falta prepararles una carpeta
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
        r = ejecutar(codigo, p.get("entrada", ""), p.get("archivos"))
    finally:
        sys.settrace(None)
    return not r["error"] and misma_salida(r["salida"], p["salida"])


def revisar_pregunta(donde, p):
    cuenta["preguntas"] += 1
    exigir(p.get("explica"), donde, "falta la explicación")
    if p["tipo"] == "opcion":
        exigir(0 <= p["correcta"] < len(p["opciones"]), donde, "la respuesta correcta no existe")
        exigir(len(set(p["opciones"])) == len(p["opciones"]) >= 2, donde, "opciones repetidas o insuficientes")
        if p.get("comprobar"):
            r = ejecutar(p["codigo"], p.get("entrada", ""), p.get("archivos"))
            exigir(not r["error"] and misma_salida(r["salida"], p["opciones"][p["correcta"]]), donde, f"la correcta no coincide con {r['salida']!r}")
    elif p["tipo"] == "escribe":
        exigir("\n" not in p["respuesta"], donde, "la respuesta tiene varias líneas y la casilla solo admite una")
        r = ejecutar(p["codigo"], p.get("entrada", ""), p.get("archivos"))
        exigir(not r["error"] and misma_salida(r["salida"], p["respuesta"]), donde, f"la respuesta no coincide con {r['salida']!r}")
    elif p["tipo"] == "ordena":
        r = ejecutar("\n".join(p["lineas"]), p.get("entrada", ""), p.get("archivos"))
        exigir(not r["error"] and misma_salida(r["salida"], p["salida"]), donde, f"el orden correcto no da la salida: {r['salida']!r} {r['error']}")
        exigir(len(set(p["lineas"])) == len(p["lineas"]), donde, "líneas repetidas")
        for orden in permutations(p["lineas"]):
            if orden != tuple(p["lineas"]) and da_la_salida(orden, p):
                exigir(False, donde, "otro orden también da la salida:\n" + "\n".join(orden))
                break
    else:
        exigir(False, donde, f"tipo de pregunta desconocido: {p['tipo']}")


def revisar_reto(donde, reto):
    cuenta["pruebas"] += len(reto["pruebas"])
    exigir(reto["pruebas"] and reto["pistas"], donde, "faltan pruebas o pistas")
    comunes = (reto["pruebas"], reto.get("revisiones", []), reto.get("archivos"))
    con_solucion = calificar(reto["solucion"], *comunes)
    exigir(con_solucion["ok"], donde, f"la solución no pasa: {con_solucion}")
    exigir(not calificar(reto["inicial"], *comunes)["ok"], donde, "el código inicial ya pasa las pruebas")
    # El resultado que muestra el enunciado debe ser el de la primera prueba.
    primera = reto["pruebas"][0]
    for lenguaje, marca, texto in BLOQUE.findall(reto["enunciado"]):
        if lenguaje == "salida":
            exigir(misma_salida(texto, primera["salida"]), donde, "el enunciado muestra otra salida")
        if lenguaje == "queda":
            exigir(mismo_archivo(marca, texto, primera.get("quedan", {}).get(marca, "")), donde, f"el enunciado muestra otro {marca}")


def revisar_capitulo(capitulo):
    fallos.clear()
    cuenta.clear()
    for leccion in capitulo["lecciones"]:
        cuenta["lecciones"] += 1
        donde = f"{capitulo['id']}/{leccion['id']}"
        revisar_teoria(donde, leccion["teoria"])
        for i, pregunta in enumerate(leccion["preguntas"], 1):
            revisar_pregunta(f"{donde} pregunta {i}", pregunta)
        cuenta["retos"] += 1
        revisar_reto(f"{donde} reto", leccion["reto"])
        if "extra" in leccion:
            cuenta["extras"] += 1
            revisar_reto(f"{donde} extra", leccion["extra"])
    return list(fallos), Counter(cuenta)


# ------------------------------------ HTML, JavaScript, TypeScript, React y SQL

PAGINA = """<!doctype html><meta charset="utf-8"><body><script>
const fallar = (m) => fetch('/informe', { method: 'POST', body: JSON.stringify({ fallos: [`revisores: ${m}`], cuenta: {}, guiones: [] }) });
addEventListener('error', (e) => fallar(e.message));
addEventListener('unhandledrejection', (e) => fallar(e.reason?.stack ?? e.reason));
</script><script type="module" src="/revisores/inicio.js" onerror="fallar('no se pudieron cargar')"></script>"""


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
PARTES = ["git", "react-0-4", "react-1-4", "react-2-4", "react-3-4", "paginas", "hilos", "html-0-3", "html-1-3", "html-2-3"]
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
        de_python = procesos.map(revisar_capitulo, cursos["python"])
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
