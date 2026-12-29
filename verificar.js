// Revisa las lecciones de JavaScript, igual que verificar.py las de Python. Lo
// abre verificar.py en un navegador sin ventana y le envía el resultado.
//
// Trabaja en dos partes a la vez. Las páginas web necesitan la pantalla y se
// revisan en el documento; los programas corren en un hilo, como en las
// lecciones, para que no se crucen con los nombres propios de una ventana.
import { calificar, ejecutar, mismaSalida } from '/motor/javascript/calificador.js';
import { leerBloques } from '/js/bloques.js';

const enHilo = typeof document === 'undefined';
const fallos = [];
const cuenta = { lecciones: 0, ejemplos: 0, preguntas: 0, retos: 0, extras: 0, pruebas: 0 };

function exigir(condicion, donde, mensaje) {
  if (!condicion) fallos.push(`${donde}: ${mensaje}`);
}

function* ordenes(lineas) {
  if (lineas.length < 2) { yield lineas; return; }
  for (const [i, una] of lineas.entries()) {
    for (const resto of ordenes(lineas.toSpliced(i, 1))) yield [una, ...resto];
  }
}

const deUnaPagina = (p) => Boolean(p.html || p.css || p.pasos || p.lenguaje);

// ----------------------------------------------------------------- programas

async function revisarProgramas(donde, bloques) {
  for (const [i, b] of bloques.entries()) {
    exigir(['texto', 'programa', 'pagina', 'codigo', 'archivo', 'salida', 'error'].includes(b.tipo), donde, `bloque desconocido «${b.tipo}»`);
    if (b.tipo !== 'programa') continue;
    cuenta.ejemplos++;
    const r = await ejecutar(b.codigo, { entrada: b.entrada ?? '' });
    if (b.muestra !== null) exigir(mismaSalida(r.salida, b.muestra), donde, `la salida no coincide:\n${b.codigo}\n→ ${JSON.stringify(r.salida)}`);
    if (b.marca === 'error') {
      const mensaje = bloques[i + 1]?.tipo === 'error' && bloques[i + 1].contenido.trim();
      const real = r.error && `${r.error.tipo}, línea ${r.error.linea}: ${r.error.detalle}`;
      exigir(r.error, donde, `el ejemplo debería fallar:\n${b.codigo}`);
      if (mensaje && real) exigir(real.startsWith(mensaje), donde, `mensaje de error distinto: ${real}`);
    } else {
      exigir(!r.error, donde, `el ejemplo falla: ${JSON.stringify(r.error)}\n${b.codigo}`);
      exigir(b.muestra !== null || !r.salida, donde, `falta mostrar la salida de:\n${b.codigo}`);
    }
  }
}

/** Lo que muestra el programa de una pregunta, o null si falla. */
async function mostrado({ entrada = '' }, codigo) {
  const r = await ejecutar(codigo, { entrada, maxVueltas: 5000 });
  return r.error ? null : r.salida;
}

// ------------------------------------------------------------------- páginas

const paginas = enHilo ? null : { ...await import('/motor/paginas/paginas.js'), ...await import('/motor/paginas/pasos.js') };

const contarFallo = ({ paso, error, ...resto }) => `paso ${paso + 1}, ${JSON.stringify(error ?? resto)}`;

async function revisarPaginaDeTeoria(donde, { pagina, pasos, archivos }) {
  cuenta.ejemplos++;
  const { fallo } = await paginas.probarPagina(pagina, paginas.leerPasos(pasos), { archivos });
  const codigo = Object.values(pagina).join('\n');
  exigir(!fallo, donde, `la página falla en el ${fallo && contarFallo(fallo)}\n${codigo}`);
  const aviso = paginas.crearPagina('').descuido(pagina);
  exigir(!aviso, donde, `la página recibe un aviso: ${aviso}\n${codigo}`);
}

/** Lo que se lee en la página de una pregunta después de sus pasos, o null si falla. */
async function leido(p, partes) {
  const { fallo, texto } = await paginas.probarPagina({ html: p.html, css: p.css, js: p.codigo, ...partes }, paginas.leerPasos(p.pasos ?? ''), { archivos: p.archivos, leer: p.en });
  return fallo ? null : texto;
}

async function revisarRetoDePagina(donde, reto) {
  const { calificarPagina } = paginas;
  const solucion = { ...reto.inicial, ...reto.solucion };
  const conSolucion = await calificarPagina(solucion, reto);
  exigir(conSolucion.ok, donde, `la solución no pasa: ${JSON.stringify(conSolucion)}`);
  exigir(!conSolucion.aviso, donde, `la solución recibe un aviso: ${conSolucion.aviso}`);
  exigir(!(await calificarPagina(reto.inicial, reto)).ok, donde, 'el código inicial ya pasa las pruebas');
  exigir(reto.pruebas.every((p) => p.texto && p.pasos), donde, 'a una prueba le falta el texto o los pasos');
  exigir(Object.keys(reto.solucion).every((parte) => parte in reto.inicial), donde, 'la solución cambia un archivo que no está en el código inicial');
}

// --------------------------------------------------------- preguntas y retos

