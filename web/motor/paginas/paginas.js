// Abre, prueba y califica las páginas web de los ejercicios. Cada página vive en
// un marco aislado (marco.js), sin acceso a ClimbCode ni al progreso guardado.
import { cumple } from '../comun.js';
import { analizar, ayudantes, vigilarBucles } from '../javascript/calificador.js';
import { describirSintaxis } from '../javascript/errores.js';
import { ARCHIVO, descuidoDePagina, explicarError } from './descuidos.js';
import { nombresDeEstilos } from './estilos.js';
import { esCompleto } from './marcado.js';
import { describirPaso, leerPasos } from './pasos.js';

const LIMITE = 8000; // milisegundos reales que puede tardar una prueba

// Lo mínimo para que una página sin CSS se vea bien. El resto lo pone quien aprende.
const LETRA_DE_CAMPOS = 'button, input, select, textarea { font: inherit; }'; // marco.js pone lo mismo
const ESTILO_BASE = `
  :root { color-scheme: light; }
  body { margin: 16px; background: #fff; color: #1c1f22; font: 16px/1.5 system-ui, sans-serif; }
`;

const FOTOS = ['colibri', 'frailejon', 'laguna', 'nevado', 'puente', 'refugio'].map((nombre) => `imagenes/${nombre}.svg`);
const fotos = {}; // cada ruta con su foto, escrita como una dirección que no necesita servidor

async function traer(ruta) {
  const respuesta = await fetch(new URL(ruta, import.meta.url));
  if (!respuesta.ok) throw new Error(`No pude leer ${ruta}`);
  return respuesta.text();
}

let marco = null;
/** El documento que se pone en cada marco: siempre el mismo. La página le llega por mensaje. */
function documentoDelMarco() {
  marco ??= Promise.all([
    Promise.all(['../javascript/consola.js', './medidas.js', './simular.js', './fotos.js', './marco.js'].map(traer)),
    ...FOTOS.map(async (ruta) => { fotos[ruta] = `data:image/svg+xml;base64,${btoa(await traer(`../../${ruta}`))}`; }),
  ]).then(([partes]) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<title>Página de práctica</title><style>${ESTILO_BASE}</style><script>(function () {\nconst FOTOS = ${JSON.stringify(fotos)};\n`
    + `${partes.join('\n').replace(/^export /gm, '')}\n})();</script></head><body></body></html>`);
  marco.catch(() => { marco = null; });
  return marco;
}

export const preparar = () => documentoDelMarco().then(() => {});

const oyentes = new WeakMap();
addEventListener('message', ({ source, data }) => { if (source) oyentes.get(source)?.(data); });

/** Un marco aislado que abre la página cada vez que se carga. `alRecibir` escucha lo que cuenta. */
function crearMarco(titulo, pagina, alRecibir) {
  const el = document.createElement('iframe');
  el.title = titulo;
  el.setAttribute('sandbox', 'allow-scripts allow-forms');
  el.addEventListener('load', () => {
    if (!el.srcdoc) return;
    oyentes.set(el.contentWindow, alRecibir);
    el.contentWindow.postMessage({ tipo: 'abrir', ...pagina() }, '*');
  });
  const cargar = () => documentoDelMarco().then((texto) => { el.srcdoc = texto; });
  return { el, cargar };
}

/** Lee el programa de la página. Si está mal escrito, trae el error en vez del código listo para usar. */
function leerPrograma(js) {
  try {
    const programa = analizar(js);
    return { programa, js: `'use strict';${vigilarBucles(programa)}\n//# sourceURL=${ARCHIVO}`, error: null };
  } catch (e) {
    return { programa: null, js: '', error: describirSintaxis(e, js) };
  }
}

const completa = ({ html = '', css = '', js = '' }) => ({ html, css, js });

// -------------------------------------------------------------- vista previa

/**
 * Una página que se puede usar. `avisar(tipo, dato)` cuenta lo que pasa en ella:
 * 'alto' (píxeles), 'titulo' (el de la pestaña), 'consola' (texto), 'error'
 * (explicado), 'nota' (texto) y 'limpiar' al abrirla de nuevo. Con `envios`, un
 * formulario cuenta qué datos mandaría en vez de recargar la página.
 */
