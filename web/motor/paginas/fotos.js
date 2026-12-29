// Vive en el marco, junto a marco.js. Un marco aislado no siempre puede pedirle
// las fotos al servidor: depende del navegador. Por eso llegan con la página, y
// aquí se ponen en su lugar sin tocar lo que escribió quien aprende.

const RUTA = /^(?:\.\/)?(imagenes\/[\w-]+\.svg)$/;
const EN_CSS = /url\(\s*(["']?)(?:\.\/)?(imagenes\/[\w-]+\.svg)\1\s*\)/g;
const conFoto = new WeakSet();

/** `srcset` le gana a `src`, así que la foto se ve y el `src` queda como estaba. */
function ponerFoto(img) {
  const foto = FOTOS[img.getAttribute('src')?.match(RUTA)?.[1]];
  if (foto && (conFoto.has(img) || !img.srcset)) {
    conFoto.add(img);
    if (img.srcset !== foto) img.srcset = foto;
  } else if (conFoto.delete(img)) img.removeAttribute('srcset');
}

/** Pone las fotos que ya están en la página y las que lleguen después. */
export function ponerFotos() {
  document.querySelectorAll('img').forEach(ponerFoto);
  new MutationObserver((cambios) => {
    for (const { target, addedNodes } of cambios) {
      if (target.matches?.('img')) ponerFoto(target);
      for (const el of addedNodes) if (el.nodeType === Node.ELEMENT_NODE) [el, ...el.querySelectorAll('img')].filter((x) => x.matches('img')).forEach(ponerFoto);
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
}

export const fotosEnCss = (css) => css.replace(EN_CSS, (todo, _, ruta) => (FOTOS[ruta] ? `url("${FOTOS[ruta]}")` : todo));

/** Al revés: un valor de CSS con las rutas de las fotos, como se escriben. */
export const conRutas = (valor) => (valor.includes('url(') ? Object.entries(FOTOS).reduce((v, [ruta, foto]) => v.replaceAll(foto, ruta).replaceAll(new URL(ruta, document.baseURI).href, ruta), valor) : valor);
