"""Repite en el Git de este equipo lo que hizo la terminal de práctica y compara lo que sale.

Cada guion se ejecuta en una carpeta temporal, con su propia configuración: no toca
ni la configuración ni los repositorios de nadie.
"""

import os
import re
import shutil
import subprocess
import tempfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PERSONAS = {
    "alex": ("Alex Rendón", "alex@example.com"),
    "rosa": ("Rosa Pinto", "rosa@example.com"),
    "teo": ("Teo Marín", "teo@example.com"),
    "nubia": ("Nubia Cano", "nubia@example.com"),
}

AL_EMPEZAR = """
ls() { command ls -F -C -T 0 -w 80 "$@"; }
responde() { :; }
soy() {
  eval "donde_$yo=\\"\\$PWD\\""
  yo=$1 HOME="$RAIZ/home/$1" GIT_CONFIG_GLOBAL="$RAIZ/config-$1"
  export HOME GIT_CONFIG_GLOBAL
  eval "cd \\"\\${donde_$1:-$HOME}\\""
}
yo=alex
cd "$HOME"
"""

# Lo que Git escribe en un editor cuando no hay nadie que lo cierre, y la dirección verdadera en las uniones de `pull`.
AL_GUARDAR = """#!/bin/sh
sed -i "s#file:///$RAIZ_WIN/github/#https://github.com/#g" "$1"
"""


def buscar_git():
    """Las rutas de git y de bash, o None si no están."""
    git = shutil.which("git")
    if os.name != "nt":
        return (git, shutil.which("bash")) if git and shutil.which("bash") else None
    for candidato in filter(None, [git, r"C:\Program Files\Git\cmd\git.exe"]):
        for bash in (Path(candidato).parent.parent / "bin" / "bash.exe", Path(candidato).parent.parent.parent / "bin" / "bash.exe"):
            if Path(candidato).is_file() and bash.is_file():
                return candidato, str(bash)
    return None


def en_crudo(objeto):
    """Un objeto como lo guarda Git, listo para escribir en el disco."""
    firma = lambda f: f"{f['nombre']} <{f['correo']}> {f['fecha']} -0500"
    if objeto["tipo"] == "blob":
        cuerpo = objeto["texto"].encode()
    elif objeto["tipo"] == "tree":
        cuerpo = b"".join(f"{p['modo']} {p['nombre']}\0".encode() + bytes.fromhex(p["hash"]) for p in objeto["partes"])
    elif objeto["tipo"] == "commit":
        padres = "".join(f"parent {p}\n" for p in objeto["padres"])
        cuerpo = f"tree {objeto['arbol']}\n{padres}author {firma(objeto['autor'])}\ncommitter {firma(objeto['quien'])}\n\n{objeto['mensaje']}".encode()
    else:
        cuerpo = f"object {objeto['commit']}\ntype commit\ntag {objeto['nombre']}\ntagger {firma(objeto['quien'])}\n\n{objeto['mensaje']}".encode()
    return zlib.compress(f"{objeto['tipo']} {len(cuerpo)}\0".encode() + cuerpo)


def preparar_github(raiz, acciones):
    """Los repositorios de GitHub son carpetas vacías a donde llegan los `push`."""
    nombres = {n for a in acciones if a.get("github") for n in a["github"]["sitios"]}
    for nombre in nombres:
        sitio = raiz / "github" / f"{nombre}.git"
        for carpeta in ("objects", "refs/heads", "refs/tags"):
            (sitio / carpeta).mkdir(parents=True, exist_ok=True)
        (sitio / "HEAD").write_text("ref: refs/heads/main\n")
        (sitio / "config").write_text("[core]\n\trepositoryformatversion = 0\n\tbare = true\n")
        for a in acciones:
            for objeto in (a.get("github") or {}).get("objetos", []):
                archivo = sitio / "objects" / objeto["hash"][:2] / objeto["hash"][2:]
                archivo.parent.mkdir(exist_ok=True)
                archivo.write_bytes(en_crudo(objeto))


def acomodar_github(sitios):
    """Las órdenes de bash que dejan las ramas de GitHub como quedaron después de una acción."""
    lineas = []
    for nombre, sitio in sitios.items():
        lineas.append(f'g="$RAIZ/github/{nombre}.git"; rm -rf "$g/refs/heads" "$g/refs/tags" "$g/packed-refs"; mkdir -p "$g/refs/heads" "$g/refs/tags"')
        for ref, codigo in sitio["refs"].items():
            lineas.append(f'mkdir -p "$(dirname "$g/{ref}")"; echo {codigo} > "$g/{ref}"')
    return "\n".join(lineas)


