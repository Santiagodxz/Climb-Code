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

Para agregar un capítulo, crea otro archivo con la misma forma y escribe su nombre en `contenido/curso.toml`.

Después de cualquier cambio, comprueba que todo siga bien:

```powershell
python verificar.py
```

Ejecuta cada ejemplo, pregunta y solución, y avisa si algo no coincide.

### Partes de una lección

- `teoria`: texto con párrafos, `### títulos`, listas y bloques de código. Un bloque `python` seguido de uno `salida` muestra un ejemplo con su resultado. Si el ejemplo debe fallar, usa `python error`.
- `preguntas`: hay tres tipos.
  - `opcion`: elegir. `correcta` es la posición de la respuesta, contando desde 0. La página las mezcla.
  - `escribe`: escribir lo que muestra un programa.
  - `ordena`: poner líneas en orden.
- `reto`: el ejercicio. Lleva `enunciado`, `inicial`, `solucion`, `pistas` y `pruebas`.
- `extra`: un segundo ejercicio, opcional, con la misma forma que `reto`.

Un reto puede tener `revisiones`: condiciones sobre el código, escritas en Python. Por ejemplo, `usa('+')`, `llamadas('print') == 2` o `var('total') == 14`.

No cambies el `id` de una lección que ya hayas hecho: tu progreso está guardado con ese nombre.

## Archivos

- `iniciar.py`: abre la plataforma.
- `contenido.py`: lee las lecciones.
- `verificar.py`: comprueba las lecciones.
- `web/motor/`: ejecuta y califica el código.
- `web/js/` y `web/css/`: la página.

## Autor

[Santiagodxz](https://github.com/Santiagodxz)
