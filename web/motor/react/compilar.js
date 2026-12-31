// Lee los archivos de una página de React y los convierte en JavaScript que el
// navegador entiende. Cada línea queda en su lugar, para que los errores digan
// la del archivo que escribió quien aprende.
import { Parser } from 'https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.mjs';
import { analizar, aplicar, avisosDeBucles } from '../javascript/calificador.js';

export const PRINCIPAL = 'App.jsx';
export const ESTILOS = 'estilos.css';
export const esPrograma = (nombre) => /\.jsx?$/.test(nombre);

/** acorn-jsx está escrito como un módulo de Node: se le da el `require` que espera. */
async function cargarLector() {
  const traer = async (archivo, pedir) => {
    const respuesta = await fetch(`https://cdn.jsdelivr.net/npm/acorn-jsx@5.3.2/${archivo}`);
    if (!respuesta.ok) throw new Error(`No se encontró ${archivo}`);
    const modulo = { exports: {} };
    new Function('module', 'exports', 'require', await respuesta.text())(modulo, modulo.exports, pedir);
    return modulo.exports;
  };
  const entidades = await traer('xhtml.js');
  return Parser.extend((await traer('index.js', () => entidades))());
}
const Lector = await cargarLector();

export const leerJsx = (codigo, opciones) => Lector.parse(codigo, { ...opciones, sourceType: 'module' });
/** Las piezas de un programa, una por una, aunque esté a medias. */
export const piezasDe = (codigo, opciones) => Lector.tokenizer(codigo, { ...opciones, sourceType: 'module' });

// ----------------------------------------------------------- de JSX a JavaScript

/** El nombre de una etiqueta o un atributo: 'li', 'Tarjeta', 'Tema.Provider', 'aria-label'. */
export const nombreJsx = (n) => ({
  JSXIdentifier: () => n.name,
  JSXMemberExpression: () => `${nombreJsx(n.object)}.${n.property.name}`,
  JSXNamespacedName: () => `${n.namespace.name}:${n.name.name}`,
})[n.type]();

/** Las etiquetas de la página empiezan con minúscula. Las demás son componentes. */
export const esEtiqueta = (nombre) => /^[a-z][^.]*$/.test(nombre);

/** El texto entre etiquetas, como lo entiende React: los saltos de línea y el margen no cuentan. */
export function textoLimpio(texto) {
  const lineas = texto.split(/\r\n|\n|\r/).map((l) => l.replace(/\t/g, ' '));
  const ultima = lineas.findLastIndex((l) => /[^ ]/.test(l));
  return lineas.map((l, i) => {
    let t = l;
    if (i > 0) t = t.replace(/^ +/, '');
    if (i < lineas.length - 1) t = t.replace(/ +$/, '');
    return t && i !== ultima && t.trim() ? `${t} ` : t;
  }).join('');
}

const vale = (n) => (n.type === 'JSXText' ? textoLimpio(n.value) !== '' : n.expression?.type !== 'JSXEmptyExpression');

function cambiosDeJsx({ codigo, nodos }) {
  const cambios = [];
  /** Cambia un trozo y conserva sus saltos de línea. */
  const poner = (desde, hasta, texto) => cambios.push([desde, hasta, texto + codigo.slice(desde, hasta).replace(/[^\n]/g, '')]);
  /** Deja lo que hay entre las llaves, con algo antes y algo después. */
  const abrir = (contenedor, antes, despues) => {
    poner(contenedor.start, contenedor.expression.start, antes);
    poner(contenedor.expression.end, contenedor.end, despues);
  };

  function atributo(a) {
    if (a.type === 'JSXSpreadAttribute') {
      poner(a.start, a.argument.start, '...(');
      poner(a.argument.end, a.end, '),');
      return;
    }
    const nombre = JSON.stringify(nombreJsx(a.name));
    if (!a.value) poner(a.start, a.end, `${nombre}: true,`);
    else if (a.value.type === 'Literal') poner(a.start, a.end, `${nombre}: ${JSON.stringify(a.value.value)},`);
    else if (a.value.type === 'JSXExpressionContainer') {
      poner(a.start, a.value.expression.start, `${nombre}: (`);
      poner(a.value.expression.end, a.end, '),');
    } else {
      poner(a.start, a.value.start, `${nombre}: `);
      poner(a.end, a.end, ',');
    }
  }

  for (const n of nodos) {
    if (n.type !== 'JSXElement' && n.type !== 'JSXFragment') continue;
    const abre = n.openingElement ?? n.openingFragment;
    const cierra = n.closingElement ?? n.closingFragment;
    const nombre = abre.name && nombreJsx(abre.name);
    const tipo = !nombre ? '__Fragmento' : esEtiqueta(nombre) ? JSON.stringify(nombre) : nombre;
    poner(abre.start, abre.name?.end ?? abre.start + 1, `__jsx(${tipo}, {`);
    abre.attributes?.forEach(atributo);
    const hijos = n.children.filter(vale);
    const finDeApertura = abre.selfClosing ? codigo.lastIndexOf('/', abre.end - 1) : abre.end - 1;
    const lista = hijos.length > 1;
    poner(finDeApertura, abre.end, `${hijos.length ? `"children": ${lista ? '[' : ''}` : ''}${cierra ? '' : '})'}`);
    for (const h of n.children) {
      if (!vale(h)) poner(h.start, h.end, '');
      else if (h.type === 'JSXText') poner(h.start, h.end, `${JSON.stringify(textoLimpio(h.value))},`);
      else if (h.type === 'JSXExpressionContainer') abrir(h, '(', '),');
      else poner(h.end, h.end, ',');
    }
    if (cierra) poner(cierra.start, cierra.end, lista ? ']}, true)' : '})');
  }
  return cambios;
}