def ejecutar(git, bash, guion, raiz):
    """Hace todas las acciones de un guion en una sola terminal. Responde [(salida, codigo)]."""
    acciones = guion["acciones"]
    for carpeta in ("acciones", "salidas", "ganchos", *(f"home/{p}" for p in PERSONAS)):
        (raiz / carpeta).mkdir(parents=True)
    raiz_win = raiz.as_posix()
    comun = (
        "[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n[core]\n\tautocrlf = false\n\tpager = cat\n[log]\n\tdecorate = short\n[color]\n\tui = false\n"
        f'[protocol "file"]\n\tallow = always\n[advice]\n\tstatusUoption = false\n[url "file:///{raiz_win}/github/"]\n\tinsteadOf = https://github.com/\n'
    )
    if any(a.get("github") for a in acciones):
        comun += f'[core]\n\thooksPath = "{raiz_win}/ganchos"\n'
        (raiz / "ganchos" / "prepare-commit-msg").write_text(AL_GUARDAR, encoding="utf-8", newline="\n")
        os.chmod(raiz / "ganchos" / "prepare-commit-msg", 0o755)
    (raiz / "sistema").write_text(comun, encoding="utf-8", newline="\n")
    for persona, (nombre, correo) in PERSONAS.items():
        (raiz / f"config-{persona}").write_text(f"[user]\n\tname = {nombre}\n\temail = {correo}\n[init]\n\tdefaultBranch = main\n", encoding="utf-8", newline="\n")
    preparar_github(raiz, acciones)

    lineas = [AL_EMPEZAR]
    for i, a in enumerate(acciones):
        if a["aparte"]:
            continue
        accion = a["accion"]
        if a.get("github"):
            hacer = acomodar_github(a["github"]["sitios"])
        elif isinstance(accion, dict):
            (raiz / "acciones" / f"{i}.txt").write_text(accion["texto"], encoding="utf-8", newline="\n")
            hacer = f'mkdir -p "$(dirname "{accion["archivo"]}")"; cat "$RAIZ/acciones/{i}.txt" > "{accion["archivo"]}"'
        elif a.get("escena"):
            hacer = f"soy {a['quien']}"
        else:
            # Sin un teclado, `git shortlog` espera la historia por la entrada si no se le dice cuál.
            hacer = re.sub(r"^git shortlog((?: -\w+)*)$", r"git shortlog\1 HEAD", accion)
        (raiz / "acciones" / f"{i}.sh").write_text(hacer + "\n", encoding="utf-8", newline="\n")
        lineas.append(f'export GIT_AUTHOR_DATE="{a["ahora"]} -0500" GIT_COMMITTER_DATE="{a["ahora"]} -0500" GIT_TEST_DATE_NOW={a["ahora"]}')
        lineas.append(f'. "$RAIZ/acciones/{i}.sh" > "$RAIZ/salidas/{i}" 2>&1 < /dev/null; echo $? > "$RAIZ/salidas/{i}.codigo"')
    for i, ruta in enumerate(guion["final"]["repos"]):
        lineas.append(f'cd "$RAIZ{ruta}" && {{ git symbolic-ref -q --short HEAD || git rev-parse HEAD; git for-each-ref --format="%(refname) %(objectname)"; echo; git ls-files -s; }} > "$RAIZ/salidas/final-{i}" 2>&1')
    (raiz / "todo.sh").write_text("\n".join(lineas) + "\n", encoding="utf-8", newline="\n")

    entorno = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    unix = f"/{raiz_win[0].lower()}{raiz_win[2:]}" if os.name == "nt" else raiz_win
    entorno |= {
        "PATH": f"{Path(git).parent}{os.pathsep}{entorno['PATH']}", "RAIZ": unix, "RAIZ_WIN": raiz_win, "HOME": f"{unix}/home/alex", "LC_ALL": "C.UTF-8", "TZ": "America/Bogota",
        "GIT_CONFIG_GLOBAL": f"{raiz_win}/config-alex", "GIT_CONFIG_SYSTEM": f"{raiz_win}/sistema", "GIT_CEILING_DIRECTORIES": raiz_win,
        "GIT_MERGE_AUTOEDIT": "no", "GIT_EDITOR": "true", "GIT_TERMINAL_PROMPT": "0", "MSYS2_ARG_CONV_EXCL": "", "BASH_ENV": "",
    }
    subprocess.run([bash, "--noprofile", "--norc", f"{raiz_win}/todo.sh"], env=entorno, cwd=raiz, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL, timeout=300, check=False)


def limpiar(texto, raiz):
    """Las rutas y direcciones de la carpeta temporal, como las vería la persona."""
    win = raiz.as_posix()
    unix = f"/{win[0].lower()}{win[2:]}"
    texto = re.sub(rf"file:///{re.escape(win)}/github/", "https://github.com/", texto)
    texto = re.sub(rf"{re.escape(unix)}/acciones/\d+\.sh: line \d+", "bash", texto)
    for forma in (win, win.replace("/", "\\"), unix):
        texto = texto.replace(forma, "")
    texto = re.sub(r"got '[^']*'", "got 'alex@equipo.(none)'", texto)
    texto = re.sub(r"(Not Committed Yet) \S+ \S+ \S+", r"\1", texto.replace("\r\n", "\n"))
    # El avance («Rebasing (1/3)») se escribe siempre en el mismo renglón: en una pantalla solo queda lo último.
    texto = re.sub(r"Rebasing \(\d+/\d+\)[\r\n]?", "", texto).replace("\r", "").replace("\x1b[K", "")
    return "\n".join(l.rstrip() for l in texto.split("\n")).rstrip("\n")


