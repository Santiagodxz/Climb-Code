// Vive en el marco, junto a marco.js. Un programa no puede mover el mouse ni
// cambiar el sistema a modo oscuro, así que aquí se retocan las reglas de la
// página para que también obedezcan a unas marcas y a unas condiciones propias.

const MARCAS = { hover: 'data-mouse', active: 'data-pulsado', focus: 'data-foco', 'focus-visible': 'data-foco', 'focus-within': 'data-foco-dentro' };
const raiz = document.documentElement;
const preferencias = { oscuro: false, calma: false };
const condicionadas = []; // las reglas @media que dependen de una preferencia

/** `:is(:hover, [data-mouse])` pesa lo mismo que `:hover`, así que no cambia cuál regla gana. */
const conMarcas = (selector) => selector
  .replace(/:(hover|active|focus-visible|focus-within|focus)(?![\w-])/g, (todo, estado) => `:is(${todo}, [${MARCAS[estado]}])`)
  .replace(/:user-(invalid|valid)(?![\w-])/g, (todo, estado) => `:is(${todo}, :where([data-tocado]):${estado})`);

/** Prepara las reglas de todas las hojas de estilo, también las que van dentro de otras. */
export function prepararReglas(reglas = [...document.styleSheets].flatMap((hoja) => [...hoja.cssRules])) {
  for (const regla of reglas) {
    if (regla.selectorText) {
      const nuevo = conMarcas(regla.selectorText);
      if (nuevo !== regla.selectorText) regla.selectorText = nuevo;
    }
    if (/prefers-(color-scheme|reduced-motion)/.test(regla.media?.mediaText)) condicionadas.push({ regla, original: regla.media.mediaText });
    if (regla.cssRules) prepararReglas([...regla.cssRules]);
  }
}

let esquema = null; // el color-scheme que <html> traía escrito en su etiqueta

/** Lo que la página dice de sus modos, sin lo que ponga ajustarEsquema(). */
export function esquemaPropio() {
  const puesto = raiz.style.colorScheme;
  raiz.style.colorScheme = esquema ??= puesto;
  const propio = getComputedStyle(raiz).colorScheme;
  raiz.style.colorScheme = puesto;
  return propio;
}

/** Si acepta los dos modos, light-dark() y los campos siguen al equipo. Aquí siguen a la preferencia. */
function ajustarEsquema() {
  const propio = esquemaPropio();
  raiz.style.colorScheme = /light/.test(propio) && /dark/.test(propio) ? (preferencias.oscuro ? 'dark' : 'light') : esquema;
}

const SIEMPRE = '(min-width: 0px)';
const NUNCA = '(max-width: 0px)';

/** Hace de cuenta que quien mira prefiere el modo oscuro o menos movimiento. */
export function preferir(cambios) {
  Object.assign(preferencias, cambios);
  const { oscuro, calma } = preferencias;
  for (const { regla, original } of condicionadas) {
    regla.media.mediaText = original
      .replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/g, (_, cual) => ((cual === 'dark') === oscuro ? SIEMPRE : NUNCA))
      .replace(/\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)/g, (_, cual = 'reduce') => ((cual === 'reduce') === calma ? SIEMPRE : NUNCA));
  }
  ajustarEsquema();
}

const quitar = (marca) => { for (const el of document.querySelectorAll(`[${marca}]`)) el.removeAttribute(marca); };
const conSusPadres = (el, marca) => { for (let x = el; x; x = x.parentElement) x.setAttribute(marca, ''); };

/** El mouse está sobre un elemento y, a la vez, sobre todos los que lo contienen. */
export function ponerMouse(el) {
  quitar(MARCAS.hover);
  conSusPadres(el, MARCAS.hover);
}

/** El botón del mouse sigue abajo. */
export function mantenerPulsado(el) {
  ponerMouse(el);
  quitar(MARCAS.active);
  conSusPadres(el, MARCAS.active);
}

/** Alguien ya escribió en ese campo: desde ahí valen :user-valid y :user-invalid. */
export const marcarTocado = (el) => el.setAttribute('data-tocado', '');

export function ponerFoco(el) {
  quitar(MARCAS.focus);
  quitar(MARCAS['focus-within']);
  el.setAttribute(MARCAS.focus, '');
  conSusPadres(el, MARCAS['focus-within']);
}
