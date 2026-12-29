// Vive en el marco, junto a marco.js, que usa estas funciones. Compara lugares y
// tamaños: así un reto acepta cualquier forma correcta de acomodar la página.

const TOLERANCIA = 1.5; // píxeles: las divisiones no siempre dan exactas

const rect = (el) => el.getBoundingClientRect();
const cerca = (a, b) => Math.abs(a - b) <= TOLERANCIA;
const px = (n) => `${Math.round(n * 10) / 10} px`;
const LADOS = { ancho: 'width', alto: 'height' };
const ORILLAS = { arriba: 'top', abajo: 'bottom', 'a la derecha': 'right', 'a la izquierda': 'left' };
/** Donde están las letras, que pueden ocupar menos que su caja. */
const rectDelTexto = (el) => {
  const letras = document.createRange();
  letras.selectNodeContents(el);
  return rect(letras);
};
const seVe = (el) => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.offsetParent !== null);
/** Dos elementos comparten fila si a la misma altura están los dos. */
const mismaFila = (a, b) => a.top < b.bottom - TOLERANCIA && b.top < a.bottom - TOLERANCIA;

const LUGARES = {
  debajo: (a, b) => a.top >= b.bottom - TOLERANCIA,
  arriba: (a, b) => a.bottom <= b.top + TOLERANCIA,
  'a la derecha': (a, b) => a.left >= b.right - TOLERANCIA && mismaFila(a, b),
  'a la izquierda': (a, b) => a.right <= b.left + TOLERANCIA && mismaFila(a, b),
};

export const MEDIR = {
  mide: ([el], { cuanto, lado }) => {
    const real = rect(el)[LADOS[lado]];
    return cerca(real, cuanto) ? null : { esperado: `${px(cuanto)} de ${lado}`, obtenido: `${px(real)} de ${lado}` };
  },
  comootro: ([a], { lado, otro }, [b]) => {
    const [suyo, modelo] = [a, b].map((el) => rect(el)[LADOS[lado]]);
    return cerca(suyo, modelo) ? null : { esperado: `${px(modelo)} de ${lado}, como ${otro}`, obtenido: `${px(suyo)} de ${lado}` };
  },
  iguales: (todos, { lado }) => {
    const medidas = todos.map((el) => rect(el)[LADOS[lado]]);
    return medidas.every((m) => cerca(m, medidas[0])) ? null : { esperado: `todos con el mismo ${lado}`, obtenido: medidas.map(px).join(', ') };
  },
  lugar: ([a], { selector, donde, otro }, [b]) => {
    const cajas = [rect(a), rect(b)];
    if (LUGARES[donde](...cajas)) return null;
    const real = Object.keys(LUGARES).find((l) => LUGARES[l](...cajas));
    return { mensaje: real ? `\`${selector}\` está ${real} de \`${otro}\`.` : `\`${selector}\` y \`${otro}\` están uno sobre el otro.` };
  },
  vande: (todos, { cuantos }) => {
    const primera = rect(todos[0]);
    const enFila = todos.filter((el) => mismaFila(rect(el), primera)).length;
    return enFila === cuantos ? null : { esperado: `${cuantos} por fila`, obtenido: `${enFila} por fila` };
  },
  separados: (todos, { cuanto }) => {
    if (todos.length < 2) return { mensaje: 'Hace falta más de uno para medir la separación.' };
    const huecos = todos.slice(1).map((el, i) => {
      const [antes, este] = [rect(todos[i]), rect(el)];
      return mismaFila(antes, este) ? este.left - antes.right : este.top - antes.bottom;
    });
    const malo = huecos.find((x) => !cerca(x, cuanto));
    return malo === undefined ? null : { esperado: `${px(cuanto)} entre uno y otro`, obtenido: `${px(malo)} entre uno y otro` };
  },
  pegado: ([a], { selector, donde, otro }, [b]) => {
    const lado = ORILLAS[donde];
    const hueco = Math.abs(rect(a)[lado] - rect(b)[lado]);
    // La orilla de una caja es su borde, o donde termina su relleno.
    const { [`padding-${lado}`]: relleno, [`border-${lado}-width`]: borde } = getComputedStyle(b);
    if ([0, parseFloat(borde), parseFloat(relleno) + parseFloat(borde)].some((n) => cerca(hueco, n))) return null;
    return { mensaje: `\`${selector}\` queda a ${px(hueco)} de la orilla de \`${otro}\`.` };
  },
  centrado: ([a], { deltodo, texto, otro }, [b]) => {
    const [una, marco] = [texto ? rectDelTexto(a) : rect(a), rect(b)];
    const izquierda = una.left - marco.left;
    const derecha = marco.right - una.right;
    if (!cerca(izquierda, derecha)) return { esperado: `el mismo espacio a cada lado dentro de ${otro}`, obtenido: `${px(izquierda)} a la izquierda y ${px(derecha)} a la derecha` };
    const encima = una.top - marco.top;
    const debajo = marco.bottom - una.bottom;
    return !deltodo || cerca(encima, debajo) ? null : { esperado: `el mismo espacio arriba y abajo dentro de ${otro}`, obtenido: `${px(encima)} arriba y ${px(debajo)} abajo` };
  },
  tapa: ([a], { selector, otro }, [b]) => {
    // Solo se puede preguntar por lo que está en pantalla, pero lo que se queda pegado no se debe mover.
    if (rect(a).bottom <= 0 || rect(a).top >= innerHeight) a.scrollIntoView({ block: 'center' });
    const [una, otra] = [rect(a), rect(b)];
    const x = [Math.max(una.left, otra.left), Math.min(una.right, otra.right)];
    const y = [Math.max(una.top, otra.top), Math.min(una.bottom, otra.bottom)];
    if (x[1] - x[0] < 1 || y[1] - y[0] < 1) return { mensaje: `\`${selector}\` y \`${otro}\` no se tocan.` };
    // De arriba hacia abajo. Puede haber algo más por encima de los dos, y no importa.
    const pila = document.elementsFromPoint((x[0] + x[1]) / 2, (Math.max(y[0], 0) + Math.min(y[1], innerHeight)) / 2);
    const [suyo, delOtro] = [pila.findIndex((el) => a.contains(el)), pila.findIndex((el) => b.contains(el) && !a.contains(el))];
    return suyo >= 0 && (delOtro < 0 || suyo < delOtro) ? null : { mensaje: `Donde se cruzan, \`${selector}\` queda por debajo.` };
  },
  alavista: ([el], { selector, si }) => {
    const { top, bottom } = rect(el);
    const esta = seVe(el) && top >= -TOLERANCIA && bottom <= innerHeight + TOLERANCIA;
    return esta === si ? null : { mensaje: `\`${selector}\` ${esta ? 'sigue' : 'no está'} a la vista.` };
  },
};