// -------------------------------------------------------------- import y export

const quitar = (codigo, desde, hasta) => [desde, hasta, codigo.slice(desde, hasta).replace(/[^\n]/g, '')];

/** Los import y los export son de los módulos. En la página de práctica los hacen `__traer` y `__entrega`. */
function cambiosDeModulos({ codigo, arbol, nodos }) {
  const cambios = [];
  const entregas = []; // lo que el archivo ofrece a los demás: [nombre, qué es]
  for (const n of arbol.body) {
    if (n.type === 'ImportDeclaration') {
      const origen = `__traer(${JSON.stringify(n.source.value)})`;
      const todo = n.specifiers.find((s) => s.type === 'ImportNamespaceSpecifier');
      const nombres = n.specifiers.filter((s) => s !== todo).map((s) => `${s.type === 'ImportDefaultSpecifier' ? 'default' : s.imported.name}: ${s.local.name}`);
      const [, , saltos] = quitar(codigo, n.start, n.end);
      cambios.push([n.start, n.end, `${nombres.length ? `const { ${nombres.join(', ')} } = ${origen};` : ''}${todo ? `const ${todo.local.name} = ${origen};` : ''}${n.specifiers.length ? '' : `${origen};`}${saltos}`]);
    } else if (n.type === 'ExportDefaultDeclaration') {
      const { declaration: d } = n;
      if (d.id) {
        cambios.push(quitar(codigo, n.start, d.start));
        entregas.push(['default', d.id.name]);
      } else cambios.push([n.start, d.start, `__entrega.default = ${quitar(codigo, n.start, d.start)[2]}`]);
    } else if (n.type === 'ExportNamedDeclaration') {
      const { declaration: d } = n;
      if (d) {
        cambios.push(quitar(codigo, n.start, d.start));
        for (const nombre of d.id ? [d.id.name] : d.declarations.map((x) => x.id.name)) entregas.push([nombre, nombre]);
      } else {
        cambios.push(quitar(codigo, n.start, n.end));
        for (const s of n.specifiers) entregas.push([s.exported.name, s.local.name]);
      }
    }
  }
  for (const n of nodos) if (n.type === 'ImportExpression') cambios.push([n.start, n.source.start, `__traerLuego(${quitar(codigo, n.start, n.source.start)[2]}`]);
  return { cambios, entregas };
}

/** Los nombres que ofrece un archivo. */
export const nombresQueEntrega = ({ arbol }) => arbol.body.flatMap((n) => {
  if (n.type === 'ExportDefaultDeclaration') return ['default'];
  if (n.type !== 'ExportNamedDeclaration') return [];
  if (n.declaration) return n.declaration.id ? [n.declaration.id.name] : n.declaration.declarations.map((x) => x.id.name);
  return n.specifiers.map((s) => s.exported.name);
});

/** Lee un archivo. Falla si está mal escrito. */
export const leerArchivo = (codigo) => analizar(codigo, undefined, leerJsx);

/** El archivo ya convertido, listo para el marco. */
export function convertir(nombre, programa) {
  const { cambios, entregas } = cambiosDeModulos(programa);
  const cuerpo = aplicar(programa.codigo, [...cambiosDeJsx(programa), ...cambios, ...avisosDeBucles(programa)]);
  return `__modulo(${JSON.stringify(nombre)}, function (__traer, __traerLuego, __entrega, __jsx, __Fragmento) { 'use strict'; ${cuerpo}\n`
    + `;${entregas.map(([fuera, dentro]) => `__entrega.${fuera} = ${dentro};`).join('')}\n});\n//# sourceURL=${nombre}`;
}

/** El archivo al que se refiere un import: './Tarjeta' y './Tarjeta.jsx' son el mismo. */
export function resolver(ruta, nombres) {
  if (!ruta.startsWith('./')) return null;
  const base = ruta.slice(2);
  return [base, `${base}.jsx`, `${base}.js`].find((n) => nombres.includes(n)) ?? null;
}
