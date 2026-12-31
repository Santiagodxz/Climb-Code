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
const A_LA_VEZ = 6; // pruebas abiertas al mismo tiempo: todas comparten el procesador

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

let react = null; // ../react/react.js, cuando una página lo necesita
/** Las páginas de React tienen un archivo App.jsx. Las demás, sus partes: html, css y js. */
const esDeReact = (pagina) => 'App.jsx' in pagina;

const marcos = {};
/** El documento que se pone en cada marco: siempre el mismo, o el de React. La página le llega por mensaje. */
function documentoDelMarco(conReact) {
  const cual = conReact ? 'react' : 'comun';
  marcos[cual] ??= Promise.all([
    Promise.all([
      ...['../javascript/consola.js', './medidas.js', './simular.js', './fotos.js', './marco.js'].map(traer),
      ...(conReact ? [react.textoDeReact(), traer('../react/marco.js')] : []),
    ]),
    ...FOTOS.map(async (ruta) => { fotos[ruta] = `data:image/svg+xml;base64,${btoa(await traer(`../../${ruta}`))}`; }),
  ]).then(([partes]) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<title>Página de práctica</title><style>${ESTILO_BASE}</style><script>(function () {\nconst FOTOS = ${JSON.stringify(fotos)};\n`
    + `${partes.join('\n').replace(/^export /gm, '')}\n})();</script></head><body></body></html>`);
  marcos[cual].catch(() => { delete marcos[cual]; });
  return marcos[cual];
}

/** Baja lo que haga falta. Antes de esto no se puede abrir ninguna página. */
export async function preparar({ conReact = false } = {}) {
  if (conReact) react ??= await import('../react/react.js');
  await documentoDelMarco(conReact);
}

const oyentes = new WeakMap();
addEventListener('message', ({ source, data }) => { if (source) oyentes.get(source)?.(data); });

/** Un marco aislado que abre la página cada vez que se carga. `pagina()` es lo que se le envía y `alRecibir` escucha lo que cuenta. */
function crearMarco(titulo, pagina, alRecibir) {
  const el = document.createElement('iframe');
  el.title = titulo;
  el.setAttribute('sandbox', 'allow-scripts allow-forms');
  el.addEventListener('load', () => {
    if (!el.srcdoc) return;
    oyentes.set(el.contentWindow, alRecibir);
    el.contentWindow.postMessage({ tipo: 'abrir', ...pagina() }, '*');
  });
  const cargar = () => documentoDelMarco('modulos' in pagina()).then((texto) => { el.srcdoc = texto; });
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

/** Una página lista para el marco, o el error que no la deja abrir. Sabe explicar lo que le pase después. */
function leerPagina(pagina) {
  if (esDeReact(pagina)) {
    const leida = react.leer(pagina);
    return {
      error: leida.error,
      paraElMarco: leida.paraElMarco,
      explicar: (e) => react.explicarError(e, leida),
      aviso: (a) => react.explicarAvisoEn(a, leida),
      descuido: () => react.descuidoDe(pagina, leida),
      nombres: () => ({ ...react.ayudantesDe(pagina, leida), ...nombresDeEstilos(leida.paraElMarco.css) }),
    };
  }
  const p = completa(pagina);
  const { programa, js, error } = leerPrograma(p.js);
  return {
    error,
    paraElMarco: { html: p.html, css: p.css, js, completo: esCompleto(p.html) },
    explicar: (e) => explicarError(e, programa ?? { nodos: [] }),
    aviso: () => null, // solo React avisa
    descuido: () => descuidoDePagina(p, programa),
    nombres() {
      const documento = new DOMParser().parseFromString(p.html, 'text/html');
      return { ...ayudantes(programa, () => undefined), ...nombresDeEstilos(p.css), html: p.html, css: p.css, hay: (selector) => documento.querySelectorAll(selector).length };
    },
  };
}

// -------------------------------------------------------------- vista previa

/**
 * Una página que se puede usar. `avisar(tipo, dato)` cuenta lo que pasa en ella:
 * 'alto' (píxeles), 'titulo' (el de la pestaña), 'consola' (texto), 'error'
 * (explicado), 'aviso' (de React, explicado), 'nota' (texto) y 'limpiar' al abrirla de nuevo. Con `envios`, un
 * formulario cuenta qué datos mandaría en vez de recargar la página.
 */
export function crearPagina(titulo, { archivos = {}, avisar = () => {}, envios = false } = {}) {
  let actual = null;
  let oscuro = false;
  let guardado = {}; // lo que la página deja en localStorage dura mientras se ve esta pantalla
  const { el, cargar } = crearMarco(titulo, () => ({ ...actual.paraElMarco, envios, oscuro, servidor: archivos, guardado, enPrueba: false }), (datos) => {
    if (datos.tipo === 'alto') avisar('alto', datos.alto);
    if (datos.tipo === 'titulo') avisar('titulo', datos.titulo);
    if (datos.tipo === 'envio') avisar('nota', datos.datos ? `El navegador enviaría \`${datos.datos}\`.` : 'El formulario no enviaría ningún dato: a sus campos les falta el `name`.');
    if (datos.tipo === 'consola') avisar('consola', datos.texto);
    if (datos.tipo === 'error') avisar('error', actual.explicar(datos.error));
    if (datos.tipo === 'aviso') avisar('aviso', actual.aviso(datos));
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
      const leida = leerPagina(paginaNueva);
      if (leida.error && actual) return leida.error;
      actual = leida;
      abrirDeNuevo();
      return leida.error;
    },
    /** Muestra la página como en un equipo en modo oscuro, o en uno claro. */
    verOscuro(si) {
      oscuro = si;
      el.contentWindow?.postMessage({ tipo: 'preferir', que: { oscuro } }, '*');
    },
  };
}

