// Habla con el hilo que ejecuta Python. Atiende una petición a la vez.
const LIMITE_MS = 6000;

let trabajador = null;
let listo = null;
let cola = Promise.resolve();
let contador = 0;

export class TiempoAgotado extends Error {}
export class SinPython extends Error {}

/** Empieza a cargar Python; la primera vez descarga unos megas. */
export function preparar() {
  if (trabajador) return listo;
  trabajador = new Worker('motor/trabajador.js');
  const este = trabajador;
  listo = new Promise((resolver, rechazar) => {
    este.addEventListener('message', ({ data }) => {
      if (data.tipo === 'listo') resolver();
      if (data.tipo === 'fallo') rechazar(new SinPython(data.mensaje));
    });
    este.addEventListener('error', (e) => rechazar(new SinPython(e.message)));
  });
  listo.catch(() => { if (trabajador === este) apagar(); });
  return listo;
}

function apagar() {
  trabajador?.terminate();
  trabajador = null;
}

export function pedir(peticion) {
  const turno = cola.then(() => atender(peticion));
  cola = turno.catch(() => {});
  return turno;
}

async function atender(peticion) {
  await preparar();
  const id = ++contador;
  const actual = trabajador;
  return new Promise((resolver, rechazar) => {
    const reloj = setTimeout(() => {
      apagar();
      preparar().catch(() => {});
      rechazar(new TiempoAgotado());
    }, LIMITE_MS);
    actual.addEventListener('message', function escuchar({ data }) {
      if (data.id !== id) return;
      clearTimeout(reloj);
      actual.removeEventListener('message', escuchar);
      if (data.falla) rechazar(new Error(data.falla));
      else resolver(data.respuesta);
    });
    actual.postMessage({ id, peticion });
  });
}

export const ejecutar = (codigo, { entrada = '', archivos = {} } = {}) => pedir({ tipo: 'ejecutar', codigo, entrada, archivos });

export const calificar = (codigo, reto) =>
  pedir({ tipo: 'calificar', codigo, pruebas: reto.pruebas, revisiones: reto.revisiones ?? [], archivos: reto.archivos ?? {} });

/** Explica en español por qué no se pudo ejecutar algo. */
export function explicarFalla(error) {
  if (error instanceof TiempoAgotado) {
    return 'Tu programa tardó demasiado y lo detuve. ¿Hay algo que se repite sin parar?';
  }
  if (error instanceof SinPython) {
    return 'No pude cargar Python. Revisa tu conexión a internet y vuelve a intentarlo.';
  }
  return `Algo falló al ejecutar el código: ${error.message}`;
}
