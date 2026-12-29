// Revisa las lecciones de JavaScript, igual que verificar.py las de Python.
// Lo abre verificar.py en un navegador sin ventana y le envía el resultado.
import { calificar, ejecutar, mismaSalida } from '/motor/javascript/calificador.js';

const fallos = [];
const cuenta = { lecciones: 0, ejemplos: 0, preguntas: 0, retos: 0, extras: 0, pruebas: 0 };

function exigir(condicion, donde, mensaje) {
  if (!condicion) fallos.push(`${donde}: ${mensaje}`);
}

const bloquesDe = (texto) =>
  [...texto.matchAll(/^```(\w+)(?: ([\w.-]+))?\n([\s\S]*?)^```$/gm)].map(([, tipo, marca, contenido]) => ({ tipo, marca, contenido }));

async function revisarTeoria(donde, teoria) {
  const bloques = bloquesDe(teoria);
  for (const [i, { tipo, marca, contenido: codigo }] of bloques.entries()) {
    exigir(['javascript', 'entrada', 'salida', 'error'].includes(tipo), donde, `bloque desconocido «${tipo}»`);
    if (tipo !== 'javascript') continue;
    cuenta.ejemplos++;
    const siguientes = bloques.slice(i + 1, i + 4);
    const tomar = (que) => (siguientes[0]?.tipo === que ? siguientes.shift().contenido : null);
    const r = await ejecutar(codigo, { entrada: tomar('entrada') ?? '' });
    const esperada = tomar('salida');
    const mensaje = tomar('error');
    if (esperada !== null) exigir(mismaSalida(r.salida, esperada), donde, `la salida no coincide:\n${codigo}→ ${JSON.stringify(r.salida)}`);
    if (marca === 'error') {
      const real = r.error && `${r.error.tipo}, línea ${r.error.linea}: ${r.error.detalle}`;
      exigir(r.error, donde, `el ejemplo debería fallar:\n${codigo}`);
      if (mensaje && real) exigir(real.startsWith(mensaje.trim()), donde, `mensaje de error distinto: ${real}`);
    } else {
      exigir(!r.error, donde, `el ejemplo falla: ${JSON.stringify(r.error)}\n${codigo}`);
      exigir(esperada !== null || !r.salida, donde, `falta mostrar la salida de:\n${codigo}`);
    }
  }
}

function* ordenes(lineas) {
  if (lineas.length < 2) { yield lineas; return; }
  for (const [i, una] of lineas.entries()) {
    for (const resto of ordenes(lineas.toSpliced(i, 1))) yield [una, ...resto];
  }
}

async function revisarPregunta(donde, p) {
  cuenta.preguntas++;
  const { entrada = '' } = p;
  exigir(p.explica, donde, 'falta la explicación');
  if (p.tipo === 'opcion') {
    exigir(p.correcta in p.opciones, donde, 'la respuesta correcta no existe');
    exigir(p.opciones.length > 1 && new Set(p.opciones).size === p.opciones.length, donde, 'opciones repetidas o insuficientes');
    if (p.comprobar) {
      const r = await ejecutar(p.codigo, { entrada });
      exigir(!r.error && mismaSalida(r.salida, p.opciones[p.correcta]), donde, `la correcta no coincide con ${JSON.stringify(r.salida)}`);
    }
  } else if (p.tipo === 'escribe') {
    exigir(!p.respuesta.includes('\n'), donde, 'la respuesta tiene varias líneas y la casilla solo admite una');
    const r = await ejecutar(p.codigo, { entrada });
    exigir(!r.error && mismaSalida(r.salida, p.respuesta), donde, `la respuesta no coincide con ${JSON.stringify(r.salida)}`);
  } else if (p.tipo === 'ordena') {
    const da = async (lineas) => {
      const r = await ejecutar(lineas.join('\n'), { entrada, maxVueltas: 5000 });
      return !r.error && mismaSalida(r.salida, p.salida);
    };
    exigir(await da(p.lineas), donde, 'el orden correcto no da la salida');
    exigir(new Set(p.lineas).size === p.lineas.length, donde, 'líneas repetidas');
    for (const orden of ordenes(p.lineas)) {
      if (orden.every((l, i) => l === p.lineas[i]) || !(await da(orden))) continue;
      exigir(false, donde, `otro orden también da la salida:\n${orden.join('\n')}`);
      break;
    }
  } else exigir(false, donde, `tipo de pregunta desconocido: ${p.tipo}`);
}

async function revisarReto(donde, reto) {
  cuenta.pruebas += reto.pruebas.length;
  exigir(reto.pruebas.length && reto.pistas.length, donde, 'faltan pruebas o pistas');
  const conSolucion = await calificar(reto.solucion, reto.pruebas, reto.revisiones);
  exigir(conSolucion.ok, donde, `la solución no pasa: ${JSON.stringify(conSolucion)}`);
  exigir(!conSolucion.aviso, donde, `la solución recibe un aviso: ${conSolucion.aviso}`);
  exigir(!(await calificar(reto.inicial, reto.pruebas, reto.revisiones)).ok, donde, 'el código inicial ya pasa las pruebas');
  for (const { tipo, contenido } of bloquesDe(reto.enunciado)) {
    if (tipo === 'salida') exigir(mismaSalida(contenido, reto.pruebas[0].salida), donde, 'el enunciado muestra otra salida');
  }
}

const { cursos } = await (await fetch('/cursos.json')).json();
const curso = cursos.find((c) => c.id === 'javascript');
for (const capitulo of curso.partes.flatMap((p) => p.capitulos)) {
  for (const leccion of capitulo.lecciones) {
    const donde = `${capitulo.id}/${leccion.id}`;
    cuenta.lecciones++;
    await revisarTeoria(donde, leccion.teoria);
    for (const [i, pregunta] of leccion.preguntas.entries()) await revisarPregunta(`${donde} pregunta ${i + 1}`, pregunta);
    cuenta.retos++;
    await revisarReto(`${donde} reto`, leccion.reto);
    if (!leccion.extra) continue;
    cuenta.extras++;
    await revisarReto(`${donde} extra`, leccion.extra);
  }
}
await fetch('/informe', { method: 'POST', body: JSON.stringify({ fallos, cuenta }) });
