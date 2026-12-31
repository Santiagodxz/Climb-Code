// Vive en el marco de las páginas de React, junto a ../paginas/marco.js. Hace lo
// que en un proyecto hace main.jsx: junta los archivos y pone <App /> en la página.
// REACT trae los módulos de React, cada uno como una función sin ejecutar.

const MAX_TRABAJOS = 3000; // veces que React puede volver a trabajar mientras se cumple un paso
let trabajos = 0; // los que React dejó para después y no ha hecho
let seguidos = 0;
let detenido = false;

/** React reparte su trabajo con esta función. Así se sabe cuándo terminó, y se puede parar. */
function dejarParaDespues(trabajo) {
  trabajos++;
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    trabajos--;
    if (!detenido) trabajo();
  };
  port2.postMessage(0);
}

/** Espera a que React termine lo que dejó pendiente. */
async function esperarAReact(respirar) {
  for (seguidos = 0; trabajos > 0 && !detenido; seguidos++) {
    if (seguidos > MAX_TRABAJOS) { detener(new Error('Maximum update depth exceeded.')); break; }
    await respirar();
  }
}

function detener(error) {
  detenido = true;
  fallar(error, lugarEnReact());
}

// -------------------------------------------------------- lo que avisa React

const avisosDeReact = [];

/** Los avisos de React llegan como a una consola: un texto con `%s` y lo que va en cada uno. */
function anotarAviso(formato, ...datos) {
  let i = 0;
  const texto = String(formato).replace(/%[so]/g, () => String(datos[i++]));
  if (/^Maximum update depth exceeded/.test(texto)) { detener(new Error(texto)); return; }
  if (/^Invalid hook call/.test(texto)) return; // después siempre viene el error, que dice dónde
  const aviso = { texto, pila: lugarEnReact() };
  if (avisosDeReact.some((a) => a.texto === texto)) return;
  avisosDeReact.push(aviso);
  avisar('aviso', aviso);
}

// React usa la consola de la página, salvo para avisar. Lo que escribe quien aprende no pasa por aquí.
const consolaDeReact = new Proxy(console, { get: (consola, cual) => (cual === 'error' || cual === 'warn' ? anotarAviso : consola[cual]) });

// ------------------------------------------------------------------- módulos

const deNpm = {}; // 'react', 'react-dom'…
function traerDeNpm(nombre) {
  if (deNpm[nombre]) return deNpm[nombre].exports;
  const modulo = deNpm[nombre] = { exports: {} };
  REACT[nombre](modulo, modulo.exports, traerDeNpm, consolaDeReact, dejarParaDespues, { env: { NODE_ENV: 'development' } });
  return modulo.exports;
}

/** Dónde va React en este momento: qué componente puso a cuál. */
const lugarEnReact = () => deNpm.react?.exports.captureOwnerStack?.() ?? '';

const archivos = {}; // los de quien aprende: { crear, entrega }
definir('__modulo', (nombre, crear) => { archivos[nombre] = { crear, entrega: null }; });

/** Lo que entrega un import. Los archivos ya están revisados, así que aquí no falta ninguno. */
function traer(ruta) {
  if (ruta in REACT) {
    const todo = traerDeNpm(ruta);
    return { ...todo, default: todo };
  }
  const nombre = [ruta.slice(2), `${ruta.slice(2)}.jsx`, `${ruta.slice(2)}.js`].find((n) => n in archivos);
  if (!nombre) return {}; // un import de estilos: ya están puestos
  const archivo = archivos[nombre];
  if (!archivo.entrega) {
    archivo.entrega = {};
    archivo.crear(traer, traerLuego, archivo.entrega, crearElemento, traerDeNpm('react').Fragment);
  }
  return archivo.entrega;
}

/** import('./Mapa.jsx') trae el archivo cuando hace falta, y tarda lo mismo que un pedido. */
const traerLuego = (ruta) => new Promise((resolver, rechazar) => {
  window.setTimeout(() => { try { resolver(traer(ruta)); } catch (e) { rechazar(e); } }, DEMORA_RED);
});

/** Lo que hace cada etiqueta: `key` va aparte de las props. */
function crearElemento(tipo, { key, ...props }, varios = false) {
  const { jsx, jsxs } = traerDeNpm('react/jsx-runtime');
  return key === undefined ? (varios ? jsxs : jsx)(tipo, props) : (varios ? jsxs : jsx)(tipo, props, key);
}

/** Pone <App /> en la página, como haría main.jsx. */
function montarReact(modulos) {
  const raiz = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }));
  const { createRoot } = traerDeNpm('react-dom/client');
  for (const js of modulos) ejecutar(js);
  try {
    const App = traer('./App.jsx').default;
    createRoot(raiz, {
      onUncaughtError: (e, { componentStack }) => fallar(e, `${lugarEnReact()}\n${componentStack}`),
      onCaughtError: () => {}, // lo atrapó una barrera de error: la página ya lo muestra
      onRecoverableError: () => {},
    }).render(crearElemento(App, {}));
  } catch (e) { fallar(e); }
}
