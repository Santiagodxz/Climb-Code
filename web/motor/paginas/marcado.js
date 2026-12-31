// Los descuidos de HTML y CSS: el navegador los perdona sin decir nada, y aquí se
// explican. Cada función devuelve el primero que encuentra, o null.
import { parecido } from '../comun.js';
import { leerReglas, sinEfecto } from './estilos.js';

/** Un documento con su `<html>` o su `<head>`, y no solo lo que va dentro de `<body>`. */
export const esCompleto = (html) => /<!doctype|<html[\s>]|<head[\s>]/i.test(html);

// ---------------------------------------------------------------------- HTML

const SIN_CIERRE = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ETIQUETAS = ['a', 'abbr', 'address', 'article', 'aside', 'audio', 'b', 'blockquote', 'body', 'button', 'canvas', 'caption', 'cite', 'code', 'data', 'datalist',
  'dd', 'del', 'details', 'dialog', 'div', 'dl', 'dt', 'em', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header',
  'html', 'i', 'iframe', 'ins', 'kbd', 'label', 'legend', 'li', 'main', 'map', 'mark', 'menu', 'meter', 'nav', 'ol', 'optgroup', 'option', 'output', 'p', 'picture',
  'pre', 'progress', 'q', 's', 'samp', 'script', 'search', 'section', 'select', 'small', 'span', 'strong', 'style', 'sub', 'summary', 'sup', 'svg', 'table', 'tbody',
  'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'time', 'title', 'tr', 'u', 'ul', 'var', 'video', ...SIN_CIERRE];

const DE_BLOQUE = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'fieldset', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
const ATRIBUTOS = ['accept', 'action', 'alt', 'autocomplete', 'autofocus', 'charset', 'checked', 'cite', 'class', 'cols', 'colspan', 'content', 'controls', 'datetime',
  'dir', 'disabled', 'download', 'for', 'height', 'hidden', 'high', 'href', 'id', 'inputmode', 'label', 'lang', 'list', 'loading', 'loop', 'low', 'max', 'maxlength',
  'media', 'method', 'min', 'minlength', 'multiple', 'name', 'novalidate', 'open', 'optimum', 'pattern', 'placeholder', 'poster', 'readonly', 'rel', 'required',
  'reversed', 'role', 'rows', 'rowspan', 'scope', 'selected', 'size', 'sizes', 'span', 'spellcheck', 'src', 'srcset', 'start', 'step', 'style', 'tabindex', 'target',
  'title', 'translate', 'type', 'value', 'width', 'wrap'];
/** Dónde debe estar cada etiqueta que no sirve suelta. */
const SU_LUGAR = { li: ['ul', 'ol', 'menu'], tr: ['table', 'thead', 'tbody', 'tfoot'], td: ['tr'], th: ['tr'], option: ['select', 'optgroup', 'datalist'], figcaption: ['figure'], legend: ['fieldset'], summary: ['details'], caption: ['table'], dt: ['dl', 'div'], dd: ['dl', 'div'] };

const sinTexto = (codigo, patron) => codigo.replace(patron, (t) => t.replace(/[^\n]/g, ' '));
const lineaEn = (codigo, donde) => codigo.slice(0, donde).split('\n').length;

export function deHtml(codigo, css = '') {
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
    const problema = !barra && (deAtributos(etiqueta, atributos) ?? deLugar(etiqueta, abiertas));
    if (problema) return `En la línea ${linea} del HTML, ${problema}`;
    if (SIN_CIERRE.has(etiqueta) || atributos.trimEnd().endsWith('/')) continue;
    if (!barra) { abiertas.push({ etiqueta, linea }); continue; }
    const ultima = abiertas.at(-1);
    if (ultima?.etiqueta === etiqueta) { abiertas.pop(); continue; }
    if (!abiertas.some((a) => a.etiqueta === etiqueta)) return `En la línea ${linea} del HTML sobra \`</${etiqueta}>\`: no hay ninguna abierta.`;
    return `Al \`<${ultima.etiqueta}>\` de la línea ${ultima.linea} del HTML le falta su cierre, \`</${ultima.etiqueta}>\`, antes del \`</${etiqueta}>\` de la línea ${linea}.`;
  }
  const sola = abiertas.at(-1);
  if (sola) return `Al \`<${sola.etiqueta}>\` de la línea ${sola.linea} del HTML le falta su cierre, \`</${sola.etiqueta}>\`.`;
  return dePagina(html, ids, css);
}

