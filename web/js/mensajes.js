// Tarjetas que cuentan cómo le fue a un programa o a una página.
import { h, icono, enLinea, plural } from './formato.js';

/** Dónde pasó algo: «en la línea 4», y de qué archivo si hay varios. */
const lugar = ({ linea, archivo }) => (linea ? ` en la línea ${linea}${archivo ? ` de ${archivo}` : ''}` : archivo ? ` en ${archivo}` : '');

export function tarjetaError(error, lenguaje) {
  const titulo = error.tipo === 'SalidaExcesiva' ? 'Demasiado texto' : error.tipo;
  return h('div.veredicto.mal', null, icono('no'),
    h('div', null,
      h('p.veredicto-titulo', null, `${titulo}${lugar(error)}`),
      h('p', null, enLinea(error.explicacion)),
      error.detalle && h('p.original', null, `${error.de ?? lenguaje} dice: `, h('code', { lang: 'en' }, error.detalle), error.codigo && ` (${error.codigo})`)));
}

const MAX_ERRORES = 3;

/** TypeScript encuentra varios errores a la vez: se muestran los primeros, sin repetir el que sale en varias líneas. */
export function tarjetasError(error, lenguaje) {
  const todos = [error, ...(error.otros ?? [])];
  const distintos = todos.filter((e, i) => todos.findIndex((otro) => otro.explicacion === e.explicacion) === i);
  const faltan = distintos.length - MAX_ERRORES;
  return [
    ...distintos.slice(0, MAX_ERRORES).map((e) => tarjetaError(e, lenguaje)),
    ...(faltan > 0 ? [h('p.nota', null, `Y ${plural(faltan, 'error más', 'errores más')}.`)] : []),
  ];
}

/** Lo que hay que decir después de ejecutar: el error o un descuido que no da error. */
export const alEjecutar = (r, lenguaje) =>
  (r.error ? tarjetasError(r.error, lenguaje) : r.aviso ? [tarjetaAviso(r.aviso)] : []);

/** Un aviso de React: la página sigue, pero algo anda mal. */
export const tarjetaAvisoDeReact = (aviso) => h('div.consejo', null,
  h('p', null, h('strong', null, `React avisa${lugar(aviso)}. `), enLinea(aviso.explicacion)),
  h('p.original', null, h('code', { lang: 'en' }, aviso.detalle)));

export const tarjetaAviso = (texto) => h('p.consejo', null, enLinea(texto));

export const textoPruebas = (pruebas) => (pruebas.length === 1 ? 'Pasó la prueba.' : `Pasaron las ${pruebas.length} pruebas.`);

/** El título de un resultado que todavía no pasa. */
export function resumen({ pruebas, revisiones }) {
  const pasan = pruebas.filter((p) => p.ok).length;
  const pendientes = revisiones.filter((r) => !r.ok).length;
  return h('h3.resumen', null, pasan < pruebas.length
    ? (pruebas.length === 1 ? 'El resultado todavía no es el esperado' : `Pasan ${pasan} de ${pruebas.length} pruebas`)
    : `El resultado está bien, pero falta ${plural(pendientes, 'condición', 'condiciones')}`);
}

export const listaRevisiones = (revisiones) => h('ul.revisiones', null, revisiones.map((r) =>
  h('li', { clase: r.ok ? 'bien' : 'mal' }, icono(r.ok ? 'listo' : 'no'), h('span', null, enLinea(r.texto), h('span.oculto', null, r.ok ? ' (cumplida)' : ' (falta)')))));

/** Una prueba que se abre para ver el detalle. */
export const tarjetaPrueba = ({ ok, titulo, abierta }, ...detalle) => h('details.prueba', { clase: ok ? 'bien' : 'mal', open: abierta },
  h('summary', null, icono(ok ? 'listo' : 'no'), h('span', null, titulo, h('span.oculto', null, ok ? ' (pasa)' : ' (no pasa)'))),
  ...detalle);
