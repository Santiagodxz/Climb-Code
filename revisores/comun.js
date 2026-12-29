// Lo que comparten los revisores. Cada hilo tiene su propia copia, y al final se juntan.

export const informe = {
  fallos: [],
  cuenta: { lecciones: 0, ejemplos: 0, preguntas: 0, retos: 0, extras: 0, pruebas: 0 },
};

export function exigir(condicion, donde, mensaje) {
  if (!condicion) informe.fallos.push(`${donde}: ${mensaje}`);
}

/** Todas las formas de ordenar unas líneas. */
export function* ordenes(lineas) {
  if (lineas.length < 2) { yield lineas; return; }
  for (const [i, una] of lineas.entries()) {
    for (const resto of ordenes(lineas.toSpliced(i, 1))) yield [una, ...resto];
  }
}

export async function cargarCurso(id) {
  const { cursos } = await (await fetch('/cursos.json')).json();
  const curso = cursos.find((c) => c.id === id);
  return { curso, capitulos: curso.partes.flatMap((p) => p.capitulos) };
}

/** Lo que tienen en común todas las preguntas de opción múltiple. */
export function revisarOpciones(donde, p) {
  exigir(p.correcta in p.opciones, donde, 'la respuesta correcta no existe');
  exigir(p.opciones.length > 1 && new Set(p.opciones).size === p.opciones.length, donde, 'opciones repetidas o insuficientes');
}
