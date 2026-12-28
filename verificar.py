"""Comprueba que todas las lecciones estén bien: python verificar.py

Ejecuta cada ejemplo, cada pregunta y cada solución, y confirma que:
- los ejemplos muestran la salida que promete la teoría;
- las respuestas correctas de los cuestionarios lo son de verdad;
- las líneas para ordenar tienen un solo orden posible;
- cada solución pasa todas sus pruebas;
- el código inicial de cada reto todavía NO las pasa.
"""

import re
import sys
from itertools import permutations
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "web" / "motor"))
sys.stdout.reconfigure(encoding="utf-8")

from calificador import ARCHIVO, calificar, ejecutar, misma_salida  # noqa: E402
from contenido import cargar_curso  # noqa: E402

BLOQUE = re.compile(r"^```(\w+)(?: (\w+))?\n(.*?)^```$", re.M | re.S)

fallos = []
cuenta = {"lecciones": 0, "ejemplos": 0, "preguntas": 0, "retos": 0, "extras": 0, "pruebas": 0}


def exigir(condicion, donde, mensaje):
    if not condicion:
        fallos.append(f"{donde}: {mensaje}")


def revisar_teoria(donde, teoria):
    bloques = BLOQUE.findall(teoria)
    for i, (lenguaje, marca, codigo) in enumerate(bloques):
        exigir(lenguaje in ("python", "entrada", "salida", "error"), donde, f"bloque desconocido «{lenguaje}»")
        if lenguaje != "python":
            continue
        cuenta["ejemplos"] += 1
        siguientes = bloques[i + 1 : i + 4]
        entrada = siguientes.pop(0)[2] if siguientes and siguientes[0][0] == "entrada" else ""
        r = ejecutar(codigo, entrada, mostrar_entrada=True)
        esperada = siguientes[0][2] if siguientes and siguientes[0][0] == "salida" else None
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
        r = ejecutar("\n".join(orden), p.get("entrada", ""))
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
            r = ejecutar(p["codigo"], p.get("entrada", ""))
            exigir(not r["error"] and misma_salida(r["salida"], p["opciones"][p["correcta"]]), donde, f"la correcta no coincide con {r['salida']!r}")
    elif p["tipo"] == "escribe":
        r = ejecutar(p["codigo"], p.get("entrada", ""))
        exigir(not r["error"] and misma_salida(r["salida"], p["respuesta"]), donde, f"la respuesta no coincide con {r['salida']!r}")
    elif p["tipo"] == "ordena":
        r = ejecutar("\n".join(p["lineas"]), p.get("entrada", ""))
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
    revisiones = reto.get("revisiones", [])
    con_solucion = calificar(reto["solucion"], reto["pruebas"], revisiones)
    exigir(con_solucion["ok"], donde, f"la solución no pasa: {con_solucion}")
    exigir(not calificar(reto["inicial"], reto["pruebas"], revisiones)["ok"], donde, "el código inicial ya pasa las pruebas")
    # El resultado que muestra el enunciado debe ser el de la primera prueba.
    for lenguaje, _, texto in BLOQUE.findall(reto["enunciado"]):
        if lenguaje == "salida":
            exigir(misma_salida(texto, reto["pruebas"][0]["salida"]), donde, "el enunciado muestra otra salida")


def main():
    curso = cargar_curso()
    vistos = set()
    for capitulo in curso["capitulos"]:
        for leccion in capitulo["lecciones"]:
            cuenta["lecciones"] += 1
            donde = f"{capitulo['id']}/{leccion['id']}"
            exigir(leccion["id"] not in vistos, donde, "id repetido")
            vistos.add(leccion["id"])
            revisar_teoria(donde, leccion["teoria"])
            for i, pregunta in enumerate(leccion["preguntas"], 1):
                revisar_pregunta(f"{donde} pregunta {i}", pregunta)
            cuenta["retos"] += 1
            revisar_reto(f"{donde} reto", leccion["reto"])
            if "extra" in leccion:
                cuenta["extras"] += 1
                revisar_reto(f"{donde} extra", leccion["extra"])

    print("Revisado: " + ", ".join(f"{n} {que}" for que, n in cuenta.items()))
    if fallos:
        print(f"\n{len(fallos)} problemas:\n")
        print("\n\n".join(fallos))
        sys.exit(1)
    print("Todo está bien.")


if __name__ == "__main__":
    main()
