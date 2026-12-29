# ClimbCode

Plataforma para aprender Python y JavaScript paso a paso. Funciona en tu equipo, sin cuentas ni instalaciones: solo necesita Python 3.11 o superior y conexión a internet.

## Abrirla

Haz doble clic en `iniciar.bat`. Se abre en http://127.0.0.1:8420 y funciona mientras la ventana negra siga abierta.

La conexión hace falta porque el navegador descarga de internet el motor de Python, el lector de JavaScript, el editor y la letra. Tu código no sale de tu equipo.

## Los cursos

- **Python**: 132 lecciones en tres partes, **Fundamentos**, **Datos y herramientas** y **Objetos y oficio**.
- **JavaScript**: 81 lecciones en dos partes. **Fundamentos** va desde la primera línea hasta listas, objetos y funciones que se llaman más tarde. **Páginas web** sigue con HTML, CSS, clics, formularios y datos que llegan de afuera, y cada página se ve funcionando mientras la escribes.

Se cambia de uno a otro arriba, en **Ruta**. La altura, la racha y el repaso son los mismos para los dos.

## Tu progreso

Se guarda en el navegador que uses. Si cambias de navegador o borras sus datos, se pierde. En **Progreso** puedes guardar una copia y recuperarla en otro lugar.

Si ya sabes parte de los temas, activa **Abrir todas las lecciones** en esa misma página.

## Cambiar o agregar lecciones

Cada capítulo es un archivo de `contenido/python/` o de `contenido/javascript/`. Edítalo, guarda y recarga la página.

Para agregar un capítulo, crea otro archivo con la misma forma y escribe su nombre en la parte que quieras del `curso.toml` de esa carpeta.

Después de cualquier cambio, comprueba que todo siga bien:

```powershell
python verificar.py
```

Ejecuta cada ejemplo, pregunta y solución, y avisa si algo no coincide. Para las lecciones de JavaScript usa Chrome o Edge, sin abrir ninguna ventana.

### Partes de una lección

- `teoria`: texto con párrafos, `### títulos`, listas y bloques de código. Un bloque `python` o `javascript` seguido de uno `salida` muestra un ejemplo con su resultado. Si el ejemplo debe fallar, usa `python error` o `javascript error`. Si lee datos con `input()` o `prompt()`, pon entre los dos un bloque `entrada` con un dato por línea.
- `preguntas`: hay tres tipos.
  - `opcion`: elegir. `correcta` es la posición de la respuesta, contando desde 0. La página las mezcla.
  - `escribe`: escribir lo que muestra un programa.
  - `ordena`: poner líneas en orden.
  - Si el programa de una pregunta lee datos, ponlos en `entrada` y cuéntalo en el enunciado.
- `reto`: el ejercicio. Lleva `enunciado`, `inicial`, `solucion`, `pistas` y `pruebas`.
- `extra`: un segundo ejercicio, opcional, con la misma forma que `reto`.

### Lecciones con archivos

Solo en Python. Cada programa se ejecuta en una carpeta temporal propia, que se borra al terminar.

- En la teoría, un bloque `archivo notas.txt` crea ese archivo para los ejemplos que siguen. Un bloque `queda notas.txt`, después del ejemplo, muestra cómo quedó.
- En una pregunta, un reto o una prueba, `archivos = { "notas.txt" = "..." }` dice qué hay en la carpeta al empezar. Lo de una prueba reemplaza lo del reto.
- En una prueba, `quedan = { "notas.txt" = "..." }` dice cómo debe quedar un archivo. En los `.json` solo se comparan los datos, no los espacios.

### Lecciones con páginas web

Solo en JavaScript. Una página tiene hasta tres partes, `html`, `css` y `js`, y funciona en un marco aislado: no puede tocar ClimbCode ni tu progreso.

- En la teoría, uno o varios bloques seguidos `html`, `css` y `javascript`, y después un bloque `pagina`, muestran la página funcionando. Si faltan el HTML o el CSS, usa los del ejemplo anterior. Dentro de `pagina` van los pasos que la comprueban.
- Un bloque `archivo refugios.json` es lo que responde `fetch('refugios.json')` en los ejemplos que siguen. En preguntas, retos y pruebas se usa `archivos`, igual que en Python.
- En una pregunta, `html` y `css` acompañan a `codigo`. Para `escribe`, `pasos` dice qué se hace en la página y `en`, el selector de lo que se lee al final.
- En un reto, `[lecciones.reto.inicial]` y `[lecciones.reto.solucion]` tienen `html`, `css` y `js`. Solo se pueden editar las partes que están en la solución. Cada prueba lleva `texto` y `pasos`.
- Las imágenes de `web/imagenes/` se usan así: `<img src="imagenes/nevado.svg" alt="...">`.

