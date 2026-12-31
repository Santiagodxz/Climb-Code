# ClimbCode

Plataforma para aprender Python, algoritmia, HTML y CSS, JavaScript, TypeScript, React, SQL, y Git y GitHub paso a paso. Funciona en tu equipo, sin cuentas ni instalaciones: solo necesita Python 3.11 o superior y conexión a internet.

## Abrirla

Haz doble clic en `iniciar.bat`. Se abre en http://127.0.0.1:8420 y funciona mientras la ventana negra siga abierta.

La conexión hace falta porque el navegador descarga de internet el motor de Python, el lector de JavaScript, el compilador de TypeScript, React, la base de datos SQLite, el editor y la letra. Tu código no sale de tu equipo.

## Los cursos

- **Python**: 132 lecciones en tres partes, **Fundamentos**, **Datos y herramientas** y **Objetos y oficio**.
- **Algoritmia**: 64 lecciones en tres partes. **Pensar en pasos** enseña a entender un problema, escribir su solución en pseudocódigo o en un diagrama y seguirla en el papel. **Medir, buscar y ordenar** explica cuánto cuesta un algoritmo y los que más se usan, y **Estructuras y estrategias** sigue con pilas, árboles, grafos y las grandes formas de atacar un problema. Termina con un buscador y un compresor de mensajes. Los programas se pueden seguir línea por línea y ver cómo cambian los datos, y algunos retos solo se superan con una solución rápida. El pseudocódigo se ejecuta de verdad, y desde el tercer capítulo se usa Python: conviene saber listas, ciclos y funciones.
- **HTML y CSS**: 64 lecciones en tres partes. **Escribir páginas** enseña a decir qué es cada cosa: textos, imágenes, tablas y formularios. **Dar estilo** sigue con colores, letras, cajas y estados, y **Ordenar y mover** con filas, rejillas, todos los tamaños de pantalla y movimiento. Termina con la página completa de un festival. Cada página se ve mientras la escribes, y varias se pueden mirar en celular, tableta, computador y modo oscuro.
- **JavaScript**: 81 lecciones en dos partes. **Fundamentos** va desde la primera línea hasta listas, objetos y funciones que se llaman más tarde. **Páginas web** sigue con clics, formularios y datos que llegan de afuera, y cada página se ve funcionando mientras la escribes.
- **TypeScript**: 52 lecciones en tres partes. **Primeros tipos** enseña a decir qué es cada dato, **Dar forma a los datos** sigue con uniones, genéricos y clases, y **Tipos en la vida real** revisa lo que llega de afuera y termina con el diario de una expedición. Los errores se subrayan mientras escribes y se explican en español. Conviene hacer antes los Fundamentos de JavaScript.
- **React**: 61 lecciones en tres partes. **Componentes** enseña a armar una página con piezas, **Estado** sigue con clics, formularios y listas que cambian, y **Datos y oficio** con datos que llegan de afuera, hooks propios, reducers y lo que hace falta para un proyecto en tu computador. Termina con las reservas de un refugio. Cada página se ve funcionando mientras la escribes, y se avisa de los descuidos que React deja pasar. Conviene hacer antes el curso de JavaScript.
- **SQL**: 111 lecciones en seis partes. **Consultar** enseña a pedirle a una tabla lo que necesitas, **Resumir y unir** calcula y junta varias tablas, y **Construir** guarda datos, crea tablas y termina con la base de datos de una cooperativa. **Analizar** sigue con ventanas, rachas y consultas que recorren árboles y caminos; **Automatizar**, con cambios en grande, disparadores, JSON y un buscador de textos, y **Afinar**, con índices, buen diseño y datos que llegan de afuera. Termina con el sistema de reservas de un refugio.
- **Git y GitHub**: 61 lecciones en tres partes. **Guardar tu trabajo** enseña a hacer commits, comparar versiones y deshacer errores, **Trabajar con ramas** sigue con uniones, conflictos y cómo ordenar la historia, y **GitHub y el equipo** con pull requests, revisiones, issues y proyectos de otras personas. Se practica en una terminal y una copia sencilla de GitHub que están dentro de la página: no hace falta instalar Git ni tener una cuenta, y nada de lo que hagas toca tus archivos.

