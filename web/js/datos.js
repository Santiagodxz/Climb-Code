// El curso y las formas de recorrerlo.
import { ajuste, estaHecha } from './estado.js';

export let partes = [];
let lecciones = [];
let preguntas = new Map();

export async function cargarCurso() {
  const respuesta = await fetch('curso.json');
  if (!respuesta.ok) throw new Error(await respuesta.text());
  partes = (await respuesta.json()).partes;
  lecciones = partes.flatMap((parte) => parte.capitulos.flatMap((capitulo) => {
    capitulo.parte = parte;
    return capitulo.lecciones.map((leccion, i) => Object.assign(leccion, { capitulo, numero: i + 1 }));
  }));
  preguntas = new Map(lecciones.flatMap((l) => l.preguntas.map((p, i) => [`${l.id}:${i}`, p])));
}

export const todas = () => lecciones;
export const buscar = (id) => lecciones.find((l) => l.id === id);
export const despuesDe = (leccion) => lecciones[lecciones.indexOf(leccion) + 1] ?? null;
export const actual = () => lecciones.find((l) => !estaHecha(l.id)) ?? null;

export function estaAbierta(leccion) {
  if (ajuste('libre') || estaHecha(leccion.id)) return true;
  const i = lecciones.indexOf(leccion);
  return i === 0 || estaHecha(lecciones[i - 1].id);
}

export const preguntasDe = (leccion) => leccion.preguntas.map((pregunta, i) => ({ clave: `${leccion.id}:${i}`, pregunta }));

/** Convierte claves guardadas en preguntas; ignora las que ya no existen. */
export const preguntasPorClave = (claves) =>
  claves.filter((c) => preguntas.has(c)).map((clave) => ({ clave, pregunta: preguntas.get(clave) }));
