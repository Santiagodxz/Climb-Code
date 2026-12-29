# ClimbCode

Plataforma para aprender Python, HTML y CSS, JavaScript, TypeScript y SQL paso a paso. Funciona en tu equipo, sin cuentas ni instalaciones: solo necesita Python 3.11 o superior y conexión a internet.

## Abrirla

Haz doble clic en `iniciar.bat`. Se abre en http://127.0.0.1:8420 y funciona mientras la ventana negra siga abierta.

La conexión hace falta porque el navegador descarga de internet el motor de Python, el lector de JavaScript, el compilador de TypeScript, la base de datos SQLite, el editor y la letra. Tu código no sale de tu equipo.

## Los cursos

- **Python**: 132 lecciones en tres partes, **Fundamentos**, **Datos y herramientas** y **Objetos y oficio**.
- **HTML y CSS**: 64 lecciones en tres partes. **Escribir páginas** enseña a decir qué es cada cosa: textos, imágenes, tablas y formularios. **Dar estilo** sigue con colores, letras, cajas y estados, y **Ordenar y mover** con filas, rejillas, todos los tamaños de pantalla y movimiento. Termina con la página completa de un festival. Cada página se ve mientras la escribes, y varias se pueden mirar en celular, tableta, computador y modo oscuro.
- **JavaScript**: 81 lecciones en dos partes. **Fundamentos** va desde la primera línea hasta listas, objetos y funciones que se llaman más tarde. **Páginas web** sigue con clics, formularios y datos que llegan de afuera, y cada página se ve funcionando mientras la escribes.
- **TypeScript**: 52 lecciones en tres partes. **Primeros tipos** enseña a decir qué es cada dato, **Dar forma a los datos** sigue con uniones, genéricos y clases, y **Tipos en la vida real** revisa lo que llega de afuera y termina con el diario de una expedición. Los errores se subrayan mientras escribes y se explican en español. Conviene hacer antes los Fundamentos de JavaScript.
- **SQL**: 61 lecciones en tres partes. **Consultar** enseña a pedirle a una tabla lo que necesitas, **Resumir y unir** calcula y junta varias tablas, y **Construir** guarda datos, crea tablas y termina con la base de datos de una cooperativa.

Se cambia de uno a otro arriba, en **Ruta**. La altura, la racha y el repaso son los mismos para todos.

## Tu progreso

Se guarda en el navegador que uses. Si cambias de navegador o borras sus datos, se pierde. En **Progreso** puedes guardar una copia y recuperarla en otro lugar.

Si ya sabes parte de los temas, activa **Abrir todas las lecciones** en esa misma página.

## Cambiar o agregar lecciones

Cada capítulo es un archivo de `contenido/python/`, `contenido/html/`, `contenido/javascript/`, `contenido/typescript/` o `contenido/sql/`. Edítalo, guarda y recarga la página.

Para agregar un capítulo, crea otro archivo con la misma forma y escribe su nombre en la parte que quieras del `curso.toml` de esa carpeta.

Después de cualquier cambio, comprueba que todo siga bien:

```powershell
python verificar.py
```

Ejecuta cada ejemplo, pregunta y solución, y avisa si algo no coincide. Tarda menos de un minuto. Para todo lo que no es Python usa Chrome o Edge, sin abrir ninguna ventana.

### Partes de una lección

- `teoria`: texto con párrafos, `### títulos`, listas y bloques de código. Un bloque `python`, `javascript` o `typescript` seguido de uno `salida` muestra un ejemplo con su resultado. Si el ejemplo debe fallar, agrega `error`, como en `python error`, y pon después un bloque `error` con el mensaje. Si lee datos con `input()` o `prompt()`, pon entre los dos un bloque `entrada` con un dato por línea.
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

En HTML y CSS, y en la segunda parte de JavaScript. Una página tiene hasta tres partes, `html`, `css` y `js`, y funciona en un marco aislado: no puede tocar ClimbCode ni tu progreso.

- En la teoría, uno o varios bloques seguidos `html`, `css` y `javascript`, y después un bloque `pagina`, muestran la página funcionando. Si faltan el HTML o el CSS, usa los del ejemplo anterior. Dentro de `pagina` van los pasos que la comprueban.
- Un bloque `archivo refugios.json` es lo que responde `fetch('refugios.json')` en los ejemplos que siguen. En preguntas, retos y pruebas se usa `archivos`, igual que en Python.
- En una pregunta, `html` y `css` acompañan a `codigo`. Para `escribe`, `pasos` dice qué se hace en la página y `en`, el selector de lo que se lee al final.
- En un reto, `[lecciones.reto.inicial]` y `[lecciones.reto.solucion]` tienen `html`, `css` y `js`. Solo se pueden editar las partes que están en la solución. Cada prueba lleva `texto` y `pasos`.
- Las imágenes de `web/imagenes/` se usan así: `<img src="imagenes/nevado.svg" alt="...">`, y en CSS, `url(imagenes/nevado.svg)`. Si agregas una, escribe su nombre en la lista `FOTOS` de `web/motor/paginas/paginas.js`.
- El `html` puede ser un documento completo, desde `<!doctype html>`. Entonces los estilos solo se usan si el documento enlaza `estilos.css`.
- Con `pantallas = true` en la lección, sus páginas llevan botones para verlas en celular, tableta y computador. Con `modos = true`, uno para el modo oscuro.

