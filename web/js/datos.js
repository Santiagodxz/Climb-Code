// Los cursos y las formas de recorrerlos.
import { ajuste, cambiarAjuste, estaHecha } from './estado.js';

export let cursos = [];
let lecciones = [];
let preguntas = new Map();

export async function cargarCursos() {
  const respuesta = await fetch('cursos.json');
  if (!respuesta.ok) throw new Error(await respuesta.text());
  cursos = (await respuesta.json()).cursos;
  lecciones = cursos.flatMap((curso) => curso.partes.flatMap((parte) => parte.capitulos.flatMap((capitulo) => {
    capitulo.parte = parte;
    return capitulo.lecciones.map((leccion, i) => Object.assign(leccion, { curso, capitulo, numero: i + 1, dePaginas: typeof leccion.reto.inicial === 'object' }));
  })));
  for (const l of lecciones) {
    for (const p of l.preguntas) p.curso = l.curso;
    if (l.curso.bases) ponerBases(l);
  }
  preguntas = new Map(lecciones.flatMap((l) => l.preguntas.map((p, i) => [`${l.id}:${i}`, p])));
}

/** En SQL, cada lección dice con qué base de datos trabaja. Una pregunta o un reto pueden usar otra. */
function ponerBases(leccion) {
  const buscarBase = (nombre) => leccion.curso.bases[nombre] ?? { sql: '', tablas: {} };
  const partes = [leccion.reto, leccion.extra, ...leccion.preguntas].filter(Boolean);
  for (const parte of partes) parte.base = buscarBase(parte.base ?? leccion.base);
  leccion.base = buscarBase(leccion.base);
}

/** El curso que se está viendo. Su id también es el nombre del lenguaje. */
export const cursoActual = () => cursos.find((c) => c.id === ajuste('curso')) ?? cursos[0];

export function elegirCurso(curso) {
  if (curso !== cursoActual()) cambiarAjuste('curso', curso.id);
}

export const leccionesDe = (curso) => lecciones.filter((l) => l.curso === curso);
export const buscar = (id) => lecciones.find((l) => l.id === id);
export const actual = () => leccionesDe(cursoActual()).find((l) => !estaHecha(l.id)) ?? null;

/** La lección de al lado, si es del mismo curso. */
function vecina(leccion, paso) {
  const otra = lecciones[lecciones.indexOf(leccion) + paso];
  return otra?.curso === leccion.curso ? otra : null;
}

export const despuesDe = (leccion) => vecina(leccion, 1);

export function estaAbierta(leccion) {
  if (ajuste('libre') || estaHecha(leccion.id)) return true;
  const antes = vecina(leccion, -1);
  return !antes || estaHecha(antes.id);
}

export const preguntasDe = (leccion) => leccion.preguntas.map((pregunta, i) => ({ clave: `${leccion.id}:${i}`, pregunta }));

/** Convierte claves guardadas en preguntas; ignora las que ya no existen. */
export const preguntasPorClave = (claves) =>
  claves.filter((c) => preguntas.has(c)).map((clave) => ({ clave, pregunta: preguntas.get(clave) }));
