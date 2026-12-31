// Las páginas de React: sus archivos, sus errores y lo que necesita el marco para
// mostrarlas. Ofrece a ../paginas/paginas.js lo mismo que ella hace con las demás.
import { parecido } from '../comun.js';
import { ayudantes } from '../javascript/calificador.js';
import { describirError } from '../javascript/errores.js';
import { revivir } from '../paginas/descuidos.js';
import { deCss } from '../paginas/marcado.js';
import { ESTILOS, PRINCIPAL, convertir, esEtiqueta, esPrograma, leerArchivo, nombreJsx, nombresQueEntrega, resolver } from './compilar.js';
import { descuidoDeReact } from './descuidos.js';
import { unir } from './unir.js';
import { DE_REACT, OTROS_DE_REACT, deReact, describirSintaxisJsx, explicarAviso, loDiceReact } from './errores.js';

const VERSION = '19.3.1';
// Cada módulo con el archivo donde está. El orden no importa: se piden unos a otros.
const MODULOS = {
  react: 'react@V/cjs/react.development.js',
  'react/jsx-runtime': 'react@V/cjs/react-jsx-runtime.development.js',
  'react-dom': 'react-dom@V/cjs/react-dom.development.js',
  'react-dom/client': 'react-dom@V/cjs/react-dom-client.development.js',
  scheduler: 'scheduler@0.28.0/cjs/scheduler.development.js',
};
const DE_LA_PAGINA = ['react', 'react-dom']; // los que se pueden traer con un import

/** React entero, como texto: cada módulo es una función que el marco llama cuando lo necesita. */
export async function textoDeReact() {
  const partes = await Promise.all(Object.entries(MODULOS).map(async ([nombre, ruta]) => {
    const respuesta = await fetch(`https://cdn.jsdelivr.net/npm/${ruta.replace('V', VERSION)}`);
    if (!respuesta.ok) throw new Error(`No se encontró ${nombre}`);
    return `${JSON.stringify(nombre)}: function (module, exports, require, console, setImmediate, process) {\n${await respuesta.text()}\n}`;
  }));
  return `const REACT = {\n${partes.join(',\n')}\n};`;
}

// ----------------------------------------------------------- leer los archivos

const problema = (archivo, linea, detalle, explicacion) => ({ tipo: 'SyntaxError', archivo, linea, detalle, explicacion, de: 'El compilador' });

/** Revisa que cada import encuentre lo que busca. */
function deImport(archivo, programas, nombres) {
  for (const n of programas[archivo].arbol.body) {
    if (n.type !== 'ImportDeclaration') continue;
    const { value: ruta } = n.source;
    const linea = n.loc.start.line;
    if (ruta in MODULOS || DE_LA_PAGINA.includes(ruta)) {
      if (ruta !== 'react') continue;
      const mal = n.specifiers.find((s) => s.type === 'ImportSpecifier' && ![...DE_REACT, ...OTROS_DE_REACT].includes(s.imported.name))?.imported.name;
      const similar = mal && parecido(mal, DE_REACT);
      if (mal) return problema(archivo, linea, `The requested module 'react' does not provide an export named '${mal}'`, `React no tiene \`${mal}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`);
      continue;
    }
    const cual = resolver(ruta, nombres);
    if (!cual) {
      const detalle = `Failed to resolve import "${ruta}" from "${archivo}". Does the file exist?`;
      if (!/^\.{1,2}\//.test(ruta)) {
        const propio = nombres.find((x) => x === ruta || x.replace(/\.jsx?$/, '') === ruta);
        return problema(archivo, linea, detalle, propio ? `Para traer un archivo tuyo, la ruta empieza con \`./\`: \`'./${propio}'\`.` : `No está instalado ningún módulo \`${ruta}\`. En estas lecciones se usa \`'react'\`.`);
      }
      const similar = parecido(ruta.replace(/^\.\//, '').replace(/\.jsx?$/, ''), nombres.map((x) => x.replace(/\.jsx?$/, '')));
      const otro = similar && nombres.find((x) => x.replace(/\.jsx?$/, '') === similar);
      return problema(archivo, linea, detalle, `No existe el archivo \`${ruta}\`.${otro ? ` ¿Querías escribir \`./${otro}\`?` : ''}`);
    }
    if (!esPrograma(cual)) continue;
    const entrega = nombresQueEntrega(programas[cual]);
    for (const s of n.specifiers) {
      const pide = s.type === 'ImportDefaultSpecifier' ? 'default' : s.imported?.name;
      if (!pide || entrega.includes(pide)) continue;
      const detalle = `The requested module '${ruta}' does not provide an export named '${pide}'`;
      if (pide === 'default') {
        return problema(archivo, linea, detalle, entrega.includes(s.local.name)
          ? `\`${cual}\` entrega \`${s.local.name}\` con \`export\`, sin \`default\`, así que se trae entre llaves: \`import { ${s.local.name} } from '${ruta}';\`.`
          : `\`${cual}\` no tiene ningún \`export default\`. Escríbelo antes de \`function\` en ese archivo.`);
      }
      const similar = parecido(pide, entrega);
      return problema(archivo, linea, detalle, entrega.includes('default') && !similar
        ? `\`${cual}\` entrega su componente con \`export default\`, así que se trae sin llaves: \`import ${pide} from '${ruta}';\`.`
        : `\`${cual}\` no entrega nada llamado \`${pide}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ` Allá debe decir \`export\` antes de crearlo.`}`);
    }
  }
  return null;
}

/** Lee todos los archivos. Trae el primer error, si hay, o lo que se le envía al marco. */
export function leer(pagina) {
  const nombres = Object.keys(pagina);
  const programas = {};
  const fallar = (error) => ({ programas, error, paraElMarco: { css: '', modulos: [] } });
  for (const nombre of nombres.filter(esPrograma)) {
    try {
      programas[nombre] = leerArchivo(pagina[nombre]);
    } catch (e) {
      return fallar({ archivo: nombre, ...describirSintaxisJsx(e, pagina[nombre]) });
    }
  }
  for (const nombre of Object.keys(programas)) {
    const error = deImport(nombre, programas, nombres);
    if (error) return fallar(error);
  }
  if (!nombresQueEntrega(programas[PRINCIPAL]).includes('default')) {
    return fallar(problema(PRINCIPAL, null, `The requested module './${PRINCIPAL}' does not provide an export named 'default'`, `\`${PRINCIPAL}\` debe entregar un componente: escribe \`export default\` antes de \`function App()\`.`));
  }
  return { programas, error: null, paraElMarco: { css: pagina[ESTILOS] ?? '', modulos: Object.entries(programas).map(([nombre, p]) => convertir(nombre, p)) } };
}

