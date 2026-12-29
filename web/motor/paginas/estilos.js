// Lee el CSS de una página con las reglas ya entendidas por el navegador.

/**
 * Todas las reglas, también las que van dentro de otras: { selector, estilo, dentro }.
 * `dentro` son las condiciones que las rodean, como '@media (min-width: 600px)'.
 */
export function leerReglas(css) {
  const hoja = new CSSStyleSheet();
  hoja.replaceSync(css);
  const reglas = [];
  const recorrer = (lista, dentro, padre) => {
    for (const r of lista) {
      const suyo = r.selectorText ?? '';
      const selector = !padre ? suyo : suyo.includes('&') ? suyo.replaceAll('&', `:is(${padre})`) : `:is(${padre}) ${suyo}`;
      if (r.style) reglas.push({ selector: suyo ? selector : padre ?? r.keyText ?? '', estilo: r.style, dentro });
      if (r.cssRules) recorrer(r.cssRules, suyo ? dentro : [...dentro, r.cssText.split('{')[0].trim()], suyo ? selector : padre);
    }
  };
  recorrer(hoja.cssRules, [], null);
  return reglas;
}

/** Los nombres que puede usar una revisión para preguntar por el CSS. */
export function nombresDeEstilos(css) {
  const reglas = leerReglas(css);
  const vale = (real, esperado) => real !== '' && (esperado === undefined || (esperado instanceof RegExp ? esperado.test(real) : real === esperado));
  return {
    reglas,
    /** Alguna regla usa esa propiedad, con ese valor si se dice: declara('display', 'grid'). */
    declara: (propiedad, valor) => reglas.some((r) => vale(r.estilo.getPropertyValue(propiedad).trim(), valor)),
    /** Lo que dice la regla de ese selector sobre una propiedad: regla('.menu', 'gap'). */
    regla: (selector, propiedad) => reglas.findLast((r) => r.selector === selector && r.estilo.getPropertyValue(propiedad))?.estilo.getPropertyValue(propiedad).trim() ?? '',
    /** Cuántas reglas van dentro de una condición: dentroDe('@media'). */
    dentroDe: (condicion) => reglas.filter((r) => r.dentro.some((d) => d.includes(condicion))).length,
  };
}

const EN_LINEA = 'a, span, strong, em, b, i, small, mark, code, time, abbr, cite, q, label, kbd, sub, sup';
const FUERA = /^(absolute|fixed)$/;
const DE_CAJA_ORDENADA = ['justify-content', 'align-items', 'align-content', 'flex-direction', 'flex-wrap', 'grid-template-columns', 'grid-template-rows', 'grid-template-areas', 'justify-items', 'place-items'];
const DE_SU_HIJO = ['flex-grow', 'flex-basis', 'order', 'grid-column-start', 'grid-row-start', 'grid-area', 'align-self', 'justify-self'];

/**
 * Lo que está bien escrito pero no hace nada, porque depende de otra propiedad.
 * Es lo que más confunde al empezar: el navegador no dice ni una palabra.
 */
export function sinEfecto(css, documento) {
  const reglas = leerReglas(css).filter((r) => r.selector && !r.dentro.some((d) => d.startsWith('@keyframes')));
  const deCada = new Map(); // elemento → las reglas que lo alcanzan en alguna situación
  for (const regla of reglas) {
    regla.suyos = losDe(regla.selector, documento);
    for (const el of regla.suyos) deCada.set(el, [...(deCada.get(el) ?? []), regla.estilo]);
  }
  const algunaVez = (el, propiedad, patron) => (deCada.get(el) ?? []).some((e) => patron.test(e.getPropertyValue(propiedad)));
  const ordena = (el) => Boolean(el) && algunaVez(el, 'display', /flex|grid/);
  const nunca = (suyos, condicion) => suyos.length > 0 && !suyos.some(condicion);
  for (const { selector, estilo, suyos } of reglas) {
    const usa = (propiedades) => propiedades.find((p) => estilo.getPropertyValue(p) && !/^(auto|normal|initial|none)/.test(estilo.getPropertyValue(p)));
    const deCaja = usa(DE_CAJA_ORDENADA);
    if (deCaja && nunca(suyos, ordena)) return `En \`${selector}\`, \`${deCaja}\` no hace nada: solo funciona junto a \`display: ${deCaja.startsWith('flex') ? 'flex' : deCaja.startsWith('grid') ? 'grid' : 'flex\` o \`display: grid'}\`.`;
    if (usa(['row-gap', 'column-gap']) && nunca(suyos, (el) => ordena(el) || algunaVez(el, 'columns', /\d/) || algunaVez(el, 'column-count', /\d/))) return `En \`${selector}\`, \`gap\` no hace nada: solo funciona junto a \`display: flex\` o \`display: grid\`.`;
    const deHijo = usa(DE_SU_HIJO);
    if (deHijo && nunca(suyos, (el) => ordena(el.parentElement) || algunaVez(el, 'position', FUERA))) return `En \`${selector}\`, \`${deHijo.replace(/-start$/, '').replace('flex-grow', 'flex')}\` no hace nada: su padre necesita \`display: flex\` o \`display: grid\`.`;
    const deLugar = usa(['top', 'right', 'bottom', 'left', 'z-index']);
    if (deLugar && nunca(suyos, (el) => algunaVez(el, 'position', /relative|absolute|fixed|sticky/) || (deLugar === 'z-index' && ordena(el.parentElement)))) return `En \`${selector}\`, \`${deLugar}\` no hace nada: falta decir \`position\`.`;
    const deTamano = usa(['width', 'height', 'max-width', 'min-height', 'aspect-ratio']);
    if (deTamano && nunca(suyos, (el) => !el.matches(EN_LINEA) || algunaVez(el, 'display', /block|flex|grid/) || ordena(el.parentElement) || algunaVez(el, 'position', FUERA) || algunaVez(el, 'float', /left|right/))) {
      return `En \`${selector}\`, \`${deTamano}\` no hace nada: \`<${suyos[0].localName}>\` va dentro del renglón. Con \`display: inline-block\` o \`block\` sí tiene tamaño.`;
    }
  }
  return null;
}

/** A quién alcanza un selector en alguna situación: sin contar :hover y parecidos. Los de ::before no se miran. */
function losDe(selector, documento) {
  if (selector.includes('::')) return [];
  const quieto = selector.replace(/:(hover|focus-visible|focus-within|focus|active|checked|disabled|enabled|invalid|valid|user-invalid|user-valid|open|target|placeholder-shown)(?![\w-])/g, '').replace(/:(is|not|where|has)\(\s*\)/g, '');
  try {
    return [...documento.querySelectorAll(quieto.trim() || '*')];
  } catch {
    return [];
  }
}
