// Vive dentro del marco de cada página de práctica, separado de ClimbCode: por
// eso el código de quien aprende no puede tocar su progreso. Habla con
// paginas.js por mensajes. No es un módulo: paginas.js lo pega en el marco,
// dentro de una función, después de consola.js, medidas.js, simular.js y fotos.js.
// En las páginas de React va además ../react/marco.js.

const MAX_VUELTAS = 200_000; // entre todos los bucles que se cumplen de una vez
const MAX_CITAS = 5000; // funciones de setTimeout y setInterval que se atienden en una prueba
const MAX_MOSTRADO = 4000; // letras de la consola que se ven debajo de la página
const MAX_ESPERA = 2000; // milisegundos que se espera a que cargue una imagen o cambie el ancho
const DEMORA_RED = 400; // milisegundos que tarda en responder el servidor de práctica
const DEMORA_LENTA = 1500;

const avisar = (tipo, datos = {}) => parent.postMessage({ ...datos, tipo }, '*');
const alTerminarTurno = window.setTimeout.bind(window);
/** Espera de verdad, no con el reloj de las pruebas, a que algo se cumpla o a que se acabe el plazo. */
async function esperarHasta(seCumple) {
  for (let i = 0; i < MAX_ESPERA / 5 && !seCumple(); i++) await new Promise((seguir) => { alTerminarTurno(seguir, 5); });
}
const definir = (nombre, value) => Object.defineProperty(window, nombre, { value, configurable: true, writable: true });

// ------------------------------------------------------------------- errores

class BucleSinFin extends Error {
  constructor(linea = null) { super(); this.linea = linea; }
}

const errores = [];
const perdidos = []; // lo que se buscó en la página y no estaba

/** Anota un error y lo cuenta. En React, `lugar` es el camino de componentes hasta donde pasó. */
function fallar(e, lugar = '') {
  const datos = e instanceof Error
    ? { sinFin: e instanceof BucleSinFin, nombre: e.name, mensaje: e.message.replace(/^Failed to execute 'append' on 'Element': (?=Identifier)/, ''), pila: String(e.stack), linea: e.linea ?? null, lugar }
    : { valor: linea([e]), lugar };
  const todos = [...document.querySelectorAll('*')];
  const error = { ...datos, perdidos: [...perdidos], ids: todos.map((x) => x.id).filter(Boolean), clases: [...new Set(todos.flatMap((x) => [...x.classList]))] };
  errores.push(error);
  avisar('error', { error });
}

addEventListener('error', (evento) => {
  if (!(evento instanceof ErrorEvent)) return;
  evento.preventDefault();
  fallar(evento.error ?? evento.message);
});
addEventListener('unhandledrejection', (evento) => { evento.preventDefault(); fallar(evento.reason); });

let vueltas = 0;
definir('__vuelta', (l) => {
  if (!vueltas) alTerminarTurno(() => { vueltas = 0; });
  if (++vueltas > MAX_VUELTAS) throw new BucleSinFin(l);
});

for (const [clase, metodo] of [[Document, 'querySelector'], [Element, 'querySelector'], [Document, 'getElementById']]) {
  const original = clase.prototype[metodo];
  clase.prototype[metodo] = function (buscado) {
    const encontrado = original.call(this, buscado);
    if (!encontrado) perdidos.push({ metodo, buscado: String(buscado) });
    if (perdidos.length > 20) perdidos.shift();
    return encontrado;
  };
}

// ------------------------------------------- lo que cambia respecto a la web

let consola = '';
const escribir = (...datos) => {
  // Un bucle sin fin puede escribir miles de líneas: con las primeras se entiende.
  const cabia = consola.length < MAX_MOSTRADO;
  if (consola.length < 20_000) consola += `${linea(datos)}\n`;
  if (cabia) avisar('consola', { texto: consola.length < MAX_MOSTRADO ? linea(datos) : '… y sigue' });
};
for (const nombre of ['log', 'info', 'warn', 'error', 'debug', 'table']) console[nombre] = escribir;
definir('alert', escribir);
definir('confirm', () => true);
definir('prompt', () => null);