Se cambia de uno a otro arriba, en **Ruta**. Ahí se ve cuántas lecciones tiene cada uno y, debajo, sus partes: solo se abre una a la vez. La altura, la racha y el repaso son los mismos para todos.

## Tu progreso

Se guarda en el navegador que uses. Si cambias de navegador o borras sus datos, se pierde. En **Progreso** puedes guardar una copia y recuperarla en otro lugar.

Si ya sabes parte de los temas, activa **Abrir todas las lecciones** en esa misma página.

## Cambiar o agregar lecciones

Cada capítulo es un archivo de `contenido/python/`, `contenido/algoritmia/`, `contenido/html/`, `contenido/javascript/`, `contenido/typescript/`, `contenido/react/`, `contenido/sql/` o `contenido/git/`. Edítalo y guarda: la página se actualiza sola cuando vuelves a la **Ruta** o a **Progreso**. Si estás dentro de una lección, recárgala.

Para agregar un capítulo, crea otro archivo con la misma forma y escribe su nombre en la parte que quieras del `curso.toml` de esa carpeta.

Después de cualquier cambio, comprueba que todo siga bien:

```powershell
python verificar.py
```

Ejecuta cada ejemplo, pregunta y solución, y avisa si algo no coincide. Tarda uno o dos minutos. Para todo lo que no es Python usa Chrome o Edge, sin abrir ninguna ventana. Si tienes Git instalado, también repite en él todo lo que las lecciones de Git escriben en la terminal, en carpetas temporales y sin tocar tu configuración, y avisa si no da lo mismo.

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

### Lecciones con algoritmos

Solo en Algoritmia. Una lección, una pregunta o un reto con `lenguaje = "pseudo"` usa pseudocódigo; los demás, Python. El pseudocódigo se parece al de PSeInt: `Algoritmo`, `Leer`, `Escribir`, `<-`, `Si … Entonces`, `Segun`, `Mientras`, `Repetir … Hasta Que`, `Para … Hasta … Con Paso` y `Funcion`.

En la teoría, después de un bloque `python` o `pseudo` pueden ir, en este orden:

- `entrada` y `salida`, como en los demás ejemplos.
- `rastro`: la prueba de escritorio. La primera línea son las columnas, separadas con `|`: `línea`, las variables y, si hace falta, `pantalla`. Lleva una fila por cada línea que cambia algo.
- `vista`: cómo se dibujan los datos si el programa se puede seguir. Eso se pide con `python pasos` o `pseudo pasos`, para programas de hasta 800 pasos.

Sin `vista`, una lista se ve como casillas y se señalan las posiciones que use el programa. Un reto también puede tener `vista`. Cada línea es una indicación:

| Vista | |
| --- | --- |
| `barras datos` | El alto de cada dato es su valor |
| `tramo datos izq der` | Se atenúa lo que esté fuera de esas posiciones |
| `hechas datos < i` | Las que ya están en su lugar |
| `monton datos` | La lista se ve como un árbol |
| `titulos tabla a b` | Las filas y las columnas llevan las letras de esos textos. `-` para ninguno |
| `oculta x y` | Esas variables no se muestran |
| `grafo mapa actual=nodo hecho=vistos espera=cola dato=costo viene=anterior` | El diccionario `mapa` se ve como un grafo. Después va una línea con el lugar de cada nodo, `A 0 0`, y `dirigido` si las uniones van en un solo sentido |

Estos bloques son dibujos fijos. También sirven dentro de `dibujo`, en una pregunta:

- `diagrama`: el diagrama de flujo de un pseudocódigo.
- `casillas`: una lista en cada línea, `Vuelta 1: 3 8* 12 | i=0 j=2 | tramo 0 1 | hechas 2 2`. El `*` resalta.
- `arbol`: los nodos por pisos, `8 3 10 1 6* - 14`. El guion es un hueco.
- `grafo`: `A 0 0` pone un nodo, `A-B 4` une dos y `A>B` va en un solo sentido. Se marca con `aqui A`, `hecho B C`, `espera D`, `dato A=0 B=4` y `camino A-B B-C`.
- `crecimiento`: `hasta 20 datos 100 pasos` y una curva en cada línea, entre `1`, `log n`, `n`, `n log n`, `n²` y `2ⁿ`. Con `* ` delante se resalta.
- `tabla`: una fila por línea y las columnas separadas con `|`. No va dentro de `dibujo`.

En las preguntas:

- `tipo = "rastro"`: completar una prueba de escritorio. `rastro` es la tabla, y las casillas que empiezan con `?` son las que faltan.
- `mide = "pasos"`, en `escribe`: se pregunta cuántas líneas ejecuta el programa.
- `oculto = true`: el código se ejecuta pero no se ve. Sirve cuando se muestra su diagrama.

En los retos:

- Una prueba puede llamar a una función: `llama = "mayor([3, 9, 4])"` y `da = "9"`. Si `llama` tiene varias líneas, cuenta lo que vale la última. En el enunciado, «`mayor([3, 9])` devuelve `9`» también se comprueba.
- `limite = 500`: la última línea de `llama` no puede pasar de esa cantidad de pasos. Entonces el reto necesita también una `lenta`: una solución correcta que no quepa en el límite. La solución buena debe usar menos de tres cuartos.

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

### Lecciones con React

Son páginas web hechas con archivos: `App.jsx`, que es la principal, los demás `.jsx` y `.js` que hagan falta y `estilos.css`. Sirven los mismos pasos.

- En la teoría, los bloques `jsx` (es `App.jsx`), `jsx Tarjeta.jsx`, `jsx datos.js` y `css` van seguidos de uno `pagina`. Los archivos del ejemplo anterior que se importen no hay que repetirlos. Un bloque `jsx` sin `pagina` solo se lee, y uno `jsx error` va seguido de su mensaje en un bloque `error`.
- Las páginas de la teoría y las soluciones no pueden tener descuidos, como una lista sin `key` o un efecto sin sus dependencias. Si el ejemplo muestra uno a propósito, se escribe `pagina aviso`.
- En una pregunta, `codigo` es `App.jsx`, y `[lecciones.preguntas.modulos]` tiene los otros archivos. En una de `opcion`, `___` marca el hueco: solo la correcta puede cumplir `pasos`. En una de `escribe` con `mide = "completa"`, vale todo lo que los cumpla.
- En un reto, `[lecciones.reto.inicial]` y `[lecciones.reto.solucion]` tienen un archivo en cada línea: `"App.jsx" = '''…'''`. Los que no estén en la solución solo se pueden leer.
- En una prueba, `guardado = { "notas" = '["Agua"]' }` es lo que ya hay en `localStorage` al empezar.

Además de los pasos de las páginas, se puede usar:

| Paso | |
| --- | --- |
| `sale de #correo` | Pasa a otro lugar del formulario |
| `se pidió "camas.json" 2 veces` | Cuántas veces se pidió con `fetch` |
| `React no avisa nada`, `React avisa "key"` | Lo que React dice en la consola |
| `la pestaña dice "Cumbre"` | El título de la página |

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
- `valores = { buscado = "Rosa" }` son datos que llegan de afuera: una consulta los usa con `:buscado`. Puede ir en la lección, en un reto o en una prueba.
- Un bloque de otro lenguaje, como `python`, solo se muestra: no se ejecuta.
- En una pregunta se ven las tablas que nombra `codigo`. Con `tablas = ["ventas"]` escoges cuáles, y con `tablas = []` no se ve ninguna. En `escribe`, `mide = "filas"` pregunta cuántas filas salen. En `opcion`, `comprobar = true` indica que las opciones son tablas.
- Un reto compara lo que hace el programa con lo que hace `solucion`: los resultados y cómo quedan las tablas. El orden de las filas solo cuenta si la solución usa `ORDER BY`.
- Cada prueba puede cambiar los datos antes, con `antes`, o ejecutar algo al final, con `despues`. Sirve para revisar que una tabla rechace lo que no debe aceptar. `texto` es su título. Si el reto muestra filas, hacen falta dos pruebas con resultados distintos.
- En el `codigo` de una revisión, `plan()` dice cómo haría SQLite las consultas del programa, igual que `EXPLAIN QUERY PLAN`. Así se puede pedir que use un índice: `!plan().includes('SCAN')`.