def comparar(git, bash, guion, seguir=False):
    """Las diferencias entre un guion y lo que hace el Git de verdad. Se detiene en la primera, salvo con `seguir`."""
    fallos = []
    donde = guion["donde"]
    with tempfile.TemporaryDirectory(prefix="climbcode-", ignore_cleanup_errors=True) as carpeta:
        raiz = Path(os.path.realpath(carpeta)) / "r"
        raiz.mkdir()
        ejecutar(git, bash, guion, raiz)
        for i, a in enumerate(guion["acciones"]):
            if a["aparte"] or a.get("escena") or isinstance(a["accion"], dict):
                continue
            archivo = raiz / "salidas" / str(i)
            if not (raiz / "salidas" / f"{i}.codigo").is_file():
                fallos.append(f"{donde}: la terminal se cerró en «{a['accion']}»")
                break
            real = limpiar(archivo.read_text(encoding="utf-8", errors="replace"), raiz)
            nuestra = limpiar(a["salida"], raiz)
            if a["codigo"] == 129:  # Git repite aquí toda la ayuda de la orden: basta con lo primero
                real, nuestra = real.split("\n")[0], nuestra.split("\n")[0]
            # Sin una pantalla, los avisos y la respuesta salen en otro orden.
            if real != nuestra and sorted(real.split("\n")) != sorted(nuestra.split("\n")):
                fallos.append(f"{donde}: «{a['accion']}» no da lo mismo en Git.\n--- aquí\n{nuestra}\n--- en Git\n{real}")
                if not seguir:
                    break
            codigo = int((raiz / "salidas" / f"{i}.codigo").read_text())
            if codigo != a["codigo"]:
                fallos.append(f"{donde}: «{a['accion']}» termina con {a['codigo']} y en Git con {codigo}")
                if not seguir:
                    break
        else:
            fallos += [f"{donde}: {x}" for x in como_quedo(raiz, guion["final"])]
    return fallos


def como_quedo(raiz, final):
    fallos = []
    for i, (ruta, repo) in enumerate(final["repos"].items()):
        archivo = raiz / "salidas" / f"final-{i}"
        texto = archivo.read_text(encoding="utf-8") if archivo.is_file() else ""
        refs, _, indice = texto.partition("\n\n")
        cabeza, *refs = refs.split("\n")
        if cabeza != repo["cabeza"]:
            fallos.append(f"{ruta} queda en {repo['cabeza']} y en Git en {cabeza}")
        en_git = dict(r.split(" ") for r in refs if r)
        if en_git != repo["refs"]:
            fallos.append(f"las ramas de {ruta} no quedan igual:\n--- aquí\n{repo['refs']}\n--- en Git\n{en_git}")
        filas = [f.split("\t") for f in indice.strip("\n").split("\n") if f]
        preparado = {nombre: datos.split(" ")[1] for datos, nombre in filas if datos.endswith(" 0")}
        if preparado != repo["indice"]:
            fallos.append(f"lo preparado en {ruta} no queda igual:\n--- aquí\n{repo['indice']}\n--- en Git\n{preparado}")
        base = Path(f"{raiz.as_posix()}{ruta}")
        otros = [Path(f"{raiz.as_posix()}{r}") for r in final["repos"] if r.startswith(f"{ruta}/")]
        archivos = {
            a.relative_to(base).as_posix(): a.read_bytes().decode("utf-8", "replace") for a in base.rglob("*")
            if a.is_file() and ".git" not in a.relative_to(base).parts and not any(o in a.parents for o in otros)
        }
        if archivos != repo["archivos"]:
            distintos = sorted(n for n in {*archivos, *repo["archivos"]} if archivos.get(n) != repo["archivos"].get(n))
            fallos.append(f"los archivos de {ruta} no quedan igual: {distintos}\n--- aquí\n{[repo['archivos'].get(n) for n in distintos]}\n--- en Git\n{[archivos.get(n) for n in distintos]}")
    for nombre, sitio in final["sitios"].items():
        base = raiz / "github" / f"{nombre}.git"
        refs = {a.relative_to(base).as_posix(): a.read_text().strip() for a in (base / "refs").rglob("*") if a.is_file()}
        if refs != sitio["refs"]:
            fallos.append(f"las ramas de {nombre} en GitHub no quedan igual:\n--- aquí\n{sitio['refs']}\n--- en Git\n{refs}")
    return fallos


# Casi todo el tiempo se va en abrir programas pequeños: la mitad de los procesadores trabajando a la vez es lo más rápido.
A_LA_VEZ = max(2, min(8, (os.cpu_count() or 1) // 2))


def comparar_todos(guiones, a_la_vez=A_LA_VEZ, seguir=False):
    """Compara todos los guiones. Responde los fallos, o None si no hay Git en el equipo."""
    esta = buscar_git()
    if not esta:
        return None
    with ThreadPoolExecutor(max_workers=a_la_vez) as terminales:
        return [f for suyos in terminales.map(lambda g: comparar(*esta, g, seguir), guiones) for f in suyos]
