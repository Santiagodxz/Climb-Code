// Revisa las lecciones de React. Todas son páginas, así que trabaja en el documento.
import { preparar, probarPagina } from '/motor/paginas/paginas.js';
import { leerPasos } from '/motor/paginas/pasos.js';
import { leerJsx } from '/motor/react/compilar.js';
import { leFaltaAlgo, paginaDeReact } from '/js/preguntas.js';
import { exigir, informe, ordenes, revisarOpciones } from './comun.js';
import { descuido, leido, revisarCursoDePaginas, revisarDibujos, revisarPaginaDeTeoria } from './paginas.js';

const { cuenta } = informe;

const comoEnLeccion = (e) => `${e.tipo}${e.linea ? `, línea ${e.linea}` : ''}: ${e.detalle}`;

/** Un trozo de JSX que solo se lee: un programa, unas etiquetas o unos atributos. */
function seEntiende(codigo) {
  return [codigo, `<>${codigo}</>`, `<p ${codigo} />`].some((intento) => {
    try { leerJsx(intento, { ecmaVersion: 'latest' }); return true; } catch { return false; }
  });
}

/** Los trozos deben estar bien escritos. Los marcados con `error` son archivos App.jsx enteros que deben dar el mensaje que sigue. */
async function revisarBloque(donde, b, siguiente) {
  if (b.tipo === 'pagina') return revisarPaginaDeTeoria(donde, b);
  if (b.tipo !== 'codigo') return null;
  if (b.marca !== 'error') return exigir(b.lenguaje !== 'jsx' || seEntiende(b.codigo), donde, `el código no se entiende:\n${b.codigo}`);
  cuenta.ejemplos++;
  const { fallo } = await probarPagina({ 'App.jsx': b.codigo }, []);
  const real = fallo?.error ? comoEnLeccion(fallo.error) : 'ninguno';
  exigir(siguiente?.tipo === 'error', donde, `falta el mensaje del ejemplo que falla: ${real}`);
  return exigir(siguiente?.tipo === 'error' && real.startsWith(siguiente.contenido.trim()), donde, `mensaje de error distinto: ${real}`);
}

/** Si la página cumple los pasos de la pregunta sin que React avise nada. */
async function cumple(p, falta) {
  const pagina = paginaDeReact(p, falta);
  const { fallo, avisos } = await probarPagina(pagina, leerPasos(p.pasos ?? ''), { archivos: p.archivos });
  return !fallo && !avisos.length && !descuido(pagina);
}

/** La línea donde algo falla o donde React avisa. */
async function lineaDelProblema(p) {
  const { fallo, avisos } = await probarPagina(paginaDeReact(p), leerPasos(p.pasos ?? ''), { archivos: p.archivos });
  return String(fallo?.error?.linea ?? avisos[0]?.linea);
}

const leidoEn = (p) => (p.mide === 'linea' ? lineaDelProblema(p) : leido(p, null, paginaDeReact(p)));

/**
 * Una pregunta de opciones se comprueba de una de estas formas:
 * - `vista`: solo la correcta se ve como la correcta.
 * - `codigo` con `___`: solo con la correcta la página cumple `pasos`.
 * - `comprobar`: solo la correcta es lo que se lee en `en`.
 * Si nada de eso va, al menos la página de la pregunta debe funcionar, o fallar si dice `falla`.
 */
async function revisarOpcion(donde, p) {
  revisarOpciones(donde, p);
  if (p.vista) await revisarDibujos(donde, p);
  else if (leFaltaAlgo(p)) {
    exigir(p.pasos, donde, 'faltan los pasos que comprueban la opción correcta');
    const sirven = await Promise.all(p.opciones.map((opcion) => cumple(p, opcion)));
    sirven.forEach((si, i) => exigir(si === (i === p.correcta), donde, `con «${p.opciones[i]}» la página ${si ? 'también cumple los pasos' : 'no cumple los pasos'}`));
  } else if (p.comprobar) {
    const real = await leidoEn(p);
    p.opciones.forEach((opcion, i) => exigir((opcion === real) === (i === p.correcta), donde, `se lee «${real}»`));
  } else if (p.codigo) exigir((await cumple(p)) === !p.falla, donde, `la página de la pregunta ${p.falla ? 'debería fallar' : 'falla'}`);
}

async function revisarPregunta(donde, p) {
  cuenta.preguntas++;
  exigir(p.explica, donde, 'falta la explicación');
  exigir(!p.codigo || p.codigo.includes('export default'), donde, '`codigo` debe ser un archivo App.jsx entero');
  if (p.tipo === 'opcion') return revisarOpcion(donde, p);
  if (p.tipo === 'escribe') {
    if (p.mide === 'completa') return exigir(p.pasos && leFaltaAlgo(p) && await cumple(p, p.respuesta), donde, 'con la respuesta, la página no cumple los pasos');
    const real = await leidoEn(p);
    return exigir(real === p.respuesta, donde, `la respuesta no coincide con ${JSON.stringify(real)}`);
  }
  if (p.tipo !== 'ordena') return exigir(false, donde, `tipo de pregunta desconocido: ${p.tipo}`);
  exigir(p.lineas.length <= 6, donde, 'son demasiadas líneas para ordenar'); // con más, revisar todos los órdenes tarda demasiado
  const da = (lineas) => cumple(p, lineas.join('\n'));
  exigir(p.pasos && await da(p.lineas), donde, 'el orden correcto no da el resultado');
  exigir(new Set(p.lineas).size === p.lineas.length, donde, 'líneas repetidas');
  for (const orden of ordenes(p.lineas)) {
    if (orden.every((l, i) => l === p.lineas[i]) || !(await da(orden))) continue;
    return exigir(false, donde, `otro orden también da el resultado:\n${orden.join('\n')}`);
  }
  return null;
}

/** `cuales` elige los capítulos. */
export async function revisarReact(cuales) {
  await preparar({ conReact: true });
  await revisarCursoDePaginas('react', cuales, { revisarBloque, revisarPregunta });
}
