// Ayudas para crear elementos, iconos y texto con formato.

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

export function codigoPintado(codigo, lenguaje) {
  const pre = h('pre.codigo', { tabindex: '0', 'aria-label': 'Código' }, codigo);
  if (window.CodeMirror?.runMode) window.CodeMirror.runMode(codigo, lenguaje, pre);
  return pre;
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

const LENGUAJES = ['python', 'javascript'];

/**
 * Convierte el texto de una lección en elementos: párrafos, ### títulos,
 * listas con guion y bloques ```. `alCodigo` decide cómo se ve cada ejemplo:
 * recibe el código, lo que muestra y los datos que lee (null si no hay), los
 * archivos que encuentra y los que deja.
 */
export function formato(texto, alCodigo = ({ codigo, lenguaje }) => codigoPintado(codigo, lenguaje)) {
  const partes = texto.trim().split(/^```(\w+)(?: ([\w.-]+))?\n([\s\S]*?)^```$/m);
  const bloques = [];
  const archivos = {}; // los que ya se mostraron sirven para todos los ejemplos que siguen
  for (let i = 0; i < partes.length; i += 4) {
    bloques.push(...parrafos(partes[i]));
    if (i + 1 >= partes.length) break;
    const [lenguaje, nombre, contenido] = partes.slice(i + 1, i + 4);
    const cuerpo = contenido.replace(/\n$/, '');
    if (LENGUAJES.includes(lenguaje)) {
      // Un ejemplo, los datos que recibe y la salida que le siguen forman un solo bloque.
      const siguiente = (tipo) => {
        if (partes[i + 5] !== tipo || partes[i + 4].trim()) return null;
        i += 4;
        return partes[i + 3].replace(/\n$/, '');
      };
      const entrada = siguiente('entrada');
      const muestra = siguiente('salida');
      const quedan = {};
      for (let q; (q = siguiente('queda')) !== null;) quedan[partes[i + 2]] = q;
      bloques.push(alCodigo({ codigo: cuerpo, lenguaje, entrada, muestra, quedan, archivos: { ...archivos } }));
    } else if (lenguaje === 'archivo') {
      archivos[nombre] = contenido;
      bloques.push(archivo(nombre, contenido));
    } else if (lenguaje === 'queda') bloques.push(...archivosQueQuedan({ [nombre]: contenido }));
    else if (lenguaje === 'error') bloques.push(h('pre.mensaje-error', { tabindex: '0', 'aria-label': 'Mensaje de error' }, cuerpo));
    else bloques.push(salida(cuerpo));
  }
  return bloques;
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
