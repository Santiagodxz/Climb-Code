"""Abre ClimbCode en el navegador: python iniciar.py

Sirve la carpeta web/ solo para este equipo. Las lecciones se leen de
contenido/ en cada recarga, así que puedes editarlas sin reiniciar. La página pregunta
si algo cambió y se recarga sola.
"""

import json
import sqlite3
import sys
import tomllib
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from contenido import cargar_cursos

# El progreso se guarda por dirección: si cambias el puerto, empezará de cero.
PUERTO = 8420
DIRECCION = f"http://127.0.0.1:{PUERTO}/"
WEB = Path(__file__).parent / "web"
CONTENIDO = Path(__file__).parent / "contenido"


def version():
    """Cambia cuando se edita, se agrega o se borra una lección o un archivo de la página."""
    archivos = [a for carpeta in (CONTENIDO, WEB) for a in carpeta.rglob("*") if a.is_file() and "__pycache__" not in a.parts]
    return f"{len(archivos)}-{max(a.stat().st_mtime_ns for a in archivos)}"


class Servidor(ThreadingHTTPServer):
    # En Windows, reutilizar la dirección dejaría abrir dos copias a la vez.
    allow_reuse_address = False
    # Una página pide muchos archivos a la vez. Con la cola de siempre, que es de 5, algunos se rechazan.
    request_queue_size = 128


class Manejador(SimpleHTTPRequestHandler):
    # Windows a veces asocia .js con otro tipo y el navegador lo rechaza.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".py": "text/plain; charset=utf-8",
        ".svg": "image/svg+xml",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB), **kwargs)

    def do_GET(self):
        ruta = self.path.split("?")[0]
        if ruta == "/cursos.json":
            self.enviar_cursos()
        elif ruta == "/version.txt":
            self.responder(200, "text/plain", version())
        else:
            super().do_GET()

    def enviar_cursos(self):
        try:
            estado, tipo = 200, "application/json"
            cuerpo = json.dumps({"app": "climbcode", "cursos": cargar_cursos()}, ensure_ascii=False)
        except (OSError, tomllib.TOMLDecodeError, sqlite3.Error, KeyError) as error:
            estado, tipo = 500, "text/plain"
            cuerpo = f"{type(error).__name__}: {error}"
        self.responder(estado, tipo, cuerpo)

    def responder(self, estado, tipo, cuerpo):
        datos = cuerpo.encode("utf-8")
        self.send_response(estado)
        self.send_header("Content-Type", f"{tipo}; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


def ya_esta_abierta():
    try:
        with urllib.request.urlopen(DIRECCION + "cursos.json", timeout=3) as r:
            return json.load(r).get("app") == "climbcode"
    except (OSError, ValueError):
        return False


def main():
    abrir = "--sin-navegador" not in sys.argv
    try:
        servidor = Servidor(("127.0.0.1", PUERTO), Manejador)
    except OSError:
        if ya_esta_abierta():
            print(f"ClimbCode ya estaba funcionando en {DIRECCION}")
            if abrir:
                webbrowser.open(DIRECCION)
            return
        sys.exit(f"Otro programa está usando el puerto {PUERTO}. Ciérralo y vuelve a intentarlo.")

    print(f"ClimbCode está funcionando en {DIRECCION}")
    print("Deja esta ventana abierta mientras estudias. Para cerrar, pulsa Ctrl + C.")
    if abrir:
        webbrowser.open(DIRECCION)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nHasta la próxima.")


if __name__ == "__main__":
    main()
