// Ejecuta Python en un hilo aparte. Si un programa no termina, la página
// cierra este hilo y abre otro (ver js/ejecutor.js).
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/pyodide.mjs';

const ARCHIVOS = ['pasos.py', 'pseudo.py', 'calificador.py'];

const preparado = (async () => {
  const traer = async (archivo) => {
    const respuesta = await fetch(archivo);
    if (!respuesta.ok) throw new Error(`No se encontró ${archivo}`);
    return respuesta.text();
  };
  const [python, ...textos] = await Promise.all([loadPyodide(), ...ARCHIVOS.map(traer)]);
  ARCHIVOS.forEach((archivo, i) => python.FS.writeFile(archivo, textos[i]));
  return python.pyimport('calificador').atender;
})();

addEventListener('message', async ({ data }) => {
  try {
    const atender = await preparado;
    postMessage({ tipo: 'respuesta', id: data.id, respuesta: JSON.parse(atender(JSON.stringify(data.peticion))) });
  } catch (error) {
    postMessage({ tipo: 'respuesta', id: data.id, falla: String(error?.message ?? error) });
  }
});

preparado.then(
  () => postMessage({ tipo: 'listo' }),
  (error) => postMessage({ tipo: 'fallo', mensaje: String(error?.message ?? error) }),
);
