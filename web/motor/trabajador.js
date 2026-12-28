// Ejecuta Python en un hilo aparte. Si el código de alguien se queda en un
// bucle infinito, la página cierra este hilo y abre otro (ver js/ejecutor.js).
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';

let atender;

(async () => {
  try {
    importScripts(PYODIDE + 'pyodide.js');
    const [python, respuesta] = await Promise.all([
      loadPyodide({ indexURL: PYODIDE }),
      fetch('calificador.py'),
    ]);
    if (!respuesta.ok) throw new Error('No se encontró calificador.py');
    python.FS.writeFile('calificador.py', await respuesta.text());
    atender = python.pyimport('calificador').atender;
    postMessage({ tipo: 'listo' });
  } catch (error) {
    postMessage({ tipo: 'fallo', mensaje: String(error?.message ?? error) });
  }
})();

onmessage = ({ data }) => {
  try {
    postMessage({ tipo: 'respuesta', id: data.id, respuesta: JSON.parse(atender(JSON.stringify(data.peticion))) });
  } catch (error) {
    postMessage({ tipo: 'respuesta', id: data.id, falla: String(error?.message ?? error) });
  }
};
