// Ayudas para crear elementos, iconos y texto con formato.
import { leerBloques } from './bloques.js';
import { dibujarDiagrama } from './diagrama.js';
import { arbolFijo, casillasFijas, crecimiento, grafoFijo } from './dibujos.js';

/** h('p.clase', { onclick }, 'texto', otroElemento) */
export function h(etiqueta, props, ...hijos) {
  const [nombre, ...clases] = etiqueta.split('.');
  const el = document.createElement(nombre);
  if (clases.length) el.className = clases.join(' ');
  for (const [clave, valor] of Object.entries(props ?? {})) {
    if (valor === false || valor == null) continue;
    if (clave.startsWith('on')) el.addEventListener(clave.slice(2), valor);
    else if (clave === 'clase') el.classList.add(...valor.split(' ').filter(Boolean));
    else if (clave === 'estilo') for (const [p, v] of Object.entries(valor)) el.style.setProperty(p, v);
    else el.setAttribute(clave, valor === true ? '' : valor);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}

const TRAZOS = {
  cumbre: '<path d="M4.5 16.5L12 8l7.5 8.5"/>',
  ruta: '<path d="M3.5 18c6 0 5-6 9-6s3-6 8-6"/>',
  altura: '<path d="M5 19v-5M12 19V10M19 19V5"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
  luna: '<path d="M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z"/>',
  listo: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  no: '<path d="M7 7l10 10M17 7L7 17"/>',
  subir: '<path d="M6 14l6-6 6 6"/>',
  bajar: '<path d="M6 10l6 6 6-6"/>',
  atras: '<path d="M14.500 5.500L8 12l6.500 6.500"/>',
  repaso: '<path d="M19 12a7 7 0 11-2.300-5.200M19 4v4h-4"/>',
  descargar: '<path d="M12 4v11M7 10.500l5 5 5-5M5 19.500h14"/>',
};

export function icono(nombre) {
  const plantilla = document.createElement('template');
  plantilla.innerHTML = `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[nombre]}</svg>`;
  return plantilla.content.firstChild;
}

/** Texto en línea: `código`, **fuerte** y *énfasis*. */
export function enLinea(texto) {
  return texto.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).filter(Boolean).map((parte) => {
    if (parte.length > 2 && parte.startsWith('`')) return h('code', null, parte.slice(1, -1));
    if (parte.length > 4 && parte.startsWith('**')) return h('strong', null, enLinea(parte.slice(2, -2)));
    if (parte.length > 2 && parte.startsWith('*') && parte.endsWith('*')) return h('em', null, parte.slice(1, -1));
    return parte;
  });
}

/** Cómo llama CodeMirror a cada lenguaje, si no lo llama igual. */
export const MODOS = { html: 'htmlmixed', js: 'javascript', sql: 'text/x-sqlite', typescript: 'text/typescript', react: 'jsx' };

/** Escribe un código dentro de un elemento, con sus colores. */
export function pintar(el, codigo, lenguaje) {
  el.textContent = codigo;
  if (window.CodeMirror?.runMode) window.CodeMirror.runMode(codigo, MODOS[lenguaje] ?? lenguaje, el);
  return el;
}

export function codigoPintado(codigo, lenguaje, { numerado = false } = {}) {
  const pre = pintar(h('pre.codigo', { tabindex: '0', 'aria-label': 'Código' }), codigo, lenguaje);
  if (!numerado) return pre;
  return h('div.numerado', null, h('pre.codigo', { 'aria-hidden': 'true' }, codigo.split('\n').map((_, i) => i + 1).join('\n')), pre);
}

export const salida = (texto, titulo = 'Muestra') =>
  h('div.salida', null, h('span.salida-titulo', null, titulo), h('pre', { tabindex: '0', 'aria-label': titulo }, texto));

/** Un archivo con su nombre. Los módulos propios se ven como código. */
export function archivo(nombre, texto, titulo = nombre) {
  if (!nombre.endsWith('.py')) return salida(texto.replace(/\n$/, ''), titulo);
  return h('div.salida.modulo', null, h('span.salida-titulo', null, titulo), codigoPintado(texto.trim(), 'python'));
}

/** Cómo quedaron los archivos que cambió un programa: { nombre: texto }. */
export const archivosQueQuedan = (archivos) =>
  Object.entries(archivos).map(([nombre, texto]) => archivo(nombre, texto || '(vacío)', `Queda en ${nombre}`));

/**
 * Convierte el texto de una lección en elementos. `alPrograma` y `alPagina`
 * deciden cómo se ve cada ejemplo; sin ellas, solo se muestra su código.
 * `alTablas` y `alTabla` dibujan las tablas de las lecciones de SQL, y `alGit`, los bloques de Git.
 */
export function formato(texto, { alPrograma = ({ codigo, lenguaje }) => codigoPintado(codigo, lenguaje), alPagina = () => null, alTablas, alTabla, alGit } = {}) {
  const VISTAS = {
    texto: (b) => parrafos(b.texto),
    programa: alPrograma,
    pagina: alPagina,
    codigo: (b) => codigoPintado(b.codigo, b.lenguaje),
    tablas: (b) => alTablas(b.contenido.trim().split('\n')),
    tabla: (b) => alTabla(b.contenido, b.nombre),
    archivo: (b) => archivo(b.nombre, b.contenido),
    queda: (b) => archivosQueQuedan({ [b.nombre]: b.contenido }),
    error: (b) => h('pre.mensaje-error', { tabindex: '0', 'aria-label': 'Mensaje de error' }, b.contenido.replace(/\n$/, '')),
    salida: (b) => salida(b.contenido.replace(/\n$/, '')),
    casillas: (b) => casillasFijas(b.contenido),
    arbol: (b) => arbolFijo(b.contenido),
    grafo: (b) => grafoFijo(b.contenido),
    diagrama: (b) => dibujarDiagrama(b.contenido),
    crecimiento: (b) => crecimiento(b.contenido),
  };
  return leerBloques(texto).flatMap((b) => (VISTAS[b.tipo] ?? alGit)(b));
}

function parrafos(texto) {
  return texto.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((bloque) => {
    if (bloque.startsWith('### ')) return h('h3', null, enLinea(bloque.slice(4)));
    if (/^- /.test(bloque)) return h('ul', null, elementos(bloque, /^- /m));
    if (/^\d+\. /.test(bloque)) return h('ol', null, elementos(bloque, /^\d+\. /m));
    return h('p', null, enLinea(bloque.replace(/\n/g, ' ')));
  });
}

const elementos = (bloque, marca) =>
  bloque.split(marca).filter((t) => t.trim()).map((t) => h('li', null, enLinea(t.trim().replace(/\n/g, ' '))));

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export function mezclar(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}