### Lecciones con terminal

Solo en Git. Cada pantalla empieza en una carpeta personal vacía, de Alex, y hace lo que diga `antes`: un guion con una acción por línea. Puede ir en la lección, para la teoría, en una pregunta o en un reto. `solucion` también es un guion.

- Una acción es casi siempre una orden de la terminal: `git init`, `echo "Laguna" > ruta.txt`, `mkdir mapas`.
- `edita ruta.txt <<FIN`, después el texto y al final `FIN` en su propia línea, guarda un archivo como en el editor.
- `soy Rosa` cambia de persona y de equipo. Están Alex, Rosa, Teo y Nubia. `pasan 3 días` adelanta el reloj.
- `En GitHub: une la pull request 1` hace algo en esa página. `En GitHub, Rosa: …` lo hace otra persona.

En GitHub se puede:

| Hacer | |
| --- | --- |
| Repositorios | `crea el repositorio club-ejemplo/guia con un README`, `entra a club-ejemplo/guia`, `haz un fork de rosa-ejemplo/aves`, `sincroniza el fork`, `borra la rama mapa` |
| Pull requests | `abre una pull request de mapa a main con el título "Agrega el mapa" y el texto "Closes #1"`. Desde un fork, `de alex-ejemplo:mapa a main` |
| Revisarlas | `comenta en la pull request 1: "…"`, `pide cambios en la pull request 1: "…"`, `aprueba la pull request 1` |
| Terminarlas | `une la pull request 1`, también `con squash` o `con rebase`, y `cierra la pull request 1` |
| Issues | `abre un issue con el título "…" y el texto "…"`, `comenta en el issue 1: "…"`, `cierra el issue 1` |

Las cuatro personas trabajan juntas en los repositorios de `club-ejemplo`. En los de una cuenta personal, como `rosa-ejemplo`, solo escribe quien la tiene.

En la teoría, los bloques cuentan una historia seguida:

- `terminal` lleva órdenes que empiezan con `$ ` y lo que responden. Una línea con `…` se salta lo que no haga falta mostrar.
- `edita ruta.txt` cambia un archivo, `github` hace algo en esa página (`Rosa: aprueba la pull request 1` si es otra persona) y `escena` sirve para `soy` y `pasan`.
- `mapa` dibuja la historia como va hasta ahí; `zonas`, dónde está cada cambio, y `sitio`, GitHub. Dentro de `sitio` se dice qué: `código`, `issue 1` o `pull request 1`.

En las preguntas:

- Si `codigo` empieza con `$ `, es una terminal, y lo que muestra se comprueba. Con `mapa = true` se ve también la historia.
- `logra` dice qué debe quedar cumplido. En `opcion`, solo lo logra la orden correcta; en `escribe` con `mide = "orden"`, vale cualquier orden que lo logre; en `ordena`, solo un orden.
- `comprobar = true`, en `opcion`: la correcta es lo que responde la última orden de `codigo`.

Un reto lleva `antes`, `solucion`, `pistas` y `pruebas`, y cada prueba, `texto` y `si`: una o varias condiciones, una por línea. Con `[[lecciones.reto.sucesos]]` pasa algo mientras se resuelve: cuando se cumple `cuando`, se hace lo que diga `hace` y se avisa con `dice`. Así, por ejemplo, Rosa revisa una pull request.

