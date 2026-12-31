// Habla con los hilos que ejecutan código: uno por lenguaje.
export class TiempoAgotado extends Error {}
export class SinMotor extends Error {}

/** Un motor atiende una petición a la vez. Si un programa no termina, se cierra su hilo y se abre otro. */
function crearMotor(nombre, archivo, limite) {
  let trabajador = null;
  let listo = null;
  let cola = Promise.resolve();
  let contador = 0;

  /** Empieza a cargar el lenguaje. Python descarga unos megas la primera vez. */
  function preparar() {
    if (trabajador) return listo;
    trabajador = new Worker(archivo, { type: 'module' });
    const este = trabajador;
    listo = new Promise((resolver, rechazar) => {
      const fallar = (mensaje) => rechazar(Object.assign(new SinMotor(mensaje), { nombre }));
      este.addEventListener('message', ({ data }) => {
        if (data.tipo === 'listo') resolver();
        if (data.tipo === 'fallo') fallar(data.mensaje);
      });
      este.addEventListener('error', (e) => fallar(e.message));
    });
    listo.catch(() => { if (trabajador === este) apagar(); });
    return listo;
  }

  function apagar() {
    trabajador?.terminate();
    trabajador = null;
  }

  function pedir(peticion) {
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
      }, limite);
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

  return {
    nombre,
    preparar,
    /** `valores`, solo en SQL: los datos que llegan de afuera, por su nombre. */
    ejecutar: (codigo, { entrada = '', archivos = {}, base = '', ...mas } = {}) => pedir({ tipo: 'ejecutar', codigo, entrada, archivos, base, ...mas }),
    /** Solo en Python y en pseudocódigo: lo que hace cada línea y cómo queda la memoria. */
    seguir: (codigo, { entrada = '', archivos = {}, lenguaje } = {}) => pedir({ tipo: 'seguir', codigo, entrada, archivos, lenguaje }),
    /** Solo en TypeScript: los errores de tipos, sin ejecutar, y lo que se sabe de un nombre. */
    revisar: (codigo) => pedir({ tipo: 'revisar', codigo }),
    nombreEn: (codigo, posicion) => pedir({ tipo: 'nombre', codigo, posicion }),
    calificar: (codigo, { solucion, pruebas, revisiones = [], archivos = {}, base, valores, lenguaje }) =>
      pedir({ tipo: 'calificar', codigo, solucion, pruebas, revisiones, archivos, base: base?.sql, valores, lenguaje }),
  };
}

const MOTORES = {
  python: crearMotor('Python', 'motor/python/trabajador.js', 6000),
  javascript: crearMotor('JavaScript', 'motor/javascript/trabajador.js', 6000),
  sql: crearMotor('SQL', 'motor/sql/trabajador.js', 6000),
  typescript: crearMotor('TypeScript', 'motor/typescript/trabajador.js', 6000),
};

// Git es rápido y las páginas dibujan lo que hay en sus repositorios, así que tampoco necesita un hilo.
MOTORES.git = {
  nombre: 'Git',
  async preparar() {
    try { return await import('../motor/git/motor.js'); } catch (error) { throw Object.assign(new SinMotor(error.message), { nombre: 'Git' }); }
  },
  calificar: async (mundo, reto) => (await MOTORES.git.preparar()).calificar(mundo, reto),
};

// El pseudocódigo lo traduce y lo ejecuta el motor de Python.
MOTORES.pseudo = {
  nombre: 'el pseudocódigo',
  preparar: MOTORES.python.preparar,
  ejecutar: (codigo, opciones) => MOTORES.python.ejecutar(codigo, { ...opciones, lenguaje: 'pseudo' }),
  seguir: (codigo, opciones) => MOTORES.python.seguir(codigo, { ...opciones, lenguaje: 'pseudo' }),
  calificar: (codigo, reto) => MOTORES.python.calificar(codigo, { ...reto, lenguaje: 'pseudo' }),
};

export const motorDe = (lenguaje) => MOTORES[lenguaje];

/** Las páginas necesitan la pantalla, así que su motor no va en un hilo aparte. Se carga al usarlo. */
export async function motorDePaginas({ conReact = false } = {}) {
  try {
    const motor = await import('../motor/paginas/paginas.js');
    await motor.preparar({ conReact });
    return motor;
  } catch (error) {
    throw Object.assign(new SinMotor(error.message), { nombre: conReact ? 'React' : 'la vista previa' });
  }
}

/** Explica en español por qué no se pudo ejecutar algo. */
export function explicarFalla(error) {
  if (error instanceof TiempoAgotado) {
    return 'Tu programa tardó demasiado y lo detuve. ¿Hay algo que se repite sin parar?';
  }
  if (error instanceof SinMotor) {
    return `No pude cargar ${error.nombre}. Revisa tu conexión a internet y vuelve a intentarlo.`;
  }
  return `Algo falló al ejecutar el código: ${error.message}`;
}
