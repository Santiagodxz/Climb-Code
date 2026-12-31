// Revisa las páginas web de las lecciones, en los cursos de JavaScript, de HTML y de React.
// Trabaja en el documento, porque necesita la pantalla.
import { calificarPagina, descuidoEn, probarPagina } from '/motor/paginas/paginas.js';
import { leerPasos } from '/motor/paginas/pasos.js';
import { leerBloques } from '/js/bloques.js';
import { paginaDeOpcion } from '/js/preguntas.js';
import { cargarCurso, exigir, informe } from './comun.js';

/** El aviso que recibiría esa página, o null. */
export const descuido = descuidoEn;

const contarFallo = ({ paso, error, ...resto }) => `paso ${paso + 1}, ${JSON.stringify(error ?? resto)}`;

export async function revisarPaginaDeTeoria(donde, { pagina, pasos, archivos, marca }, { envios = false } = {}) {
  informe.cuenta.ejemplos++;
  const leidos = leerPasos(pasos);
  const { fallo, avisos } = await probarPagina(pagina, leidos, { archivos, envios });
  const codigo = Object.values(pagina).join('\n');
  exigir(!fallo, donde, `la página falla en el ${fallo && contarFallo(fallo)}\n${codigo}`);
  if (leidos.some((x) => x.tipo === 'avisa')) return; // la página está mal a propósito
  const aviso = descuido(pagina) ?? avisos[0]?.detalle;
  if (marca === 'aviso') exigir(aviso, donde, `la página debería recibir un aviso\n${codigo}`);
  else exigir(!aviso, donde, `la página recibe un aviso: ${aviso}\n${codigo}`);
}

/** Lo que se lee en la página de una pregunta después de sus pasos, o null si falla. */
export async function leido(p, partes, pagina = { html: p.html, css: p.css, js: p.codigo, ...partes }) {
  const { fallo, texto } = await probarPagina(pagina, leerPasos(p.pasos ?? ''), { archivos: p.archivos, envios: !p.codigo, leer: p.en && { en: p.en, mide: p.mide } });
  return fallo ? null : texto;
}

/** En una pregunta con dibujos, solo la opción correcta debe verse como la correcta. */
export async function revisarDibujos(donde, p) {
  const vistas = await Promise.all(p.opciones.map((_, i) => probarPagina(paginaDeOpcion(p, i), [], { leer: { mide: 'retrato' } })));
  const textos = vistas.map((v) => v.texto);
  exigir(textos.every((t, i) => i === p.correcta || t !== textos[p.correcta]), donde, 'una opción equivocada se ve igual que la correcta');
  exigir(p.vista !== 'opciones' || new Set(textos).size === textos.length, donde, 'dos dibujos se ven iguales');
}

export async function revisarRetoDePagina(donde, reto) {
  const solucion = { ...reto.inicial, ...reto.solucion };
  const conSolucion = await calificarPagina(solucion, reto);
  exigir(conSolucion.ok, donde, `la solución no pasa: ${JSON.stringify(conSolucion)}`);
  exigir(!conSolucion.aviso, donde, `la solución recibe un aviso: ${conSolucion.aviso}`);
  exigir(!conSolucion.avisoDeReact, donde, `React avisa algo de la solución: ${conSolucion.avisoDeReact?.detalle}`);
  exigir(!(await calificarPagina(reto.inicial, reto)).ok, donde, 'el código inicial ya pasa las pruebas');
  exigir(reto.pruebas.every((p) => p.texto && p.pasos), donde, 'a una prueba le falta el texto o los pasos');
  exigir(Object.keys(reto.solucion).every((parte) => parte in reto.inicial), donde, 'la solución cambia un archivo que no está en el código inicial');
}

// ------------------------------------------------- cursos en que todo son páginas

async function revisarReto(donde, reto) {
  informe.cuenta.pruebas += reto.pruebas.length;
  exigir(reto.pruebas.length && reto.pistas.length, donde, 'faltan pruebas o pistas');
  await revisarRetoDePagina(donde, reto);
}

function* tareas(capitulo, leccion, { revisarBloque, revisarPregunta }) {
  const donde = `${capitulo.id}/${leccion.id}`;
  informe.cuenta.lecciones++;
  const bloques = leerBloques(leccion.teoria);
  for (const [i, b] of bloques.entries()) {
    exigir(['texto', 'pagina', 'codigo', 'error', 'archivo'].includes(b.tipo), donde, `bloque desconocido «${b.tipo}»`);
    yield () => revisarBloque(donde, b, bloques[i + 1]);
  }
  for (const [i, p] of leccion.preguntas.entries()) yield () => revisarPregunta(`${donde} pregunta ${i + 1}`, p);
  informe.cuenta.retos++;
  yield () => revisarReto(`${donde} reto`, leccion.reto);
  if (!leccion.extra) return;
  informe.cuenta.extras++;
  yield () => revisarReto(`${donde} extra`, leccion.extra);
}

/** Las páginas no se estorban, así que se revisan varias a la vez. `cuales` elige los capítulos. */
export async function revisarCursoDePaginas(curso, cuales, comoRevisar) {
  const { capitulos } = await cargarCurso(curso);
  const cola = capitulos.filter(cuales).flatMap((c) => c.lecciones.flatMap((l) => [...tareas(c, l, comoRevisar)]));
  const trabajar = async () => { for (let t; (t = cola.shift());) await t(); };
  await Promise.all(Array.from({ length: 12 }, trabajar));
}