| Comprobar | |
| --- | --- |
| Los commits | `hay 3 commits`, `hay al menos 3 commits en main`, `los commits son "Agrega la ruta", "Agrega el mapa"`, `algún commit dice "Agrega el mapa"`, `ningún commit tiene .env`, `la historia es recta` |
| El último | `el último commit dice "Agrega el mapa"`, `el último commit en main cambia solo mapa.txt`, `el último commit es de Rosa`, `el último commit empieza por "fix: "`, `el último commit explica más`, `el último commit une dos ramas` |
| Los archivos | `ruta.txt contiene "laguna"`, `ruta.txt dice "Km 1\nKm 2"`, `en main, ruta.txt no existe`, `ruta.txt tiene al menos 3 renglones`, `no quedan marcas de conflicto` |
| Dónde está un cambio | `todo está guardado`, `ruta.txt está preparado`, también `sin preparar`, `en conflicto`, `ignorado` y `guardado`. `ruta.txt es nuevo para Git`, `Git no sigue ruta.txt`, `hay 1 cambios en el stash`, `no hay nada en curso` |
| Las ramas | `estás en la rama mapa`, `existe la rama mapa`, `mapa está unida a main`, `mapa está en el commit "Agrega el mapa"`, `queda solo la rama main` |
| Las etiquetas | `existe la etiqueta v1.0`, `la etiqueta v1.0 está en el commit "Agrega el mapa"`, `la etiqueta v1.0 tiene mensaje` |
| Con GitHub | `origin lleva a club-ejemplo/guia`, `main está al día`, `mapa sigue a origin/mapa` |
| Las pull requests | `la pull request 1 está abierta`, también `unida`, `cerrada` y `aprobada`. `la pull request 1 va de mapa a main`, `la pull request 1 se puede unir`, `la pull request 1 menciona "#1"` |
| Los issues | `el issue 1 está cerrado`, `hay un issue que dice "mirador"` |
| Lo demás | `hay un repositorio en caminata`, `estás en la carpeta caminata`, `user.name vale "Alex"`, `se usó "git stash"`, `respondiste "Rosa"` |

Con `en GitHub:` delante, una condición mira el repositorio de allá: `en GitHub: en main, ruta.txt existe`. Si hay varios, se dice cuál: `en GitHub (alex-ejemplo/aves): …`. Están todas en `web/motor/git/condiciones.js`.

### Revisar el código

Un reto puede tener `revisiones`: condiciones sobre el código, escritas en el lenguaje del curso. En Git no hacen falta. Las de TypeScript y SQL se escriben en JavaScript.

En **Python** y en la parte de Algoritmia que lo usa, estas son las que más sirven:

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

En **React** sirven las de JavaScript, y además:

- `usa('useState')`, `llamadas('useState') === 1`: también con los demás hooks.
- `crea('Tarjeta')`, `crea('Tarjeta', 'Tarjeta.jsx')`: hay un componente o una función con ese nombre, y en ese archivo.
- `etiquetas('Tarjeta') >= 1`: cuántas veces aparece `<Tarjeta>`.
- `pasa('Tarjeta', 'nombre')`: esa etiqueta lleva esa prop.
- `archivo('datos.js')`: el texto de ese archivo.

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
- `web/motor/python/`, `web/motor/javascript/`, `web/motor/typescript/` y `web/motor/sql/`: ejecutan y califican el código. En la de Python, `pseudo.py` traduce el pseudocódigo y `pasos.py` cuenta los pasos y anota qué cambia en cada uno.
- `web/motor/git/`: la terminal, el Git y el GitHub de práctica.
- `web/motor/paginas/`: abre, prueba y califica las páginas web de los ejercicios.
- `web/motor/react/`: convierte los archivos de React en páginas y encuentra sus descuidos.
- `web/js/`, `web/css/` y `web/imagenes/`: la plataforma y sus dibujos. Los de Algoritmia están en `dibujos.js`, `diagrama.js` y `pasos.js`.

## Autor

[Santiagodxz](https://github.com/Santiagodxz)