export function crearPagina(titulo, { archivos = {}, avisar = () => {}, envios = false } = {}) {
  let actual = null;
  let oscuro = false;
  let guardado = {}; // lo que la página deja en localStorage dura mientras se ve esta pantalla
  const { el, cargar } = crearMarco(titulo, () => ({ html: actual.html, css: actual.css, js: actual.js, completo: esCompleto(actual.html), envios, oscuro, servidor: archivos, guardado, enPrueba: false }), (datos) => {
    if (datos.tipo === 'alto') avisar('alto', datos.alto);
    if (datos.tipo === 'titulo') avisar('titulo', datos.titulo);
    if (datos.tipo === 'envio') avisar('nota', datos.datos ? `El navegador enviaría \`${datos.datos}\`.` : 'El formulario no enviaría ningún dato: a sus campos les falta el `name`.');
    if (datos.tipo === 'consola') avisar('consola', datos.texto);
    if (datos.tipo === 'error') avisar('error', explicarError(datos.error, actual.programa));
    if (datos.tipo === 'guardado') guardado = datos.datos;
    if (datos.tipo === 'enlace') avisar('nota', `En una página de verdad, este enlace llevaría a \`${datos.destino}\`.`);
    if (datos.tipo === 'recarga') {
      abrirDeNuevo();
      avisar('nota', 'El formulario recargó la página, como hace siempre el navegador. Para impedirlo se usa `evento.preventDefault()`.');
    }
  });
  function abrirDeNuevo() {
    if (!actual) return;
    avisar('limpiar');
    cargar().catch((e) => avisar('nota', `No pude abrir la página: ${e.message}`));
  }
  return {
    el,
    abrirDeNuevo,
    /** Muestra la página. Si el programa está mal escrito, devuelve el error y deja la que había. */
    abrir(paginaNueva) {
      const p = completa(paginaNueva);
      const leido = leerPrograma(p.js);
      if (leido.error && actual) return leido.error;
      actual = { ...p, js: leido.js, programa: leido.programa ?? { nodos: [] } };
      abrirDeNuevo();
      return leido.error;
    },
    /** Muestra la página como en un equipo en modo oscuro, o en uno claro. */
    verOscuro(si) {
      oscuro = si;
      el.contentWindow?.postMessage({ tipo: 'preferir', que: { oscuro } }, '*');
    },
    descuido: (pagina) => descuidoDePagina(completa(pagina), leerPrograma(pagina.js ?? '').programa),
  };
}

// ------------------------------------------------------------------- pruebas

/** Los marcos de prueba se dibujan fuera de la pantalla, porque algunos pasos miran cómo se ve la página. */
function bodega() {
  let el = document.querySelector('.bodega-de-paginas');
  if (!el) {
    el = Object.assign(document.createElement('div'), { className: 'bodega-de-paginas' });
    el.style.cssText = 'position: fixed; left: -4000px; top: 0; width: 800px; height: 600px; overflow: hidden;';
    el.setAttribute('aria-hidden', 'true');
    document.body.append(el);
  }
  return el;
}

/** Abre la página en un marco nuevo, cumple los pasos y lo cierra. */
async function enMarcoNuevo(pagina, pedido) {
  let { guardado } = pagina;
  let reloj;
  let abierto;
  function darAncho(px) {
    abierto.el.style.width = `${px}px`;
    abierto.el.getBoundingClientRect(); // el marco se entera ya mismo, sin esperar a que se dibuje la página
  }
  try {
    const resultado = await new Promise((resolver, rechazar) => {
      abierto = crearMarco('Prueba', () => ({ ...pagina, ...pedido, enPrueba: true }), (datos) => {
        if (datos.tipo === 'guardado') guardado = datos.datos;
        if (datos.tipo === 'pantalla') darAncho(datos.ancho);
        if (datos.tipo === 'resultado') resolver(datos);
      });
      abierto.el.tabIndex = -1;
      abierto.el.style.cssText = 'position: absolute; height: 600px; border: 0;';
      reloj = setTimeout(() => rechazar(new Error('tiempo')), LIMITE);
      abierto.cargar().then(() => {
        bodega().append(abierto.el);
        darAncho(800);
      }).catch(rechazar);
    });
    return { ...resultado, guardado };
  } finally {
    clearTimeout(reloj);
    abierto.el.remove();
  }
}

/**
 * Cumple los pasos y dice cuál falló, si alguno: { paso, mensaje | esperado y obtenido | error }.
 * El paso -1 es abrir la página. `texto` es lo que se lee al final, según `leer`
 * ({ en, mide }), o la consola si no se pide nada.
 */