/** La página en un solo archivo: lo que va en la cabeza y el programa. Es null si algo está mal escrito. */
export function enUnPrograma(pagina) {
  const { programas, error } = leer(pagina);
  return error ? null : unir(programas, VERSION);
}

// ------------------------------------------------------------ errores y avisos

/** El primer archivo de quien aprende que aparece en una pila: { archivo, linea }. */
function lugarEn(pila, programas) {
  const nombres = Object.keys(programas).map((n) => n.replace('.', '\\.')).join('|');
  const [, archivo, linea] = String(pila).match(new RegExp(`(?<![\\w-])(${nombres}):(\\d+)`)) ?? [];
  return archivo ? { archivo, linea: Number(linea) } : null;
}

export function explicarError(error, { programas }) {
  const lugar = lugarEn(`${error.pila ?? ''}\n${error.lugar ?? ''}`, programas) ?? { archivo: PRINCIPAL, linea: null };
  const { nodos } = programas[lugar.archivo];
  const vivo = revivir({ ...error, pila: `${error.pila ?? ''}\n${error.lugar ?? ''}` });
  const r = describirError(vivo, {
    nodos, archivo: lugar.archivo, conocidos: DE_REACT,
    mirar: (detalle) => deReact(detalle, lugar.linea, nodos, Object.keys(programas)),
  });
  const detalle = r.detalle.split('\n')[0].replace(/ If you meant to render a collection.*$| This could happen for one.*$/, '');
  return { ...r, detalle, linea: r.linea ?? lugar.linea, archivo: lugar.archivo, ...(loDiceReact(detalle) && { de: 'React' }) };
}

export const explicarAvisoEn = ({ texto, pila }, { programas }) => ({ ...explicarAviso(texto), ...lugarEn(pila, programas) });

/** Las etiquetas que usa la página, sueltas: no dice cuál va dentro de cuál, pero basta para saber qué clases existen. */
const boceto = (nodos) => nodos.filter((n) => n.type === 'JSXOpeningElement' && esEtiqueta(nombreJsx(n.name))).map((n) => {
  const clase = n.attributes.find((a) => a.name?.name === 'className')?.value?.value;
  return `<${nombreJsx(n.name)}${clase ? ` class="${clase}"` : ''}>`;
}).join('');

const todosLosNodos = (programas) => Object.values(programas).flatMap((p) => p.nodos);

export function descuidoDe(pagina, { programas, error }) {
  if (error) return null;
  const nodos = todosLosNodos(programas);
  return descuidoDeReact(programas) ?? (pagina[ESTILOS] ? deCss(pagina[ESTILOS], boceto(nodos), { nodos }, { conPadres: false }) : null);
}

/** Nombres para el campo `codigo` de cada revisión, sobre todos los archivos a la vez. */
export function ayudantesDe(pagina, { programas }) {
  const nodos = todosLosNodos(programas);
  const deJsx = nodos.filter((n) => n.type === 'JSXOpeningElement');
  return {
    ...ayudantes({ codigo: Object.values(programas).map((p) => p.codigo).join('\n'), nodos, comentarios: Object.values(programas).flatMap((p) => p.comentarios) }, () => undefined),
    /** Cuántas veces aparece una etiqueta o un componente en el código. */
    etiquetas: (nombre) => deJsx.filter((n) => nombreJsx(n.name) === nombre).length,
    /** Si algún elemento con ese nombre tiene ese atributo. */
    pasa: (nombre, prop) => deJsx.some((n) => nombreJsx(n.name) === nombre && n.attributes.some((a) => a.name && nombreJsx(a.name) === prop)),
    /** Los componentes que se crean en un archivo, o en todos. */
    crea: (nombre, archivo) => Object.entries(programas).some(([a, p]) => (!archivo || a === archivo) && p.nodos.some((n) => (n.type === 'FunctionDeclaration' || n.type === 'VariableDeclarator' || n.type === 'ClassDeclaration') && n.id?.name === nombre)),
    archivo: (nombre) => pagina[nombre] ?? '',
  };
}