Los pasos van uno por línea y se detienen en el primero que falle:

| Hacer | |
| --- | --- |
| `pulsa #enviar`, `mantén pulsado #enviar` | `pasan 2 segundos`, `pasan 400 milisegundos` |
| `escribe "Paz" en #nombre` | `recarga` |
| `elige "bosque" en #lugar` | `sin conexión` |
| `tecla Enter en #nombre`, `tecla ArrowUp` | `pantalla de 400 px` |
| `envía #formulario` | `modo oscuro` |
| `pasa el mouse por .tarjeta` | `menos movimiento` |
| `enfoca #nombre` | `baja 300 px` |

| Comprobar | |
| --- | --- |
| El texto | `#total dice "14"`, `li dicen "Rosa", "Teo"`, `#ficha contiene "Laguna"`, `#ficha no contiene "Laguna"` |
| Cuántos hay | `hay 3 li`, `no hay .error` |
| Si se ve | `se ve #aviso`, `no se ve #aviso`. Si cae dentro de la pantalla, `#pie está a la vista`, `#pie no está a la vista` |
| Clases y atributos | `#total tiene la clase alto`, `img tiene alt "Un nevado"`, y lo contrario con `no tiene` |
| Estado | `#enviar está desactivado`, también `activo`, `marcado`, `sin marcar` y `enfocado` |
| Estilos | `p tiene el estilo color "red"`, `todos los li tienen el estilo color "red"`, `h2::before tiene el estilo content "•"` |
| Medidas | `img mide 200 px de ancho`, `nav es tan ancho como main`, `los .tarjeta miden lo mismo de alto`, `entre los li hay 16 px` |
| Lugar | `p está debajo de h1`, también `arriba`, `a la derecha` y `a la izquierda`. `los li van de a 3`, `.cinta tapa a img`, `.sello está pegado arriba en .foto` |
| Centrado | `.caja está centrado en main`, de lado a lado, o `centrado del todo`. Para solo sus letras, `el texto de h1 está centrado en header` |
| Toda la página | `nada se sale por los lados`, `la consola dice "Listo"` |
| Formularios | `#correo acepta "a@b.co"`, `#correo rechaza "ana"`, `se envía "nombre=Paz, edad=9"`, `no se envía nada` |

En las pruebas nadie espera de verdad: el tiempo solo avanza con `pasan`. Lo que responde `fetch` llega 400 milisegundos después. La pantalla mide 800 px de ancho mientras no se cambie, y al contenido le quedan 768.

En el curso de HTML y CSS, las preguntas pueden usar además:

- `vista`, en `opcion`: cada opción es un trozo de CSS que completa la página, o su HTML si agregas `lenguaje = "html"`. Con `"pregunta"` se ve el dibujo y se elige el código; con `"opciones"`, al revés.
- `alcanza = "footer a"`, en `opcion`: solo la correcta es un selector que elige lo mismo que ese.
- `propiedad = "color"` y `en = "p"`, en `opcion`: solo la correcta es lo que vale esa propiedad en ese elemento.
- `mide = "ancho"`, en `escribe`: se pregunta cuántos píxeles mide `en`. También `"alto"`, y `"cuantos"`, que cuenta los elementos.
- `lenguaje` y `pasos`, en `ordena`: de qué son las líneas, `html` o `css`, y qué debe cumplir la página con el orden correcto.

### Lecciones con tipos

Solo en TypeScript. Primero se revisan los tipos; si algo no encaja, el programa no se ejecuta.

- Un bloque `error` lleva una línea por cada error, en el orden en que salen: `Error de tipos, línea 3: Type 'string' is not assignable to type 'number'.`
- En una pregunta `escribe`, `mide = "linea"` pregunta en qué línea está el error, y `mide = "tipo"`, el tipo del nombre que diga `tipo_de`.
- En una pregunta `opcion`, `tipo_de = "total"` comprueba que la respuesta sea el tipo de ese nombre. Con `en_linea = 3` se toma el que tiene en esa línea. Con `uso = "acepta"`, las opciones son líneas que van después de `codigo`, y TypeScript solo debe aceptar la correcta; con `uso = "rechaza"`, solo debe rechazar la correcta.
- Si el `codigo` de una pregunta debe tener un error, agrega `falla = true`. Con `mide = "linea"` no hace falta.
- Una prueba de un reto puede usar el programa de otra forma. `despues` es código que va al final y que TypeScript debe aceptar; si lleva `salida`, se compara lo que muestra. `rechaza` es código que TypeScript **no** debe aceptar. Las dos necesitan un `texto`, que es su título.

