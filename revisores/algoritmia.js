// Revisa los dibujos de Algoritmia: los que están escritos en las lecciones y los
// que hace cada programa paso a paso. Los programas los ejecuta verificar.py.
import { formato } from '/js/formato.js';
import { leerRastro, tablaRastro } from '/js/dibujos.js';
import { crearPasos } from '/js/pasos.js';
import { leerTabla, tabla } from '/js/tablas.js';
import { cargarCurso, exigir } from './comun.js';

const MARGEN = 1; // lo que un texto puede pasarse de su dibujo, en píxeles

/** Ningún texto se sale de su dibujo ni pisa a otro. */
function revisarMedidas(donde, lugar) {
  for (const svg of lugar.querySelectorAll('svg[role="img"]')) {
    const hoja = svg.getBoundingClientRect();
    const textos = [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim()).map((t) => ({ que: t.textContent, ...t.getBoundingClientRect().toJSON() }));
    for (const t of textos) {
      exigir(t.left >= hoja.left - MARGEN && t.right <= hoja.right + MARGEN && t.top >= hoja.top - MARGEN && t.bottom <= hoja.bottom + MARGEN, donde, `«${t.que}» se sale del dibujo ${svg.getAttribute('aria-label')}`);
    }
    for (const [i, a] of textos.entries()) {
      const b = textos.slice(i + 1).find((x) => Math.min(a.right, x.right) - Math.max(a.left, x.left) > 2 && Math.min(a.bottom, x.bottom) - Math.max(a.top, x.top) > 5);
      exigir(!b, donde, `«${a.que}» y «${b?.que}» se pisan en el dibujo ${svg.getAttribute('aria-label')}`);
    }
  }
}

/** Dibuja algo en la página y lo revisa. Si no se puede dibujar, anota por qué. */
function dibujar(donde, hacer) {
  try {
    document.body.replaceChildren(...[hacer()].flat());
    revisarMedidas(donde, document.body);
  } catch (e) {
    exigir(false, donde, `no se puede dibujar: ${e.message}`);
  }
}

const conDibujos = (texto) => formato(texto, { alTabla: (t, titulo) => tabla(leerTabla(t), titulo) });

function revisarRecorrido({ donde, codigo, lenguaje, vista, informe }) {
  dibujar(`${donde}, paso a paso`, () => crearPasos(informe, { codigo, lenguaje, vista, nombre: lenguaje }));
  const barra = document.querySelector('.paso-barra');
  if (!barra) return exigir(false, donde, 'no hay pasos que mostrar');
  for (let i = 1; i <= Number(barra.max); i++) {
    try {
      barra.value = String(i);
      barra.dispatchEvent(new Event('input'));
      revisarMedidas(`${donde}, paso ${i}`, document.body);
    } catch (e) {
      return exigir(false, donde, `el paso ${i} no se puede dibujar: ${e.message}`);
    }
    if (/undefined|NaN|\[object/.test(document.body.textContent)) return exigir(false, donde, `el paso ${i} muestra algo que no es un dato: ${document.querySelector('.paso-estado').textContent}`);
  }
  return null;
}

/** Pone los estilos y las letras de la plataforma, para medir lo mismo que se ve. */
async function comoEnLaPagina() {
  const inicio = new DOMParser().parseFromString(await (await fetch('/index.html')).text(), 'text/html');
  await Promise.all([...inicio.querySelectorAll('link[rel="stylesheet"]')].map((l) => new Promise((listo) => {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL(l.getAttribute('href'), `${location.origin}/`), onload: listo, onerror: listo }));
  })));
  await Promise.all(['500 15px "Red Hat Text"', '500 15px "Red Hat Mono"'].map((letra) => document.fonts.load(letra)));
}

export async function revisarAlgoritmia() {
  await comoEnLaPagina();
  const { capitulos } = await cargarCurso('algoritmia');
  for (const capitulo of capitulos) {
    for (const leccion of capitulo.lecciones) {
      const donde = `${capitulo.id}/${leccion.id}`;
      dibujar(`${donde} teoría`, () => conDibujos(leccion.teoria));
      for (const [i, p] of leccion.preguntas.entries()) {
        if (p.dibujo) dibujar(`${donde} pregunta ${i + 1}`, () => formato(p.dibujo));
        if (p.rastro) dibujar(`${donde} pregunta ${i + 1}`, () => tablaRastro(leerRastro(p.rastro)));
      }
      for (const cual of ['reto', 'extra']) if (leccion[cual]) dibujar(`${donde} ${cual}`, () => conDibujos(leccion[cual].enunciado));
    }
  }
  for (const recorrido of await (await fetch('/pasos.json')).json()) revisarRecorrido(recorrido);
}
