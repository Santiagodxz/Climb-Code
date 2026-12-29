// Ejecuta SQL en un hilo aparte. Si una consulta no termina, la página cierra
// este hilo y abre otro (ver js/ejecutor.js).
let motor = null;

addEventListener('message', async ({ data }) => {
  const { tipo, codigo, ...datos } = data.peticion;
  try {
    const { calificar, ejecutar } = await motor;
    postMessage({ tipo: 'respuesta', id: data.id, respuesta: tipo === 'calificar' ? calificar(codigo, datos) : ejecutar(codigo, datos) });
  } catch (error) {
    postMessage({ tipo: 'respuesta', id: data.id, falla: String(error?.message ?? error) });
  }
});

// Aquí se descarga SQLite. Si no hay internet, conviene decirlo.
motor = import('./calificador.js');
motor.then(
  () => postMessage({ tipo: 'listo' }),
  (error) => postMessage({ tipo: 'fallo', mensaje: String(error?.message ?? error) }),
);