async function revisarPregunta(donde, p) {
  cuenta.preguntas++;
  const pagina = deUnaPagina(p);
  const respuesta = () => (pagina ? leido(p) : mostrado(p, p.codigo));
  exigir(p.explica, donde, 'falta la explicación');
  if (p.tipo === 'opcion') {
    exigir(p.correcta in p.opciones, donde, 'la respuesta correcta no existe');
    exigir(p.opciones.length > 1 && new Set(p.opciones).size === p.opciones.length, donde, 'opciones repetidas o insuficientes');
    if (p.comprobar || pagina) {
      const real = await respuesta();
      if (p.comprobar) exigir(real !== null && mismaSalida(real, p.opciones[p.correcta]), donde, `la correcta no coincide con ${JSON.stringify(real)}`);
      else exigir(real !== null || p.falla, donde, 'la página de la pregunta falla');
    }
  } else if (p.tipo === 'escribe') {
    exigir(!p.respuesta.includes('\n'), donde, 'la respuesta tiene varias líneas y la casilla solo admite una');
    const real = await respuesta();
    exigir(real !== null && mismaSalida(real, p.respuesta), donde, `la respuesta no coincide con ${JSON.stringify(real)}`);
  } else if (p.tipo === 'ordena') {
    const parte = { html: 'html', css: 'css' }[p.lenguaje] ?? 'js';
    const da = async (lineas) => {
      if (pagina) return (await leido(p, { [parte]: lineas.join('\n') })) !== null;
      const real = await mostrado(p, lineas.join('\n'));
      return real !== null && mismaSalida(real, p.salida);
    };
    exigir(await da(p.lineas), donde, 'el orden correcto no da el resultado');
    exigir(!pagina || p.pasos, donde, 'faltan los pasos que comprueban el orden');
    exigir(new Set(p.lineas).size === p.lineas.length, donde, 'líneas repetidas');
    for (const orden of ordenes(p.lineas)) {
      if (orden.every((l, i) => l === p.lineas[i]) || !(await da(orden))) continue;
      exigir(false, donde, `otro orden también da el resultado:\n${orden.join('\n')}`);
      break;
    }
  } else exigir(false, donde, `tipo de pregunta desconocido: ${p.tipo}`);
}

async function revisarReto(donde, reto) {
  cuenta.pruebas += reto.pruebas.length;
  exigir(reto.pruebas.length && reto.pistas.length, donde, 'faltan pruebas o pistas');
  if (!enHilo) return revisarRetoDePagina(donde, reto);
  const conSolucion = await calificar(reto.solucion, reto.pruebas, reto.revisiones);
  exigir(conSolucion.ok, donde, `la solución no pasa: ${JSON.stringify(conSolucion)}`);
  exigir(!conSolucion.aviso, donde, `la solución recibe un aviso: ${conSolucion.aviso}`);
  exigir(!(await calificar(reto.inicial, reto.pruebas, reto.revisiones)).ok, donde, 'el código inicial ya pasa las pruebas');
  for (const { tipo, contenido } of leerBloques(reto.enunciado)) {
    if (tipo === 'salida') exigir(mismaSalida(contenido, reto.pruebas[0].salida), donde, 'el enunciado muestra otra salida');
  }
}

/** Cada parte de una lección la revisa quien puede hacerlo: el hilo o el documento. */
function* tareas(capitulo, leccion) {
  const donde = `${capitulo.id}/${leccion.id}`;
  const bloques = leerBloques(leccion.teoria);
  const retoDePagina = typeof leccion.reto.inicial === 'object';
  if (enHilo) yield () => revisarProgramas(donde, bloques);
  else for (const b of bloques.filter((x) => x.tipo === 'pagina')) yield () => revisarPaginaDeTeoria(donde, b);
  for (const [i, p] of leccion.preguntas.entries()) {
    if (deUnaPagina(p) !== enHilo) yield () => revisarPregunta(`${donde} pregunta ${i + 1}`, p);
  }
  if (retoDePagina === enHilo) return;
  cuenta.lecciones++;
  cuenta.retos++;
  yield () => revisarReto(`${donde} reto`, leccion.reto);
  if (!leccion.extra) return;
  cuenta.extras++;
  yield () => revisarReto(`${donde} extra`, leccion.extra);
}

/** Los programas van uno por uno, porque comparten la consola. Las páginas no se estorban. */
async function revisarTodo() {
  const { cursos } = await (await fetch('/cursos.json')).json();
  const capitulos = cursos.find((c) => c.id === 'javascript').partes.flatMap((p) => p.capitulos);
  const cola = capitulos.flatMap((c) => c.lecciones.flatMap((l) => [...tareas(c, l)]));
  const trabajar = async () => { for (let t; (t = cola.shift());) await t(); };
  await Promise.all(Array.from({ length: enHilo ? 1 : 12 }, trabajar));
  return { fallos, cuenta };
}

if (enHilo) postMessage(await revisarTodo());
else {
  const programas = new Promise((resolver, rechazar) => {
    const hilo = new Worker('/verificar.js', { type: 'module' });
    hilo.onmessage = ({ data }) => resolver(data);
    hilo.onerror = (e) => rechazar(new Error(`línea ${e.lineno}: ${e.message}`));
  });
  const [suyo, mio] = await Promise.all([programas, revisarTodo()]);
  const total = Object.fromEntries(Object.keys(cuenta).map((que) => [que, suyo.cuenta[que] + mio.cuenta[que]]));
  await fetch('/informe', { method: 'POST', body: JSON.stringify({ fallos: [...suyo.fallos, ...mio.fallos], cuenta: total }) });
}
