// Revisa y ejecuta TypeScript en un hilo aparte. Si un programa no termina, la
// página cierra este hilo y abre otro (ver js/ejecutor.js).
let motor = null;

async function atender({ tipo, codigo, entrada, pruebas, revisiones, posicion }) {
  const { calificar, correr, nombreEn, problemasDe } = await motor;
  if (tipo === 'revisar') return problemasDe(codigo);
  if (tipo === 'nombre') return nombreEn(codigo, posicion);
  if (tipo === 'calificar') return calificar(codigo, pruebas, revisiones);
  return correr(codigo, { entrada });
}

addEventListener('message', async ({ data }) => {
  try {
    postMessage({ tipo: 'respuesta', id: data.id, respuesta: await atender(data.peticion) });
  } catch (error) {
    postMessage({ tipo: 'respuesta', id: data.id, falla: String(error?.message ?? error) });
  }
});

// Aquí se descarga el compilador. Si no hay internet, conviene decirlo.
motor = import('./calificador.js');
motor.then(
  () => postMessage({ tipo: 'listo' }),
  (error) => postMessage({ tipo: 'fallo', mensaje: String(error?.message ?? error) }),
);