/** localStorage no funciona en un marco aislado. Este guarda lo mismo y se lo cuenta a paginas.js. */
function crearAlmacen(datos, alCambiar) {
  const mapa = new Map(Object.entries(datos));
  const cambiar = (hacer) => { hacer(); alCambiar(Object.fromEntries(mapa)); };
  return {
    getItem: (clave) => mapa.get(String(clave)) ?? null,
    setItem: (clave, valor) => cambiar(() => mapa.set(String(clave), String(valor))),
    removeItem: (clave) => cambiar(() => mapa.delete(String(clave))),
    clear: () => cambiar(() => mapa.clear()),
    key: (i) => [...mapa.keys()][i] ?? null,
    get length() { return mapa.size; },
  };
}

let conectado = true;
const pedidos = []; // las rutas que ha pedido la página
/** Un servidor de práctica: responde lo que diga la lección, con una pequeña demora. Un archivo que se llama «lento» tarda más. */
const crearFetch = (servidor) => (direccion, { signal } = {}) => new Promise((resolver, rechazar) => {
  const ruta = String(direccion?.url ?? direccion).replace(/^\.?\//, '');
  pedidos.push(ruta);
  const respuesta = Object.entries(servidor).find(([r]) => r.replace(/^\.?\//, '') === ruta)?.[1];
  const cancelar = () => rechazar(signal.reason); // con un AbortController
  if (signal?.aborted) cancelar();
  else signal?.addEventListener('abort', cancelar);
  window.setTimeout(() => {
    if (!conectado) { rechazar(new TypeError('Failed to fetch')); return; }
    const existe = respuesta !== undefined;
    const cuerpo = existe ? respuesta : 'No encontrado';
    resolver({
      ok: existe, status: existe ? 200 : 404, statusText: existe ? 'OK' : 'Not Found', url: ruta,
      text: async () => cuerpo,
      json: async () => JSON.parse(cuerpo),
    });
  }, /lent[oa]/.test(ruta) ? DEMORA_LENTA : DEMORA_RED);
});

let probando = false;
let conEnvios = false; // en el curso de HTML, un formulario cuenta qué datos mandaría
let envio = null;
let seRecargo = false;
function recargar(motivo) {
  if (probando) seRecargo = true;
  else avisar('recarga', { motivo });
}
// Si la página no lo impide, un formulario la recarga y un enlace se va a otra parte.
addEventListener('submit', (evento) => {
  if (evento.defaultPrevented) return;
  evento.preventDefault();
  if (!conEnvios) { recargar('formulario'); return; }
  envio = [...new FormData(evento.target, evento.submitter)].map(([nombre, valor]) => `${nombre}=${valor}`).join(', ');
  avisar('envio', { datos: envio });
});
addEventListener('click', (evento) => {
  const destino = evento.target.closest?.('a[href]')?.getAttribute('href');
  if (destino === undefined || evento.defaultPrevented) return;
  evento.preventDefault();
  if (destino.startsWith('#')) document.getElementById(destino.slice(1))?.scrollIntoView();
  else avisar('enlace', { destino });
});

// -------------------------------------------------------- el reloj de prueba

const canal = new MessageChannel();
const unTurno = () => new Promise((seguir) => { canal.port1.onmessage = seguir; canal.port2.postMessage(0); });
/** Deja que terminen las promesas que ya están listas y, si la hay, el trabajo de React. */
async function respirar() {
  await unTurno();
  if (deReact) await esperarAReact(unTurno);
}

const citas = new Map();
let ahora = 0;
let atendidas = 0;
let enfocado = null;

/** En las pruebas nadie espera de verdad: el tiempo pasa cuando lo dice un paso. */
function ponerReloj() {
  let ultima = 0;
  const citar = (repite) => (f, espera = 0, ...datos) => {
    const cada = Math.max(Number(espera) || 0, repite ? 1 : 0);
    citas.set(++ultima, { f, datos, cuando: ahora + cada, cada: repite ? cada : null });
    return ultima;
  };
  const cancelar = (id) => { citas.delete(id); };
  definir('setTimeout', citar(false));
  definir('setInterval', citar(true));
  definir('clearTimeout', cancelar);
  definir('clearInterval', cancelar);
  definir('requestAnimationFrame', (f) => window.setTimeout(() => f(ahora), 16));
  definir('cancelAnimationFrame', cancelar);
  const comienzo = new Date(2026, 5, 21, 6, 0).getTime();
  const Original = Date;
  definir('Date', class Date extends Original {
    constructor(...datos) { super(...(datos.length ? datos : [comienzo + ahora])); }
    static now() { return comienzo + ahora; }
  });
  performance.now = () => ahora;
}

async function pasar(ms) {
  const hasta = ahora + ms;
  await respirar();
  for (;;) {
    const [id, cita] = [...citas].filter(([, c]) => c.cuando <= hasta).reduce((a, b) => (!a || b[1].cuando < a[1].cuando ? b : a), null) ?? [];
    if (!cita || errores.length) break;
    if (++atendidas > MAX_CITAS) { fallar(new BucleSinFin()); break; }
    ahora = Math.max(ahora, cita.cuando);
    if (cita.cada === null) citas.delete(id);
    else cita.cuando += cita.cada;
    try { if (typeof cita.f === 'function') cita.f(...cita.datos); } catch (e) { fallar(e); }
    await respirar();
  }
  ahora = hasta;
  await respirar(); // el aviso de una promesa fallida llega un poco después
}

// ----------------------------------------------------------------- los pasos

const limpio = (texto) => texto.replace(/\s+/g, ' ').trim();
const textoDe = (el) => limpio(el.matches('input, textarea, select') ? el.value : el.textContent);
const buscar = (selector) => [...document.querySelectorAll(selector)];
const noEsta = (selector) => ({ mensaje: `No encontré \`${selector}\` en la página.` });

/** Hace algo con el primer elemento, o explica por qué no se puede. */
const con = (accion) => (paso) => {
  const [el] = buscar(paso.selector);
  return el ? accion(el, paso) : noEsta(paso.selector);
};
/** Igual, pero con algo que una persona tocaría: debe verse y estar activo. */
const tocar = (accion) => con((el, paso) => {
  if (!seVe(el)) return { mensaje: `\`${paso.selector}\` está oculto, así que nadie podría usarlo.` };
  if (el.disabled) return { mensaje: `\`${paso.selector}\` está desactivado, así que no se puede usar.` };
  return accion(el, paso);
});
const comparar = (obtenido, esperado) => (obtenido === esperado ? null : { esperado, obtenido });
/** Mientras una imagen no carga, su lugar mide lo que mide su texto alternativo. */
const imagenLista = (img) => img.complete || new Promise((lista) => {
  for (const tipo of ['load', 'error']) img.addEventListener(tipo, lista, { once: true });
  alTerminarTurno(lista, MAX_ESPERA);
});
const imagenesListas = () => Promise.all(buscar('img').map(imagenLista));

/** Mide con lo que está a la vista. `otro` es con quién se compara. */
const midiendo = (tipo) => async (paso) => {
  await imagenesListas();
  const [suyos, otros] = [paso.selector, paso.otro].map((s) => (s ? buscar(s).filter(seVe) : []));
  if (!suyos.length) return noEsta(paso.selector);
  if (paso.otro && !otros.length) return noEsta(paso.otro);
  return MEDIR[tipo](suyos, paso, otros);
};

/** El marco mide lo que diga paginas.js: aquí se pide y se espera a que cambie. */
async function cambiarPantalla({ ancho }) {
  avisar('pantalla', { ancho });
  await esperarHasta(() => innerWidth === ancho);
}

/** Dos maneras de escribir lo mismo quedan iguales: así no importa cuál use quien aprende. */
function igualar(propiedad, valor) {
  if (propiedad === 'transform') return valor === 'matrix(1, 0, 0, 1, 0, 0)' ? 'none' : valor;
  if (propiedad === 'text-align') return ({ start: 'left', end: 'right' })[valor] ?? valor;
  return valor;
}

/** Lo que vale un estilo y lo que debería valer. `seudo` es '::before', por ejemplo. */
function compararEstilo(el, seudo, propiedad, texto) {
  // El navegador escribe los valores a su manera, así que se compara con un elemento igual.
  const modelo = seudo || !el.parentElement ? el.appendChild(document.createElement('span')) : el.parentElement.insertBefore(el.cloneNode(false), el);
  modelo.style.setProperty(propiedad, texto, 'important');
  // Un `content` con attr() puede venir por partes o ya unido, según el navegador.
  const valor = (estilo) => {
    const real = conRutas(estilo.getPropertyValue(propiedad).trim());
    return propiedad === 'content' ? real.replace(/attr\(\s*([\w-]+)\s*\)/g, (_, a) => JSON.stringify(el.getAttribute(a) ?? '')).replaceAll('" "', '') : igualar(propiedad, real);
  };
  const esperado = valor(getComputedStyle(modelo));
  modelo.remove();
  if (propiedad === 'color-scheme' && el === document.documentElement) return { esperado, obtenido: esquemaPropio() };
  const estilo = getComputedStyle(el, seudo);
  let obtenido = valor(estilo);
  // Con varios fondos, cada valor es una lista: se mira el de la imagen, que va con las sombras o los degradados.
  if (/^background-(size|position|repeat)$/.test(propiedad) && !esperado.includes(',') && obtenido.includes(',')) {
    const capas = estilo.backgroundImage.split(/,\s*(?=url\(|\w+-gradient\(|none)/);
    obtenido = obtenido.split(/,\s*/)[Math.max(0, capas.findIndex((capa) => capa.startsWith('url(')))] ?? obtenido;
  }
  return { esperado, obtenido };
}

/** Un color como se escribe en CSS: el navegador lo devuelve en rgb(). */
const conHex = (valor) => valor.replace(/rgb\((\d+), (\d+), (\d+)\)/g, (_, r, g, b) => `#${[r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`);
const lanzar = (el, tipo) => el.dispatchEvent(new Event(tipo, { bubbles: true }));
const escribirEn = (el, texto) => { marcarTocado(el); ponerValor(el, texto); lanzar(el, 'input'); lanzar(el, 'change'); };

/** Escribe el valor como lo hace el navegador. React vigila `el.value = …` para distinguir lo que pone él de lo que escribe una persona. */
function cambiarValor(el, texto) {
  const deSuClase = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
  if (deSuClase?.set) deSuClase.set.call(el, texto);
  else el.value = texto;
}

/** El navegador solo revisa minlength y maxlength cuando escribe una persona, así que aquí se revisan aparte. */
function ponerValor(el, texto) {
  cambiarValor(el, texto);
  if (!(el.minLength > 0 || el.maxLength > 0)) return;
  const cabe = !texto || (texto.length >= el.minLength && (el.maxLength < 0 || texto.length <= el.maxLength));
  el.setCustomValidity(cabe ? '' : 'El largo no es el que se pide.');
}

const ESTADOS = {
  desactivado: (el) => el.disabled,
  activo: (el) => !el.disabled,
  marcado: (el) => el.checked,
  'sin marcar': (el) => !el.checked,
  enfocado: (el) => el === enfocado,
};

const HACER = {
  pulsa: tocar((el) => {
    el.click();
    el.closest('label')?.control?.focus(); // con el mouse de verdad, la etiqueta lleva a su campo
  }),
  escribe: tocar((el, { texto }) => escribirEn(el, texto)),
  elige: tocar((el, { texto, selector }) => {
    const opciones = [...(el.options ?? [])];
    const elegida = opciones.find((o) => o.value === texto) ?? opciones.find((o) => limpio(o.text) === limpio(texto));
    return elegida ? escribirEn(el, elegida.value) : { mensaje: `\`${selector}\` no tiene ninguna opción «${texto}».` };
  }),
  tecla({ tecla, selector }) {
    const el = selector ? buscar(selector)[0] : document.body;
    if (!el) return { mensaje: `No encontré \`${selector}\` en la página.` };
    const datos = { key: tecla === 'Espacio' ? ' ' : tecla, bubbles: true, cancelable: true };
    const sigue = el.dispatchEvent(new KeyboardEvent('keydown', datos));
    el.dispatchEvent(new KeyboardEvent('keyup', datos));
    if (sigue && tecla === 'Enter' && el.matches('input')) el.form?.requestSubmit();
    if (sigue && ['Enter', 'Espacio'].includes(tecla) && el.matches('button')) el.click();
    return null;
  },
  envia: con((el) => { el.requestSubmit(); }),
  pasa: ({ ms }) => pasar(ms).then(() => null),
  desconecta: () => { conectado = false; },
  pantalla: cambiarPantalla,
  mouse: tocar((el) => { ponerMouse(el); }),
  manten: tocar((el) => { mantenerPulsado(el); }),
  enfoca: tocar((el) => { el.focus(); ponerFoco(el); }),
  baja: ({ cuanto }) => { scrollBy(0, cuanto); },
  prefiere: ({ que }) => { preferir({ [que]: true }); },

  ...Object.fromEntries(Object.keys(MEDIR).map((tipo) => [tipo, midiendo(tipo)])),
  cabe: () => imagenesListas().then(seSale),
  seenvia: ({ datos }) => (envio === null && datos !== null ? { mensaje: 'El formulario no se envió.' }
    : datos === null ? envio !== null && { mensaje: 'El formulario se envió, y no debía.' } : comparar(envio, datos)),
  valida: con((el, { texto, si }) => {
    const antes = el.value;
    ponerValor(el, texto);
    const acepta = el.checkValidity();
    ponerValor(el, antes);
    return acepta === si ? null : { mensaje: si ? `El campo rechaza ${texto === '' ? 'quedar vacío' : `«${texto}»`}, y debería aceptarlo.` : `El campo acepta ${texto === '' ? 'quedar vacío' : `«${texto}»`}, y debería rechazarlo.` };
  }),
  sale: con((el) => { enfocado = null; lanzar(el, 'focusout'); el.dispatchEvent(new Event('blur')); }),
  consola: ({ texto }) => comparar(limpio(consola), limpio(texto)),
  pestana: ({ texto }) => comparar(limpio(document.title), limpio(texto)),
  pedido: ({ ruta, veces }) => comparar(`${pedidos.filter((p) => p === ruta).length}`, `${veces}`),
  avisa: ({ texto }) => (avisosDeReact.some((a) => a.texto.includes(texto)) ? null : { esperado: `Un aviso con «${texto}»`, obtenido: avisosDeReact.map((a) => a.texto).join('\n') || 'ningún aviso' }),
  noavisa: () => (avisosDeReact.length ? { esperado: 'ningún aviso', obtenido: avisosDeReact.map((a) => a.texto).join('\n') } : null),
  hay: ({ selector, cuantos }) => comparar(String(buscar(selector).length), String(cuantos)),
  seve({ selector, si }) {
    const el = buscar(selector)[0];
    if (!el) return si ? noEsta(selector) : null;
    return comparar(seVe(el) ? 'se ve' : 'está oculto', si ? 'se ve' : 'está oculto');
  },
  clase: con((el, { clase, si }) => (el.classList.contains(clase) === si ? null
    : { esperado: `${si ? 'con' : 'sin'} la clase ${clase}`, obtenido: el.classList.length ? `clases: ${[...el.classList].join(', ')}` : 'sin clases' })),
  async estilo({ selector, propiedad, texto, si = true, todos = false }) {
    const [, base, seudo = null] = selector.match(/^(.*?)(::[\w-]+)?$/);
    const suyos = buscar(base);
    if (!suyos.length) return noEsta(base);
    await imagenesListas();
    for (const el of todos ? suyos : [suyos[0]]) {
      if (si && /^::(before|after)$/.test(seudo) && propiedad !== 'content' && ['none', 'normal'].includes(getComputedStyle(el, seudo).content)) {
        return { mensaje: `\`${selector}\` no aparece: le falta \`content\`.` };
      }
      const { esperado, obtenido } = compararEstilo(el, seudo, propiedad, texto);
      if ((obtenido === esperado) !== si) return { esperado: `${si ? '' : 'algo distinto a '}${propiedad}: ${texto}`, obtenido: `${propiedad}: ${conHex(obtenido)}` };
    }
    return null;
  },
  atributo: con((el, { atributo, texto }) => (el.getAttribute(atributo) === texto ? null
    : { esperado: texto === null ? `sin ${atributo}` : `${atributo}="${texto}"`, obtenido: el.hasAttribute(atributo) ? `${atributo}="${el.getAttribute(atributo)}"` : `sin ${atributo}` })),
  esta: con((el, { como }) => (ESTADOS[como](el) ? null : { mensaje: `Debería estar ${como}.` })),
  contiene: con((el, { texto, si }) => (textoDe(el).includes(limpio(texto)) === si ? null : { esperado: `${si ? 'algo con' : 'algo sin'} «${texto}»`, obtenido: textoDe(el) })),
  dicen({ selector, textos }) {
    const suyos = buscar(selector).map(textoDe);
    return suyos.length ? comparar(suyos.join('\n'), textos.map(limpio).join('\n')) : { mensaje: `No encontré ningún \`${selector}\` en la página.` };
  },
  dice: con((el, { texto }) => comparar(textoDe(el), limpio(texto))),
};

/** Lo que se lee al final de una prueba: un texto, una medida, cuántos hay, el aspecto completo o la consola. */
const LEER = {
  texto: ([el]) => el && textoDe(el),
  ancho: ([el]) => el && String(Math.round(rect(el).width * 100) / 100),
  alto: ([el]) => el && String(Math.round(rect(el).height * 100) / 100),
  cuantos: (todos) => String(todos.length),
  retrato: () => imagenesListas().then(retrato),
};

/** Cumple los pasos en orden y se detiene en el primero que falle. Al final lee lo que se pida. */
async function probar({ pasos, leer }) {
  const detener = (paso) => {
    if (errores.length) return { paso, error: errores[0] };
    if (seRecargo) return { paso, mensaje: 'La página se recargó y perdió todo. Al enviar un formulario pasa eso, a menos que lo impidas con `evento.preventDefault()`.' };
    return null;
  };
  await pasar(0);
  let fallo = detener(-1);
  for (let i = 0; i < pasos.length && !fallo; i++) {
    vueltas = 0;
    const problema = await HACER[pasos[i].tipo](pasos[i]);
    await pasar(0);
    fallo = detener(i) ?? (problema && { paso: i, ...problema });
  }
  return { fallo, avisos: deReact ? avisosDeReact : [], texto: leer ? await LEER[leer.mide ?? 'texto'](buscar(leer.en ?? 'body')) : consola };
}

// ------------------------------------------------------------------- arranque

const hojaDe = (texto) => Object.assign(document.createElement('style'), { textContent: fotosEnCss(texto) });
const agregarEstilos = (texto) => document.head.append(hojaDe(texto));

/** Un documento completo trae su propio `<head>`, y su CSS solo vale si lo enlaza. */
function ponerDocumento(html, css) {
  const suyo = new DOMParser().parseFromString(html, 'text/html');
  for (const propio of document.querySelectorAll('title, meta[charset], meta[name="viewport"]')) propio.remove();
  document.documentElement.removeAttribute('lang');
  for (const parte of ['documentElement', 'body']) for (const { name, value } of suyo[parte].attributes) document[parte].setAttribute(name, value);
  for (const enlace of suyo.head.querySelectorAll('link[rel="stylesheet"]')) enlace.replaceWith(hojaDe(/^(\.\/)?estilos\.css$/.test(enlace.getAttribute('href')) ? css : ''));
  document.head.append(...suyo.head.children);
  document.body.innerHTML = suyo.body.innerHTML;
  avisar('titulo', { titulo: document.title });
}

/** Corre un programa aquí mismo, como si estuviera escrito en la página. */
function ejecutar(js) {
  const programa = document.createElement('script');
  programa.textContent = js;
  document.head.append(programa);
  programa.remove();
}

let deReact = false;
function abrir({ html = '', css, js, modulos, completo, envios, oscuro = false, servidor, guardado, enPrueba }) {
  probando = enPrueba;
  conEnvios = envios;
  deReact = Boolean(modulos);
  if (enPrueba) {
    ponerReloj();
    // El foco se anota sin moverlo: si no, se lo quitaría al editor.
    HTMLElement.prototype.focus = function () { enfocado = this; this.dispatchEvent(new Event('focus')); lanzar(this, 'focusin'); };
    addEventListener('invalid', (evento) => evento.preventDefault(), true); // igual con un campo mal lleno
    agregarEstilos('*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; scroll-behavior: auto !important; } html { scrollbar-width: none; }');
  }
  definir('localStorage', crearAlmacen(guardado, (datos) => avisar('guardado', { datos })));
  definir('sessionStorage', crearAlmacen({}, () => {}));
  definir('fetch', crearFetch(servidor));

  // En las páginas con programa los campos ya vienen con la letra de la página. En las demás eso se aprende.
  if (!envios) agregarEstilos('button, input, select, textarea { font: inherit; }');
  if (completo) ponerDocumento(html, css);
  else {
    agregarEstilos(css);
    document.body.innerHTML = html;
  }
  ponerFotos();
  prepararReglas();
  preferir({ oscuro });
  if (deReact) montarReact(modulos);
  else ejecutar(js);
  document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
  dispatchEvent(new Event('load'));
}


const medir = () => avisar('alto', { alto: document.documentElement.offsetHeight });

addEventListener('message', async ({ data, source }) => {
  if (source !== parent) return;
  if (data.tipo === 'abrir') {
    // Un marco recién puesto mide cero por un instante, sobre todo si el equipo está ocupado. Así nada se vería.
    if (data.enPrueba) await esperarHasta(() => innerWidth > 0);
    abrir(data);
    if (data.enPrueba) avisar('resultado', await probar(data));
    else { medir(); new ResizeObserver(medir).observe(document.documentElement); }
  }
  if (data.tipo === 'preferir') preferir(data.que);
});
