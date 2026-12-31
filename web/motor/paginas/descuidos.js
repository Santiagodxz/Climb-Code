// Explica en español lo que falla en el programa de una página. Los descuidos de
// HTML y CSS están en marcado.js.
import { parecido } from '../comun.js';
import { BucleSinFin, describirError, descuido } from '../javascript/errores.js';
import { deCss, deHtml } from './marcado.js';

export const ARCHIVO = 'programa.js';

// ------------------------------------------------------------------- errores

const CLASES = { TypeError, RangeError, ReferenceError, SyntaxError };
const CONOCIDOS = ['document', 'window', 'localStorage', 'fetch', 'location'];

/** Los errores llegan del marco como datos; aquí vuelven a ser errores. */
export function revivir({ sinFin, nombre, mensaje, pila, linea, valor }) {
  if (valor !== undefined) return valor;
  if (sinFin) return new BucleSinFin(linea);
  const e = new (CLASES[nombre] ?? Error)(mensaje);
  return Object.assign(e, { name: nombre, stack: pila });
}

export const explicarError = (error, { nodos }) => describirError(revivir(error), {
  nodos, archivo: ARCHIVO, conocidos: CONOCIDOS, mirar: (detalle, linea) => dePagina(detalle, linea, nodos, error),
});

/** Lo que solo pasa en una página. Devuelve null si el error es de JavaScript a secas. */
function dePagina(detalle, linea, nodos, error) {
  const nulo = detalle.match(/^Cannot (?:read|set) properties of null \((?:reading|setting) '(.+?)'\)/)?.[1]
    ?? detalle.match(/can't access property "(.+?)", .* is null/)?.[1];
  if (nulo) {
    const perdido = queBuscaba(nulo, linea, nodos, error.perdidos);
    if (perdido) return noEstaba(perdido, error);
  }
  for (const [patron, texto] of DE_PAGINA) {
    const m = detalle.match(patron);
    if (m) return typeof texto === 'function' ? texto(...m.slice(1)) : texto;
  }
  return null;
}

const BUSCADORES = ['querySelector', 'getElementById'];

/** La búsqueda que no encontró nada y causó el error: la de esa variable o, si no se sabe, la última. */
function queBuscaba(propiedad, linea, nodos, perdidos) {
  const usos = nodos.filter((n) => n.type === 'MemberExpression' && n.property.name === propiedad && n.loc.start.line <= linea && linea <= n.loc.end.line);
  for (const { object } of usos) {
    const origen = object.type === 'Identifier' ? nodos.find((n) => n.type === 'VariableDeclarator' && n.id.name === object.name)?.init : object;
    const buscado = origen?.type === 'CallExpression' && BUSCADORES.includes(origen.callee.property?.name) && origen.arguments[0]?.value;
    const perdido = perdidos.findLast((p) => p.buscado === buscado);
    if (perdido) return perdido;
  }
  return perdidos.at(-1);
}

function noEstaba({ metodo, buscado }, { ids, clases }) {
  const inicio = `\`${metodo}('${buscado}')\` no encontró nada en la página`;
  if (metodo === 'getElementById') {
    if (/^[#.]/.test(buscado)) return `${inicio}. \`getElementById\` recibe el id sin el signo: \`'${buscado.slice(1)}'\`.`;
    const similar = parecido(buscado, ids);
    return `${inicio}.${similar ? ` ¿Querías escribir \`${similar}\`?` : ' Revisa el id en el HTML.'}`;
  }
  const [, signo, nombre] = buscado.match(/^([#.]?)([\p{L}\w-]+)$/u) ?? [];
  if (!nombre) return `${inicio}. Compara ese selector con tu HTML.`;
  if (signo !== '#' && ids.includes(nombre)) return `${inicio}. Hay un elemento con ese id: se busca con \`#${nombre}\`.`;
  if (signo !== '.' && clases.includes(nombre)) return `${inicio}. Hay un elemento con esa clase: se busca con \`.${nombre}\`.`;
  const similar = signo && parecido(nombre, signo === '#' ? ids : clases);
  const falta = { '#': ' Ningún elemento tiene ese id.', '.': ' Ningún elemento tiene esa clase.', '': ' ¿Falta un `#` o un punto al comienzo?' }[signo];
  return `${inicio}.${similar ? ` ¿Querías escribir \`${signo}${similar}\`?` : falta}`;
}

const DE_PAGINA = [
  [/'(.+?)' is not a valid selector/, (s) => `\`${s}\` no es un selector bien escrito. Un id empieza con \`#\`, una clase con un punto, y ninguno de los dos comienza con un número.`],
  [/createElement.*\('(.+?)'\) is not a valid name|The tag name provided \('(.+?)'\)/, 'A `createElement` se le da solo el nombre de la etiqueta, sin `<` ni `>`: `createElement(\'li\')`.'],
  [/parameter 1 is not of type 'Node'/, 'Aquí va un elemento de la página, y este dato no lo es. Créalo primero con `document.createElement(...)`.'],
  [/\.(textContent|innerHTML|value|hidden|className|checked|disabled) is not a function/, (p) => `\`${p}\` no es una función: se cambia con un \`=\`, como \`elemento.${p} = ...\`.`],
  [/\.(addEventListener|setAttribute|closest|querySelector) is not a function/, (p) => `Solo los elementos de la página tienen \`${p}\`. Si el dato viene de \`querySelectorAll\`, es una lista: recórrela con \`for...of\`.`],
  [/\.(map|filter|find|some|every|reduce) is not a function/, (p) => `Este dato no tiene \`${p}\`. Si viene de \`querySelectorAll\`, conviértelo en una lista normal con \`[...elementos]\`. Si viene de \`fetch\` o de \`.json()\`, ¿falta un \`await\`?`],
  [/\.json is not a function/, '`json()` la tiene la respuesta que llega del servidor. ¿Falta un `await` antes de `fetch(...)`?'],
  [/^Cannot (?:read|set) properties of undefined \(reading '(add|remove|toggle|contains)'\)/, 'Lo que está antes de `.classList` no es un elemento. ¿Es una lista de `querySelectorAll`? Recórrela con `for...of`.'],
  [/is not valid JSON|Unexpected end of JSON input/, 'Ese texto no está escrito como JSON, así que no se puede convertir en datos.'],
  [/^Failed to fetch|NetworkError|Load failed/, 'No se pudo llegar al servidor, y ningún `catch` atrapó el problema.'],
  [/Identifier '(.+?)' has already been declared/, (n) => `El navegador ya usa el nombre \`${n}\`. Escoge otro para tu variable.`],
];

// ----------------------------------------------------------------- descuidos

/** El primer descuido que encuentra en la página, o null. */
export function descuidoDePagina({ html, css }, programa) {
  return deHtml(html, css) ?? deCss(css, html, programa) ?? (programa && (deEventos(programa) ?? deEspera(programa) ?? descuido(programa)));
}

const EVENTOS = ['click', 'dblclick', 'input', 'change', 'submit', 'reset', 'keydown', 'keyup', 'focus', 'blur', 'focusin', 'focusout', 'mouseover', 'mouseout',
  'mouseenter', 'mouseleave', 'mousemove', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'scroll', 'resize', 'load',
  'DOMContentLoaded', 'error', 'toggle', 'close', 'storage', 'online', 'offline', 'visibilitychange', 'transitionend', 'animationend'];
const DE_ELEMENTOS = ['textContent', 'innerHTML', 'classList', 'className', 'addEventListener', 'querySelector', 'querySelectorAll', 'createElement', 'getElementById',
  'preventDefault', 'disabled', 'checked', 'dataset', 'setAttribute', 'localStorage'];

function deEventos({ nodos }) {
  const suyos = new Set(nodos.filter((n) => n.type === 'Property').map((n) => n.key.name ?? n.key.value));
  for (const n of nodos) {
    const en = `En la línea ${n.loc.start.line}`;
    if (n.type === 'CallExpression' && n.callee.property?.name === 'addEventListener') {
      const [evento, funcion] = n.arguments;
      const nombre = evento?.value;
      if (typeof nombre === 'string' && !EVENTOS.includes(nombre)) {
        const similar = EVENTOS.find((e) => `on${e}` === nombre) ?? parecido(nombre, EVENTOS);
        if (similar) return `${en}, no existe el evento \`${nombre}\`. ¿Querías escribir \`${similar}\`?`;
      }
      if (evento && !funcion) return `${en}, a \`addEventListener\` le falta la función que debe ejecutar.`;
      const llamada = funcion?.type === 'CallExpression' && funcion.callee.name;
      const creada = llamada && nodos.find((x) => x.type === 'FunctionDeclaration' && x.id.name === llamada);
      if (creada && !nodos.some((x) => x.type === 'ReturnStatement' && x.argument && x.start > creada.start && x.end < creada.end)) {
        return `${en}, \`${llamada}\` se llama de una vez y no al ocurrir el evento. Pasa la función sin paréntesis: \`${llamada}\`.`;
      }
    }
    if (n.type === 'CallExpression' && n.callee.object?.property?.name === 'classList') {
      const mala = n.arguments.find((a) => typeof a.value === 'string' && a.value.startsWith('.'));
      if (mala) return `${en}, la clase va sin punto: \`'${mala.value.slice(1)}'\`. El punto solo se usa en los selectores.`;
    }
    if (n.type === 'MemberExpression' && !n.computed && !DE_ELEMENTOS.includes(n.property.name) && !suyos.has(n.property.name)) {
      const similar = n.property.name.length > 5 && parecido(n.property.name, DE_ELEMENTOS);
      if (similar) return `${en} dice \`${n.property.name}\`. ¿Querías escribir \`${similar}\`?`;
    }
  }
  return null;
}

/** fetch(...) y .json() entregan una promesa: sin await, los datos todavía no están. */
export function deEspera({ nodos }) {
  const atendidas = new Set();
  for (const n of nodos) {
    if (n.type === 'AwaitExpression' || n.type === 'ReturnStatement') atendidas.add(n.argument);
    if (n.type === 'ArrowFunctionExpression') atendidas.add(n.body);
    if (n.type === 'MemberExpression' && ['then', 'catch'].includes(n.property.name)) atendidas.add(n.object);
    if (n.type === 'ArrayExpression') n.elements.forEach((e) => atendidas.add(e));
  }
  for (const n of nodos) {
    const nombre = n.type === 'CallExpression' && (n.callee.name === 'fetch' ? 'fetch(...)' : n.callee.property?.name === 'json' && '.json()');
    if (nombre && !atendidas.has(n)) return `En la línea ${n.loc.start.line} falta un \`await\` antes de \`${nombre}\`: sin él, el programa sigue sin esperar los datos.`;
  }
  return null;
}