/** Un descuido de la página, contado para quien aprende, o null. */
export const descuidoEn = (pagina) => leerPagina(pagina).descuido();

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

let abiertas = 0;
const enFila = [];
/** Espera un lugar libre, para que el reloj de una prueba no cuente lo que tardan las demás. */
async function conTurno(tarea) {
  if (abiertas < A_LA_VEZ) abiertas++;
  else await new Promise((seguir) => { enFila.push(seguir); }); // quien termina le deja su lugar
  try {
    return await tarea();
  } finally {
    if (enFila.length) enFila.shift()();
    else abiertas--;
  }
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
 * ({ en, mide }), o la consola si no se pide nada. `avisos` es lo que dijo React.
 * `guardado` es lo que ya había en localStorage: { clave: texto }.
 */
export async function probarPagina(pagina, pasos, { archivos = {}, guardado = {}, leer = null, envios = false } = {}) {
  const leida = leerPagina(pagina);
  if (leida.error) return { fallo: { paso: -1, error: leida.error }, texto: '', avisos: [] };
  const avisos = [];
  let hechos = 0;
  for (;;) {
    // «recarga» corta los pasos en tramos: cada uno abre la página otra vez con lo que se guardó.
    const corte = pasos.findIndex((x, i) => i >= hechos && x.tipo === 'recarga');
    const tramo = pasos.slice(hechos, corte < 0 ? undefined : corte);
    const abierta = { ...leida.paraElMarco, envios, servidor: archivos, guardado };
    const r = await conTurno(() => enMarcoNuevo(abierta, { pasos: tramo, leer }));
    avisos.push(...r.avisos.map(leida.aviso));
    if (r.fallo) {
      const { paso, error: suError, ...resto } = r.fallo;
      return { texto: r.texto, avisos, fallo: { ...resto, paso: hechos + paso, ...(suError && { error: leida.explicar(suError) }) } };
    }
    if (corte < 0) return { fallo: null, texto: r.texto, avisos };
    guardado = r.guardado;
    hechos = corte + 1;
  }
}

/** Si una página cumple unos pasos, escritos como en las lecciones. Si no, `ahora` cuenta qué pasó. */
export async function cumplePasos(pagina, pasos, archivos) {
  const leidos = leerPasos(pasos);
  const { fallo } = await probarPagina(pagina, leidos, { archivos });
  if (!fallo) return { ok: true };
  const { error, mensaje, esperado, obtenido, paso } = fallo;
  return { ok: false, ahora: error?.explicacion ?? mensaje ?? `En el paso «${describirPaso(leidos[paso])}» se espera \`${esperado}\` y se ve \`${obtenido || '(nada)'}\`.` };
}

const TARDO = { tipo: 'Tiempo agotado', linea: null, detalle: '', explicacion: 'Tu página tardó demasiado y la cerré. ¿Hay algo que se repite sin parar?' };

/** Cada prueba con sus pasos contados: hechos, el que falló y los que quedaron pendientes. */
async function correrPrueba(pagina, prueba, { archivos, envios }) {
  const pasos = leerPasos(prueba.pasos);
  const { fallo, avisos } = await probarPagina(pagina, pasos, { archivos: { ...archivos, ...prueba.archivos }, guardado: prueba.guardado, envios });
  const estado = (i) => (!fallo || i < fallo.paso ? 'bien' : i === fallo.paso ? 'mal' : 'pendiente');
  return { texto: prueba.texto, ok: !fallo, fallo, avisos, pasos: pasos.map((p, i) => ({ texto: describirPaso(p), estado: estado(i) })) };
}

/** Compara la página con cada prueba y cada condición del reto. */
export async function calificarPagina(pagina, { inicial, pruebas, revisiones = [], archivos = {} }) {
  const envios = !('js' in inicial) && !esDeReact(inicial); // sin un programa que lo atienda, un formulario envía sus datos
  const informe = { ok: false, error: null, pruebas: [], revisiones: [], aviso: null };
  const leida = leerPagina(pagina);
  if (leida.error) return { ...informe, error: leida.error };
  informe.aviso = leida.descuido();
  try {
    informe.pruebas = await Promise.all(pruebas.map((prueba) => correrPrueba(pagina, prueba, { archivos, envios })));
  } catch (e) {
    if (e.message !== 'tiempo') throw e;
    return { ...informe, error: TARDO };
  }
  informe.avisoDeReact = informe.pruebas.flatMap((p) => p.avisos)[0] ?? null;
  const nombres = leida.nombres();
  informe.revisiones = revisiones.map((revision) => ({ texto: revision.texto, ok: cumple(revision, nombres) }));
  informe.ok = informe.pruebas.every((x) => x.ok) && informe.revisiones.every((x) => x.ok);
  return informe;
}

/** Fuera de ClimbCode no está la carpeta de fotos, así que cada una va dentro del archivo. */
const conSusFotos = (texto) => texto.replace(/(["'(])(?:\.\/)?(imagenes\/[\w-]+\.svg)(?=["')])/g, (todo, antes, ruta) => (fotos[ruta] ? antes + fotos[ruta] : todo));

/** La página completa en un solo archivo, para abrirla fuera de ClimbCode. En React es null si tiene un error. */
export function enUnArchivo(titulo, pagina) {
  if (esDeReact(pagina)) {
    const junta = react.enUnPrograma(pagina);
    return junta && enUnDocumento(titulo, { html: '<div id="root"></div>', css: pagina['estilos.css'] ?? '', js: junta.programa, cabeza: junta.cabeza, tipo: ' type="text/babel" data-type="module"' });
  }
  return enUnDocumento(titulo, completa(pagina));
}

function enUnDocumento(titulo, { cabeza = '', tipo = '', ...partes }) {
  const [html, css, js] = ['html', 'css', 'js'].map((parte) => conSusFotos(partes[parte]));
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
</style>${cabeza && `\n${cabeza}`}
</head>
<body>
${html.trim()}
${js.trim() && `\n<script${tipo}>\n${seguro(js)}\n</script>\n`}</body>
</html>
`;
}
