// Revisa las lecciones de HTML y CSS. Todas son páginas, así que trabaja en el documento.
import { leerBloques } from '/js/bloques.js';
import { cargarCurso, exigir, informe, ordenes, revisarOpciones } from './comun.js';
import { descuido, leido, revisarDibujos, revisarPaginaDeTeoria, revisarRetoDePagina } from './paginas.js';

const { cuenta } = informe;

/** A quiénes alcanza un selector, como números de orden. Uno mal escrito no alcanza a nadie. */
function alcanzados(html, selector) {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const todos = [...documento.querySelectorAll('*')];
  try {
    return [...documento.querySelectorAll(selector)].map((el) => todos.indexOf(el)).join();
  } catch {
    return 'nadie';
  }
}

/**
 * Una pregunta de opciones se comprueba de una de estas formas:
 * - `vista`: solo la correcta se ve como la correcta.
 * - `alcanza`: solo la correcta elige a los mismos que ese selector.
 * - `propiedad`: solo la correcta es lo que vale esa propiedad en `en`.
 * - `comprobar`: solo la correcta es lo que se lee en `en`.
 */
async function revisarOpcion(donde, p) {
  revisarOpciones(donde, p);
  const laCorrecta = async (vale, queDice) => {
    for (const [i, opcion] of p.opciones.entries()) exigir((await vale(opcion.replace(/^`(.*)`$/, '$1'))) === (i === p.correcta), donde, `${queDice}: «${opcion}» ${i === p.correcta ? 'no lo es' : 'también lo es'}`);
  };
  if (p.vista) await revisarDibujos(donde, p);
  if (p.alcanza) await laCorrecta((opcion) => alcanzados(p.html, opcion) === alcanzados(p.html, p.alcanza), 'la correcta debe ser el único selector que sirve');
  if (p.propiedad) await laCorrecta(async (opcion) => (await leido({ ...p, pasos: `${p.pasos ?? ''}\n${p.en} tiene el estilo ${p.propiedad} "${opcion}"` })) !== null, 'la correcta debe ser el único valor');
  if (p.comprobar) {
    const real = await leido(p);
    await laCorrecta((opcion) => opcion === real, `se lee «${real}»`);
  }
}

async function revisarPregunta(donde, p) {
  cuenta.preguntas++;
  exigir(p.explica, donde, 'falta la explicación');
  if (p.tipo === 'opcion') await revisarOpcion(donde, p);
  else if (p.tipo === 'escribe') {
    const real = await leido(p);
    exigir(real === p.respuesta, donde, `la respuesta no coincide con ${JSON.stringify(real)}`);
  } else if (p.tipo === 'ordena') {
    const parte = p.lenguaje ?? 'html';
    const da = async (lineas) => {
      const suya = { [parte]: lineas.join('\n') };
      return !descuido({ html: p.html, css: p.css, ...suya }) && (await leido(p, suya)) !== null;
    };
    exigir(p.pasos && await da(p.lineas), donde, 'el orden correcto no da el resultado');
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
  await revisarRetoDePagina(donde, reto);
}

function* tareas(capitulo, leccion) {
  const donde = `${capitulo.id}/${leccion.id}`;
  cuenta.lecciones++;
  for (const b of leerBloques(leccion.teoria)) {
    exigir(['texto', 'pagina', 'codigo'].includes(b.tipo), donde, `bloque desconocido «${b.tipo}»`);
    if (b.tipo === 'pagina') yield () => revisarPaginaDeTeoria(donde, b, { envios: true });
  }
  for (const [i, p] of leccion.preguntas.entries()) yield () => revisarPregunta(`${donde} pregunta ${i + 1}`, p);
  cuenta.retos++;
  yield () => revisarReto(`${donde} reto`, leccion.reto);
  if (!leccion.extra) return;
  cuenta.extras++;
  yield () => revisarReto(`${donde} extra`, leccion.extra);
}

/** Las páginas no se estorban, así que se revisan varias a la vez. `cuales` elige los capítulos. */
export async function revisarHtml(cuales = () => true) {
  const { capitulos } = await cargarCurso('html');
  const cola = capitulos.filter(cuales).flatMap((c) => c.lecciones.flatMap((l) => [...tareas(c, l)]));
  const trabajar = async () => { for (let t; (t = cola.shift());) await t(); };
  await Promise.all(Array.from({ length: 12 }, trabajar));
}
