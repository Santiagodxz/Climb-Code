# ClimbCode

Plataforma para aprender Python paso a paso. Funciona en tu equipo, sin cuentas ni instalaciones: solo necesita Python 3.11 o superior y conexión a internet.

## Abrirla

Haz doble clic en `iniciar.bat`. Se abre en http://127.0.0.1:8420 y funciona mientras la ventana negra siga abierta.

La conexión hace falta porque el navegador descarga de internet el motor de Python, el editor y la letra. Tu código no sale de tu equipo.

## Tu progreso

Se guarda en el navegador que uses. Si cambias de navegador o borras sus datos, se pierde. En **Progreso** puedes guardar una copia y recuperarla en otro lugar.

Si ya sabes parte de los temas, activa **Abrir todas las lecciones** en esa misma página.

## Cambiar o agregar lecciones

Cada capítulo es un archivo de `contenido/`. Edítalo, guarda y recarga la página.

El curso tiene tres partes: **Fundamentos**, **Datos y herramientas** y **Objetos y oficio**. Para agregar un capítulo, crea otro archivo con la misma forma y escribe su nombre en la parte que quieras de `contenido/curso.toml`.

Después de cualquier cambio, comprueba que todo siga bien:

```powershell
python verificar.py
```

Ejecuta cada ejemplo, pregunta y solución, y avisa si algo no coincide.

### Partes de una lección

- `teoria`: texto con párrafos, `### títulos`, listas y bloques de código. Un bloque `python` seguido de uno `salida` muestra un ejemplo con su resultado. Si el ejemplo debe fallar, usa `python error`. Si lee datos con `input()`, pon entre los dos un bloque `entrada` con un dato por línea.
- `preguntas`: hay tres tipos.
  - `opcion`: elegir. `correcta` es la posición de la respuesta, contando desde 0. La página las mezcla.
  - `escribe`: escribir lo que muestra un programa.
  - `ordena`: poner líneas en orden.
  - Si el programa de una pregunta lee datos, ponlos en `entrada` y cuéntalo en el enunciado.
- `reto`: el ejercicio. Lleva `enunciado`, `inicial`, `solucion`, `pistas` y `pruebas`.
- `extra`: un segundo ejercicio, opcional, con la misma forma que `reto`.

### Lecciones con archivos

Cada programa se ejecuta en una carpeta temporal propia, que se borra al terminar.

- En la teoría, un bloque `archivo notas.txt` crea ese archivo para los ejemplos que siguen. Un bloque `queda notas.txt`, después del ejemplo, muestra cómo quedó.
- En una pregunta, un reto o una prueba, `archivos = { "notas.txt" = "..." }` dice qué hay en la carpeta al empezar. Lo de una prueba reemplaza lo del reto.
- En una prueba, `quedan = { "notas.txt" = "..." }` dice cómo debe quedar un archivo. En los `.json` solo se comparan los datos, no los espacios.

### Revisar el código

Un reto puede tener `revisiones`: condiciones sobre el código, escritas en Python. Estas son las que más se usan:

- `usa('+')`, `usa('for')`, `usa('f')`: hay ese operador, esa palabra o un texto con `f`. También `try`, `raise`, `with`, `class`, `lambda`, `assert` y `yield`. Con `usa('[for]')` pides una lista escrita en una línea.
- `importa('math')`: el programa importa ese módulo.
- `llamadas('print') == 2`: cuántas veces se llama a una función. Para lo que va después de un punto, como `lista.append(...)`, es `metodo('append')`.
- `var('total') == 14`: cuánto vale una variable al terminar la primera prueba. También sirve con funciones: `var('doble')(4) == 8`.
- `cuantos('for') == 1`: cuántas veces aparece una de esas palabras. No sirve con signos como `+`.
- `lanza(ValueError, lambda: var('Caja')(-1))`: esa llamada falla con ese error.
- `decora('property')`: hay algo decorado con ese nombre.
- `recursiva()`: alguna función se llama a sí misma.

No cambies el `id` de una lección que ya hayas hecho: tu progreso está guardado con ese nombre.

## Archivos

- `iniciar.py`: abre la plataforma.
- `contenido.py`: lee las lecciones.
- `verificar.py`: comprueba las lecciones.
- `web/motor/`: ejecuta y califica el código.
- `web/js/` y `web/css/`: la página.

## Autor

[Santiagodxz](https://github.com/Santiagodxz)