/** Lo que obliga a moverse de lado para ver la página completa, o null. */
export function seSale() {
  const ancho = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= ancho + TOLERANCIA) return null;
  const afuera = [...document.body.querySelectorAll('*')].filter((el) => rect(el).right > ancho + TOLERANCIA);
  // El de más adentro suele ser el culpable: a los demás los empuja.
  const culpable = afuera.find((el) => !afuera.some((otro) => otro !== el && el.contains(otro)));
  return { mensaje: `${culpable ? `\`<${culpable.localName}>\` se sale` : 'Algo se sale'} de la pantalla, que mide ${px(ancho)} de ancho.` };
}

const RASGOS = ['color', 'background-color', 'background-image', 'border', 'border-radius', 'box-shadow', 'font', 'letter-spacing', 'text-align', 'text-decoration',
  'text-transform', 'list-style-type', 'opacity', 'transform', 'visibility', 'outline', 'object-fit', 'background-size', 'background-position', 'z-index', 'filter'];

/** Todo lo que cambia el aspecto de la página, como texto. Dos páginas que se ven igual dan lo mismo. */
export const retrato = () => [document.body, ...document.body.querySelectorAll('*')].filter(seVe).map((el) => {
  const { left, top, width, height } = rect(el);
  const estilo = getComputedStyle(el);
  const seudos = ['::before', '::after'].map((s) => getComputedStyle(el, s).content);
  if (el.matches('li, summary')) seudos.push(getComputedStyle(el, '::marker').color);
  if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) seudos.push(estilo.overflow, estilo.textOverflow);
  const texto = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data.trim()).join('');
  return [texto, ...[left, top, width, height].map(Math.round), ...RASGOS.map((r) => estilo.getPropertyValue(r)), ...seudos].join('|');
}).join('\n');