Los pasos van uno por línea y se detienen en el primero que falle:

| Hacer | Comprobar |
| --- | --- |
| `pulsa #enviar` | `#total dice "14"` |
| `escribe "Paz" en #nombre` | `li dicen "Rosa", "Teo"` |
| `elige "bosque" en #lugar` | `#ficha contiene "Laguna"`, `#ficha no contiene "Laguna"` |
| `tecla Enter en #nombre`, `tecla ArrowUp` | `hay 3 li`, `no hay .error` |
| `envía #formulario` | `se ve #aviso`, `no se ve #aviso` |
| `pasan 2 segundos`, `pasan 400 milisegundos` | `#total tiene la clase alto`, `#total no tiene la clase alto` |
| `recarga` | `#caja tiene el estilo color "red"` |
| `sin conexión` | `img tiene alt "Un nevado"`, `img no tiene alt` |
| | `#enviar está desactivado`, también `activo`, `marcado`, `sin marcar` y `enfocado` |
| | `la consola dice "Listo"` |

En las pruebas nadie espera de verdad: el tiempo solo avanza con `pasan`. Lo que responde `fetch` llega 400 milisegundos después.

### Revisar el código

Un reto puede tener `revisiones`: condiciones sobre el código, escritas en el lenguaje del curso.

En **Python**, estas son las que más se usan:

- `usa('+')`, `usa('for')`, `usa('f')`: hay ese operador, esa palabra o un texto con `f`. También `try`, `raise`, `with`, `class`, `lambda`, `assert` y `yield`. Con `usa('[for]')` pides una lista escrita en una línea.
- `importa('math')`: el programa importa ese módulo.
- `llamadas('print') == 2`: cuántas veces se llama a una función. Para lo que va después de un punto, como `lista.append(...)`, es `metodo('append')`.
- `var('total') == 14`: cuánto vale una variable al terminar la primera prueba. También sirve con funciones: `var('doble')(4) == 8`.
- `cuantos('for') == 1`: cuántas veces aparece una de esas palabras. No sirve con signos como `+`.
- `lanza(ValueError, lambda: var('Caja')(-1))`: esa llamada falla con ese error.
- `decora('property')`: hay algo decorado con ese nombre.
- `recursiva()`: alguna función se llama a sí misma.

En **JavaScript**:

- `usa('for')`, `usa('+')`: hay esa palabra o ese operador. También `if`, `else`, `switch`, `while`, `for of`, `break`, `continue`, `let`, `const`, `function` y `return`. Con signos: `=>` es una flecha, `` ` `` una plantilla, `?:` la forma corta del `if`, `...` los tres puntos, `{}=` sacar varios datos a la vez y `[]` leer con corchetes.
- `cuantos('if') <= 1`: cuántas veces aparece.
- `llamadas('console.log') === 2` y `metodo('push') >= 1`: cuántas veces se llama a una función o a una acción de un dato.
- `valor('total') === 14`: cuánto vale una variable al terminar la primera prueba. También sirve con funciones: `valor('doble')(4) === 8`.
- `igual(valor('lista'), [1, 2])`: compara listas y objetos por sus datos.
- En las páginas web no hay `valor`, pero sí `hay('main h1')`, cuántos elementos del HTML coinciden, y los textos `html` y `css`.

No cambies el `id` de una lección que ya hayas hecho: tu progreso está guardado con ese nombre.

## Archivos

- `iniciar.py`: abre la plataforma.
- `contenido.py`: lee las lecciones.
- `verificar.py` y `verificar.js`: comprueban las lecciones de cada curso.
- `web/motor/python/` y `web/motor/javascript/`: ejecutan y califican el código.
- `web/motor/paginas/`: abre, prueba y califica las páginas web de los ejercicios.
- `web/js/`, `web/css/` y `web/imagenes/`: la plataforma y sus dibujos.

## Autor

[Santiagodxz](https://github.com/Santiagodxz)
