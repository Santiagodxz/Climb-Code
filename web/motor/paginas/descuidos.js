// Explica en español lo que falla en una página: los errores de su programa y
// los descuidos de HTML y CSS, que el navegador perdona sin decir nada.
import { parecido } from '../comun.js';
import { BucleSinFin, describirError, descuido } from '../javascript/errores.js';

export const ARCHIVO = 'programa.js';

// ------------------------------------------------------------------- errores

const CLASES = { TypeError, RangeError, ReferenceError, SyntaxError };
const CONOCIDOS = ['document', 'window', 'localStorage', 'fetch', 'location'];

/** Los errores llegan del marco como datos; aquí vuelven a ser errores. */
function revivir({ sinFin, nombre, mensaje, pila, linea, valor }) {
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
  return deHtml(html) ?? deCss(css) ?? (programa && (deEventos(programa) ?? deEspera(programa) ?? descuido(programa)));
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
function deEspera({ nodos }) {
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

// ---------------------------------------------------------------------- HTML

const SIN_CIERRE = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ETIQUETAS = ['a', 'abbr', 'address', 'article', 'aside', 'audio', 'b', 'blockquote', 'body', 'button', 'canvas', 'caption', 'cite', 'code', 'data', 'datalist',
  'dd', 'del', 'details', 'dialog', 'div', 'dl', 'dt', 'em', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header',
  'html', 'i', 'iframe', 'ins', 'kbd', 'label', 'legend', 'li', 'main', 'map', 'mark', 'menu', 'meter', 'nav', 'ol', 'optgroup', 'option', 'output', 'p', 'picture',
  'pre', 'progress', 'q', 's', 'samp', 'script', 'search', 'section', 'select', 'small', 'span', 'strong', 'style', 'sub', 'summary', 'sup', 'svg', 'table', 'tbody',
  'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'time', 'title', 'tr', 'u', 'ul', 'var', 'video', ...SIN_CIERRE];

const sinTexto = (codigo, patron) => codigo.replace(patron, (t) => t.replace(/[^\n]/g, ' '));
const lineaEn = (codigo, donde) => codigo.slice(0, donde).split('\n').length;

function deHtml(codigo) {
  const html = sinTexto(codigo, /<!--[\s\S]*?(-->|$)/g);
  const abiertas = [];
  const ids = new Set();
  // Una etiqueta completa, o un < seguido de un nombre que nunca se cierra.
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^"'<>])*)(>?)/g)) {
    const [, barra, escrita, atributos, cierre] = m;
    const etiqueta = escrita.toLowerCase();
    const linea = lineaEn(html, m.index);
    if (!cierre) {
      return /["']/.test(html[m.index + m[0].length] ?? '')
        ? `En la línea ${linea} del HTML, a \`<${barra}${escrita}\` le falta cerrar unas comillas.`
        : `En la línea ${linea} del HTML, a \`<${barra}${escrita}\` le falta el signo \`>\`.`;
    }
    if (!ETIQUETAS.includes(etiqueta) && !etiqueta.includes('-')) {
      const similar = parecido(etiqueta, ETIQUETAS.filter((e) => e.length > 2));
      return `En la línea ${linea} del HTML, no existe la etiqueta \`<${escrita}>\`.${similar ? ` ¿Querías escribir \`<${similar}>\`?` : ''}`;
    }
    const id = atributos.match(/\sid\s*=\s*["']?([^"'\s]+)/)?.[1];
    if (id && ids.has(id)) return `En la línea ${linea} del HTML se repite el id \`${id}\`. Cada id se usa una sola vez; para varios elementos sirve una clase.`;
    if (id) ids.add(id);
    if (SIN_CIERRE.has(etiqueta) || atributos.trimEnd().endsWith('/')) continue;
    if (!barra) { abiertas.push({ etiqueta, linea }); continue; }
    const ultima = abiertas.at(-1);
    if (ultima?.etiqueta === etiqueta) { abiertas.pop(); continue; }
    if (!abiertas.some((a) => a.etiqueta === etiqueta)) return `En la línea ${linea} del HTML sobra \`</${etiqueta}>\`: no hay ninguna abierta.`;
    return `Al \`<${ultima.etiqueta}>\` de la línea ${ultima.linea} del HTML le falta su cierre, \`</${ultima.etiqueta}>\`, antes del \`</${etiqueta}>\` de la línea ${linea}.`;
  }
  const sola = abiertas.at(-1);
  return sola ? `Al \`<${sola.etiqueta}>\` de la línea ${sola.linea} del HTML le falta su cierre, \`</${sola.etiqueta}>\`.` : null;
}

// ----------------------------------------------------------------------- CSS

let propiedades;
/** Todas las que conoce este navegador, escritas como en CSS. */
const lasPropiedades = () => (propiedades ??= [...new Set(Object.keys(Object.getOwnPropertyDescriptors(CSSStyleDeclaration.prototype)).concat(Object.keys(document.body.style)))]
  .filter((p) => /^[a-z][a-zA-Z]+$/.test(p) && !/^(webkit|css|length|item|get|set|remove|parent)/.test(p))
  .map((p) => p.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`)));

function deCss(codigo) {
  const css = sinTexto(codigo, /\/\*[\s\S]*?(\*\/|$)/g);
  const abiertas = [];
  let desde = 0;
  for (const { 0: signo, index } of css.matchAll(/[{};]/g)) {
    const trozo = css.slice(desde, index);
    const donde = desde + trozo.length - trozo.trimStart().length;
    desde = index + 1;
    if (signo === '{') {
      const problema = deSelector(trozo.trim(), lineaEn(css, donde)) ?? (abiertas.length && /^[a-z-]+\s*:\s/.test(trozo.trim()) ? sinLlave(abiertas.at(-1)) : null);
      if (problema) return problema;
      abiertas.push({ selector: trozo.trim(), linea: lineaEn(css, donde) });
      continue;
    }
    if (trozo.trim() && abiertas.length) {
      const problema = deDeclaracion(trozo.trim(), lineaEn(css, donde));
      if (problema) return problema;
    }
    if (signo === '}' && !abiertas.pop()) return `En la línea ${lineaEn(css, index)} del CSS sobra una llave \`}\`.`;
  }
  return abiertas.length ? sinLlave(abiertas.at(-1)) : null;
}

const sinLlave = ({ selector, linea }) => `Falta cerrar la llave de \`${selector}\`, en la línea ${linea} del CSS.`;

function deSelector(selector, linea) {
  if (!selector) return `En la línea ${linea} del CSS, antes de \`{\` falta decir a qué elementos se aplica.`;
  if (selector.startsWith('@') || selector.includes('&')) return null;
  const nombre = selector.match(/^[a-zA-Z][\w-]*$/)?.[0];
  if (nombre && !ETIQUETAS.includes(nombre.toLowerCase())) return `En la línea ${linea} del CSS, \`${nombre}\` no es una etiqueta. Una clase se escribe \`.${nombre}\` y un id, \`#${nombre}\`.`;
  return null;
}

function deDeclaracion(texto, linea) {
  const [, propiedad, valor] = texto.match(/^([\w-]+)\s*:\s*([\s\S]*)$/) ?? [];
  if (!propiedad) return `En la línea ${linea} del CSS no se entiende \`${texto.split('\n')[0]}\`. Se escribe \`propiedad: valor;\`.`;
  if (propiedad.startsWith('--')) return null;
  if (/\n\s*[\w-]+\s*:/.test(valor)) return `En la línea ${linea} del CSS falta el \`;\` al final.`;
  if (!valor) return `En la línea ${linea} del CSS, \`${propiedad}\` no tiene ningún valor.`;
  if (!CSS.supports(propiedad, 'inherit')) {
    const similar = parecido(propiedad, lasPropiedades());
    return `En la línea ${linea} del CSS, no existe la propiedad \`${propiedad}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`;
  }
  const limpio = valor.replace(/\s*!important$/, '');
  if (valor.includes('var(') || CSS.supports(propiedad, limpio)) return null;
  if (/=/.test(valor)) return `En la línea ${linea} del CSS sobra un \`=\`. Se escribe \`propiedad: valor;\`.`;
  if (/^["'].*["']$/.test(limpio) && CSS.supports(propiedad, limpio.slice(1, -1))) return `En la línea ${linea} del CSS, el valor de \`${propiedad}\` va sin comillas.`;
  if (/\d\s+(px|rem|em|%)/.test(limpio)) return `En la línea ${linea} del CSS, el número y su unidad van juntos: \`${limpio.replace(/(\d)\s+(px|rem|em|%)/g, '$1$2')}\`.`;
  if (CSS.supports(propiedad, limpio.replace(/(^|\s)(\d*\.?\d+)(?=\s|$)/g, '$1$2px'))) return `En la línea ${linea} del CSS, a \`${limpio}\` le falta la unidad, como \`px\`.`;
  return `En la línea ${linea} del CSS, \`${propiedad}\` no acepta el valor \`${limpio}\`.`;
}
