// Ejecuta Python en un hilo aparte. Si un programa no termina, la página
// cierra este hilo y abre otro (ver js/ejecutor.js).
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/pyodide.mjs';

const preparado = (async () => {
  const [python, respuesta] = await Promise.all([loadPyodide(), fetch('calificador.py')]);
  if (!respuesta.ok) throw new Error('No se encontró calificador.py');
  python.FS.writeFile('calificador.py', await respuesta.text());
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