export async function probarPagina(pagina, pasos, { archivos = {}, leer = null, envios = false } = {}) {
  const p = completa(pagina);
  const { programa, js, error } = leerPrograma(p.js);
  if (error) return { fallo: { paso: -1, error }, texto: '' };
  let guardado = {};
  let hechos = 0;
  for (;;) {
    // «recarga» corta los pasos en tramos: cada uno abre la página otra vez con lo que se guardó.
    const corte = pasos.findIndex((x, i) => i >= hechos && x.tipo === 'recarga');
    const tramo = pasos.slice(hechos, corte < 0 ? undefined : corte);
    const r = await enMarcoNuevo({ ...p, js, completo: esCompleto(p.html), envios, servidor: archivos, guardado }, { pasos: tramo, leer });
    if (r.fallo) {
      const { paso, error: suError, ...resto } = r.fallo;
      return { texto: r.texto, fallo: { ...resto, paso: hechos + paso, ...(suError && { error: explicarError(suError, programa) }) } };
    }
    if (corte < 0) return { fallo: null, texto: r.texto };
    guardado = r.guardado;
    hechos = corte + 1;
  }
}

const TARDO = { tipo: 'Tiempo agotado', linea: null, detalle: '', explicacion: 'Tu página tardó demasiado y la cerré. ¿Hay algo que se repite sin parar?' };

/** Cada prueba con sus pasos contados: hechos, el que falló y los que quedaron pendientes. */
async function correrPrueba(pagina, prueba, { archivos, envios }) {
  const pasos = leerPasos(prueba.pasos);
  const { fallo } = await probarPagina(pagina, pasos, { archivos: { ...archivos, ...prueba.archivos }, envios });
  const estado = (i) => (!fallo || i < fallo.paso ? 'bien' : i === fallo.paso ? 'mal' : 'pendiente');
  return { texto: prueba.texto, ok: !fallo, fallo, pasos: pasos.map((p, i) => ({ texto: describirPaso(p), estado: estado(i) })) };
}

/** Compara la página con cada prueba y cada condición del reto. */
export async function calificarPagina(pagina, { inicial, pruebas, revisiones = [], archivos = {} }) {
  const p = completa(pagina);
  const envios = !('js' in inicial); // sin un programa que lo atienda, un formulario envía sus datos
  const informe = { ok: false, error: null, pruebas: [], revisiones: [], aviso: null };
  const { programa, error } = leerPrograma(p.js);
  if (error) return { ...informe, error };
  informe.aviso = descuidoDePagina(p, programa);
  try {
    informe.pruebas = await Promise.all(pruebas.map((prueba) => correrPrueba(p, prueba, { archivos, envios })));
  } catch (e) {
    if (e.message !== 'tiempo') throw e;
    return { ...informe, error: TARDO };
  }
  const documento = new DOMParser().parseFromString(p.html, 'text/html');
  const nombres = { ...ayudantes(programa, () => undefined), ...nombresDeEstilos(p.css), html: p.html, css: p.css, hay: (selector) => documento.querySelectorAll(selector).length };
  informe.revisiones = revisiones.map((revision) => ({ texto: revision.texto, ok: cumple(revision, nombres) }));
  informe.ok = informe.pruebas.every((x) => x.ok) && informe.revisiones.every((x) => x.ok);
  return informe;
}

/** Fuera de ClimbCode no está la carpeta de fotos, así que cada una va dentro del archivo. */
const conSusFotos = (texto) => texto.replace(/(["'(])(?:\.\/)?(imagenes\/[\w-]+\.svg)(?=["')])/g, (todo, antes, ruta) => (fotos[ruta] ? antes + fotos[ruta] : todo));

/** La página completa en un solo archivo, para abrirla fuera de ClimbCode. */
export function enUnArchivo(titulo, pagina) {
  const [html, css, js] = ['html', 'css', 'js'].map((parte) => conSusFotos(completa(pagina)[parte]));
  const seguro = (texto) => texto.trim().replace(/<\/(script|style)/gi, '<\\/$1');
  const base = `${ESTILO_BASE.trim().replace(/^ +/gm, '')}${js.trim() ? `\n${LETRA_DE_CAMPOS}` : ''}`;
  if (esCompleto(html)) {
    const estilos = `<style>\n${base}\n\n${seguro(css)}\n</style>`;
    return html.replace(/<link\b[^>]*\bhref\s*=\s*["']?(\.\/)?estilos\.css["']?[^>]*>/i, () => estilos);
  }
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
<style>
${base}

${seguro(css)}
</style>
</head>
<body>
${html.trim()}
${js.trim() && `\n<script>\n${seguro(js)}\n</script>\n`}</body>
</html>
`;
}
