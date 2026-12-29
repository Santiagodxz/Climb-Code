// Ejecuta JavaScript en un hilo aparte. Si un programa no termina, la página
// cierra este hilo y abre otro (ver js/ejecutor.js).
import { calificar, ejecutar } from './calificador.js';
import { descuido } from './errores.js';

async function atender(p) {
  if (p.tipo === 'calificar') return calificar(p.codigo, p.pruebas, p.revisiones);
  const { salida, error, programa } = await ejecutar(p.codigo, { entrada: p.entrada });
  return { salida, error, archivos: {}, aviso: programa && descuido(programa) };
}

addEventListener('message', async ({ data }) => {
  try {
    postMessage({ tipo: 'respuesta', id: data.id, respuesta: await atender(data.peticion) });
  } catch (error) {
    postMessage({ tipo: 'respuesta', id: data.id, falla: String(error?.message ?? error) });
  }
});
postMessage({ tipo: 'listo' });