function deAtributos(etiqueta, texto) {
  const suyos = [...texto.matchAll(/([^\s=/>"']+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?/g)].map((m) => m[1].toLowerCase());
  for (const nombre of suyos) {
    if (ATRIBUTOS.includes(nombre) || /-|^on|^x|^v/.test(nombre)) continue;
    const similar = parecido(nombre, ATRIBUTOS.filter((a) => a !== { img: 'href', a: 'src' }[etiqueta]));
    if (similar) return `\`<${etiqueta}>\` tiene un atributo que no existe: \`${nombre}\`. ¿Querías escribir \`${similar}\`?`;
  }
  if (etiqueta === 'img' && !suyos.includes('src')) return `a la imagen le falta \`src\`, que dice qué archivo mostrar.${suyos.includes('href') ? ' `href` es para los enlaces.' : ''}`;
  if (etiqueta === 'img' && !suyos.includes('alt')) return 'a la imagen le falta `alt`: cuenta con palabras lo que se ve, para quien no puede verla.';
  if (etiqueta === 'a' && !suyos.includes('href')) return `el enlace no lleva a ninguna parte: le falta \`href\`.${suyos.includes('src') ? ' `src` es para las imágenes.' : ''}`;
  return null;
}

function deLugar(etiqueta, abiertas) {
  const padre = abiertas.at(-1)?.etiqueta;
  if (padre === 'p' && DE_BLOQUE.has(etiqueta)) return `un \`<p>\` no puede tener adentro un \`<${etiqueta}>\`: el navegador cierra el párrafo antes. Ciérralo tú primero.`;
  const lugares = SU_LUGAR[etiqueta];
  if (lugares && !lugares.includes(padre)) return `\`<${etiqueta}>\` va directamente dentro de ${lugares.slice(0, 2).map((l) => `\`<${l}>\``).join(' o ')}.`;
  if (['ul', 'ol'].includes(padre) && !['li', 'script', 'template'].includes(etiqueta)) return `dentro de \`<${padre}>\` solo van \`<li>\`. Pon el \`<${etiqueta}>\` dentro de uno.`;
  if (['a', 'button'].includes(etiqueta) && abiertas.some((a) => ['a', 'button'].includes(a.etiqueta))) return 'no se puede poner un enlace o un botón dentro de otro: nadie sabría cuál se pulsa.';
  return null;
}

/** Lo que solo se nota mirando la página completa. */
function dePagina(html, ids, css) {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  for (const rotulo of documento.querySelectorAll('label[for]')) {
    if (ids.has(rotulo.htmlFor)) continue;
    const similar = parecido(rotulo.htmlFor, [...ids]);
    return `La etiqueta «${rotulo.textContent.trim()}» apunta a \`${rotulo.htmlFor}\` con su \`for\`, y ningún campo tiene ese \`id\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`;
  }
  for (const enlace of documento.querySelectorAll('a[href^="#"]')) {
    const destino = enlace.getAttribute('href').slice(1);
    const similar = destino && !ids.has(destino) && parecido(destino, [...ids]);
    if (similar) return `El enlace «${enlace.textContent.trim()}» lleva a \`#${destino}\`, y nada tiene ese \`id\`. ¿Querías escribir \`#${similar}\`?`;
  }
  if (!esCompleto(html) || !css.trim()) return null;
  const hojas = [...documento.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href') ?? '');
  if (hojas.some((h) => /^(\.\/)?estilos\.css$/.test(h))) return null;
  return hojas.length ? `Tu página enlaza \`${hojas[0]}\`, pero el archivo se llama \`estilos.css\`.` : 'Tu página no usa el CSS: falta enlazarlo en el `<head>` con `<link rel="stylesheet" href="estilos.css">`.';
}

// ----------------------------------------------------------------------- CSS

let propiedades;
/** Todas las que conoce este navegador, escritas como en CSS. */
const lasPropiedades = () => (propiedades ??= [...new Set(Object.keys(Object.getOwnPropertyDescriptors(CSSStyleDeclaration.prototype)).concat(Object.keys(document.body.style)))]
  .filter((p) => /^[a-z][a-zA-Z]+$/.test(p) && !/^(webkit|css|length|item|get|set|remove|parent)/.test(p))
  .map((p) => p.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`)));

export function deCss(codigo, html = '', programa = null, { conPadres = true } = {}) {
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
  if (abiertas.length) return sinLlave(abiertas.at(-1));
  const documento = new DOMParser().parseFromString(html, 'text/html');
  return deNombres(css, documento, programa) ?? deVariables(css) ?? (conPadres ? sinEfecto(codigo, documento) : null);
}

/** Clases e ids del CSS que se parecen a los del HTML, pero no son iguales. */
function deNombres(css, documento, programa) {
  const todos = [...documento.querySelectorAll('*')];
  const hay = { '.': new Set(todos.flatMap((el) => [...el.classList])), '#': new Set(todos.map((el) => el.id).filter(Boolean)) };
  const delPrograma = programa ? programa.nodos.map((n) => n.value?.cooked ?? n.value).filter((v) => typeof v === 'string').join(' ') : '';
  for (const { selector } of leerReglas(css)) {
    for (const [, signo, nombre] of selector.replace(/\[[^\]]*\]/g, '').matchAll(/([.#])([\p{L}_][\p{L}\w-]*)/gu)) {
      if (hay[signo].has(nombre) || delPrograma.includes(nombre)) continue;
      const otro = signo === '.' ? '#' : '.';
      if (hay[otro].has(nombre)) return `En el CSS, \`${signo}${nombre}\` no encuentra a nadie: en el HTML, \`${nombre}\` es ${otro === '#' ? 'un id' : 'una clase'}, y se busca con \`${otro}${nombre}\`.`;
      const similar = parecido(nombre, [...hay[signo]].filter((x) => !css.includes(signo + x)));
      if (similar) return `En el CSS, \`${signo}${nombre}\` no encuentra a nadie. ¿Querías escribir \`${signo}${similar}\`?`;
    }
  }
  return null;
}

function deVariables(css) {
  const creadas = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const [, nombre, sigue] of css.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) {
    if (creadas.has(nombre) || sigue === ',') continue;
    const similar = parecido(nombre, [...creadas]);
    return `En el CSS se usa la variable \`${nombre}\`, y no está creada.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`;
  }
  return null;
}

const sinLlave = ({ selector, linea }) => `Falta cerrar la llave de \`${selector}\`, en la línea ${linea} del CSS.`;

function deSelector(selector, linea) {
  if (!selector) return `En la línea ${linea} del CSS, antes de \`{\` falta decir a qué elementos se aplica.`;
  if (selector.startsWith('@')) return deCondicion(selector, linea);
  if (selector.includes('&') || /^(from|to|[\d.]+%)(\s*,\s*(from|to|[\d.]+%))*$/.test(selector)) return null;
  const nombre = selector.match(/^[a-zA-Z][\w-]*$/)?.[0];
  if (nombre && !ETIQUETAS.includes(nombre.toLowerCase())) return `En la línea ${linea} del CSS, \`${nombre}\` no es una etiqueta. Una clase se escribe \`.${nombre}\` y un id, \`#${nombre}\`.`;
  if (/^[>+~]/.test(selector)) return null; // dentro de otra regla puede empezar así
  try {
    document.createElement('i').matches(selector);
  } catch {
    const estado = selector.match(/::?([\w-]+)/)?.[1];
    const similar = estado && parecido(estado, ESTADOS);
    return `En la línea ${linea} del CSS no se entiende el selector \`${selector}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : /,\s*$/.test(selector) ? ' Sobra la coma del final.' : ''}`;
  }
  return null;
}

const ESTADOS = ['hover', 'focus', 'focus-visible', 'focus-within', 'active', 'checked', 'disabled', 'enabled', 'invalid', 'valid', 'user-invalid', 'required', 'optional',
  'first-child', 'last-child', 'only-child', 'nth-child', 'nth-last-child', 'first-of-type', 'last-of-type', 'nth-of-type', 'not', 'has', 'root', 'empty', 'target',
  'before', 'after', 'marker', 'placeholder', 'first-letter', 'first-line', 'selection'];
const CONDICIONES = ['@media', '@container', '@supports', '@keyframes', '@layer', '@font-face', '@import', '@property'];

function deCondicion(texto, linea) {
  const nombre = texto.match(/^@[\w-]+/)?.[0] ?? '@';
  if (!CONDICIONES.includes(nombre)) {
    const similar = parecido(nombre, CONDICIONES);
    return `En la línea ${linea} del CSS, no existe \`${nombre}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`;
  }
  if (nombre === '@keyframes' && !/^@keyframes\s+[\w-]+$/.test(texto)) return `En la línea ${linea} del CSS, a \`@keyframes\` le falta el nombre de la animación.`;
  if (nombre !== '@media') return null;
  if (/\band\(/.test(texto)) return `En la línea ${linea} del CSS falta un espacio después de \`and\`.`;
  if (/^@media\s+(min|max)-/.test(texto)) return `En la línea ${linea} del CSS, la condición de \`@media\` va entre paréntesis: \`${texto.replace(/^@media\s+(.*)$/, '@media ($1)')}\`.`;
  const rasgo = texto.match(/\(\s*([\w-]+)\s*:/)?.[1];
  const similar = rasgo && !RASGOS.includes(rasgo) && parecido(rasgo, RASGOS);
  if (similar) return `En la línea ${linea} del CSS, \`${rasgo}\` no es una condición. ¿Querías escribir \`${similar}\`?`;
  return /\(\s*(min|max)-(width|height)\s*:\s*\d+\s*\)/.test(texto) ? `En la línea ${linea} del CSS, al número de \`@media\` le falta la unidad, como \`px\`.` : null;
}

const RASGOS = ['width', 'min-width', 'max-width', 'height', 'min-height', 'max-height', 'orientation', 'hover', 'pointer', 'prefers-color-scheme', 'prefers-reduced-motion'];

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
  const variable = limpio.match(/(?:^|[\s,(])(--[\w-]+)/)?.[1];
  if (variable) return `En la línea ${linea} del CSS, para usar una variable hace falta \`var(${variable})\`.`;
  if (/=/.test(valor)) return `En la línea ${linea} del CSS sobra un \`=\`. Se escribe \`propiedad: valor;\`.`;
  if (/^["'].*["']$/.test(limpio) && CSS.supports(propiedad, limpio.slice(1, -1))) return `En la línea ${linea} del CSS, el valor de \`${propiedad}\` va sin comillas.`;
  if (/\d\s+(px|rem|em|%)/.test(limpio)) return `En la línea ${linea} del CSS, el número y su unidad van juntos: \`${limpio.replace(/(\d)\s+(px|rem|em|%)/g, '$1$2')}\`.`;
  if (CSS.supports(propiedad, limpio.replace(/(^|\s)(\d*\.?\d+)(?=\s|$)/g, '$1$2px'))) return `En la línea ${linea} del CSS, a \`${limpio}\` le falta la unidad, como \`px\`.`;
  return `En la línea ${linea} del CSS, \`${propiedad}\` no acepta el valor \`${limpio}\`.`;
}