### Lecciones con tablas

Solo en SQL. Las tablas de todas las lecciones están en `contenido/sql/bases.toml`: cada base tiene un nombre y las instrucciones que la crean. Con `base = "tienda"`, una lección trabaja con ella; sin `base`, empieza vacía. Una pregunta o un reto pueden usar otra. Cada vez que se ejecuta algo, las tablas empiezan como al principio.

- En la teoría, un bloque `tablas` muestra las que nombres, una por línea. Un bloque `sql` seguido de uno `tabla` muestra una consulta con su resultado. Usa `sql error` y `error` si debe fallar, y `sql aviso` si debe salir una advertencia.
- Una tabla se escribe con una fila por línea y las columnas separadas con `|`. La primera línea son los títulos.
- En una pregunta se ven las tablas que nombra `codigo`. Con `tablas = ["ventas"]` escoges cuáles, y con `tablas = []` no se ve ninguna. En `escribe`, `mide = "filas"` pregunta cuántas filas salen. En `opcion`, `comprobar = true` indica que las opciones son tablas.
- Un reto compara lo que hace el programa con lo que hace `solucion`: los resultados y cómo quedan las tablas. El orden de las filas solo cuenta si la solución usa `ORDER BY`.
- Cada prueba puede cambiar los datos antes, con `antes`, o ejecutar algo al final, con `despues`. Sirve para revisar que una tabla rechace lo que no debe aceptar. `texto` es su título. Si el reto muestra filas, hacen falta dos pruebas con resultados distintos.

### Revisar el código

Un reto puede tener `revisiones`: condiciones sobre el código, escritas en el lenguaje del curso. Las de TypeScript y SQL se escriben en JavaScript.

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
- En las páginas web no hay `valor`, pero sí lo de **HTML y CSS**.

En **HTML y CSS**, escritas en JavaScript:

- `hay('main h1') === 1`: cuántos elementos del HTML coinciden con ese selector.
- `declara('display', 'grid')`: alguna regla usa esa propiedad con ese valor. Sin el valor, basta con que la use.
- `regla('.menu', 'gap') === '16px'`: lo que dice la regla de ese selector sobre una propiedad.
- `dentroDe('@media') >= 1`: cuántas reglas van dentro de una condición.
- `reglas`: todas las reglas, con su `selector` y su `estilo`. `html` y `css` son los textos tal como se escribieron.

En **TypeScript** sirven las de JavaScript, y además:

- `usa('any')`, `usa('interface')`: también `type`, `enum`, `unknown`, `never`, `void`, `class`, `extends`, `implements`, `private`, `protected`, `abstract`, `static`, `readonly`, `keyof`, `is`, `as`, `as const`, `satisfies`, `async`, `instanceof` e `in`. Con signos: `!`, `|`, `&`, `?` y `?.`. `<T>` es algo genérico, `[]=` una lista con lugares fijos y `typeof tipo`, un `typeof` en el lugar de un tipo.
- `anotado('total') === 'number'`: el tipo que está **escrito** junto a ese nombre. En una función, el de lo que entrega.
- `tipo('total') === 'number'`: el tipo que TypeScript sabe de ese nombre, esté escrito o no.
- `hayTipo('Partial<Ruta>')`: ese tipo aparece escrito en alguna parte.

En **SQL**:

- `usa('GROUP BY')`: el programa tiene esas palabras seguidas, en mayúsculas o en minúsculas.
- `cuantos('JOIN') === 2`: cuántas veces aparecen.

No cambies el `id` de una lección que ya hayas hecho: tu progreso está guardado con ese nombre.

## Archivos

- `iniciar.py`: abre la plataforma.
- `contenido.py`: lee las lecciones.
- `verificar.py` y `revisores/`: comprueban las lecciones de cada curso.
- `web/motor/python/`, `web/motor/javascript/`, `web/motor/typescript/` y `web/motor/sql/`: ejecutan y califican el código.
- `web/motor/paginas/`: abre, prueba y califica las páginas web de los ejercicios.
- `web/js/`, `web/css/` y `web/imagenes/`: la plataforma y sus dibujos.

## Autor

[Santiagodxz](https://github.com/Santiagodxz)
