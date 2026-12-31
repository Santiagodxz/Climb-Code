// Revisa las lecciones de SQL en un hilo, con el mismo motor que usan ellas.
import { calificar, comparar, compararTodo, ejecutar } from '/motor/sql/calificador.js';
import { leerBloques } from '/js/bloques.js';
import { leerTabla } from '/js/tablas.js';
import { cargarCurso, exigir, informe, ordenes, revisarOpciones } from './comun.js';

const { cuenta } = informe;
const { curso, capitulos } = await cargarCurso('sql');

function baseDe(donde, nombre) {
  exigir(!nombre || nombre in curso.bases, donde, `no existe la base «${nombre}»`);
  return curso.bases[nombre] ?? { sql: '', tablas: {} };
}

/** Una tabla como se escribe en las lecciones, para copiarla en la que está mal. */
const escribir = ({ columnas, filas }) => [columnas, ...filas.map((f) => f.map((c) => (c === null ? 'NULL' : c.numero ?? c)))].map((f) => f.join(' | ')).join('\n');

function exigirTablas(donde, tablas, r, codigo) {
  const iguales = tablas.length === r.resultados.length && tablas.map(leerTabla).every((t, i) =>
    t.columnas.join() === r.resultados[i].columnas.join() && comparar(t, r.resultados[i], true).ok);
  exigir(iguales, donde, `las tablas no coinciden con lo que muestra:\n${codigo}\n→\n${r.resultados.map(escribir).join('\n\n')}`);
}

function revisarTeoria(donde, teoria, base, valores) {
  const bloques = leerBloques(teoria);
  for (const [i, b] of bloques.entries()) {
    exigir(['texto', 'programa', 'tablas', 'tabla', 'error'].includes(b.tipo), donde, `bloque desconocido «${b.tipo}»`);
    if (b.tipo === 'tablas') for (const n of b.contenido.trim().split('\n')) exigir(n in base.tablas, donde, `no existe la tabla «${n}»`);
    if (b.tipo !== 'programa' || b.lenguaje !== 'sql') continue;
    cuenta.ejemplos++;
    const r = ejecutar(b.codigo, { base: base.sql, valores });
    if (b.marca === 'error') {
      const mensaje = bloques[i + 1]?.tipo === 'error' && bloques[i + 1].contenido.trim();
      const real = r.error && `${r.error.tipo}, línea ${r.error.linea}: ${r.error.detalle}`;
      exigir(r.error, donde, `el ejemplo debería fallar:\n${b.codigo}`);
      if (mensaje && real) exigir(real.startsWith(mensaje), donde, `mensaje de error distinto: ${real}`);
      continue;
    }
    exigir(!r.error, donde, `el ejemplo falla: ${JSON.stringify(r.error)}\n${b.codigo}`);
    exigir(!r.aviso || b.marca === 'aviso', donde, `el ejemplo recibe un aviso: ${r.aviso}\n${b.codigo}`);
    exigirTablas(donde, b.tablas, r, b.codigo);
  }
}

/** ¿Dos programas hacen lo mismo? */
const hacenLoMismo = (bien, otro) => !otro.error && compararTodo(bien, otro).every((p) => p.ok);

function revisarPregunta(donde, p, base, valores) {
  cuenta.preguntas++;
  const correr = (codigo) => ejecutar(codigo, { base: base.sql, valores });
  exigir(p.explica, donde, 'falta la explicación');
  for (const n of p.tablas ?? []) exigir(n in base.tablas, donde, `no existe la tabla «${n}»`);
  if (p.codigo && !p.falla) exigir(!correr(p.codigo).error, donde, `el código falla: ${JSON.stringify(correr(p.codigo).error)}`);
  if (p.tipo === 'opcion') {
    revisarOpciones(donde, p);
    if (p.comprobar) {
      exigirTablas(donde, [p.opciones[p.correcta]], correr(p.codigo), p.codigo);
      for (const [i, o] of p.opciones.entries()) exigir(i === p.correcta || !comparar(leerTabla(o), correr(p.codigo).resultados[0], true).ok, donde, `la opción ${i + 1} también es correcta`);
    } else if (!p.codigo && p.opciones.every((o) => /^`(SELECT|INSERT|UPDATE|DELETE|WITH) [^`]*`$/.test(o) && !o.includes('...'))) {
      // Si las opciones son instrucciones completas, solo la correcta puede hacer lo que hace.
      const hechos = p.opciones.map((o) => correr(o.slice(1, -1)));
      const bien = hechos[p.correcta];
      exigir(!bien.error, donde, `la correcta falla: ${JSON.stringify(bien.error)}`);
      for (const [i, otro] of hechos.entries()) exigir(i === p.correcta || !hacenLoMismo(bien, otro), donde, `la opción ${i + 1} hace lo mismo que la correcta`);
    }
  } else if (p.tipo === 'escribe') {
    const { resultados: [t] } = correr(p.codigo);
    const [celda] = t?.filas[0] ?? [];
    const real = p.mide === 'filas' ? String(t?.filas.length) : celda === null ? 'NULL' : String(celda?.numero ?? celda);
    exigir(real === p.respuesta, donde, `la respuesta no coincide con ${JSON.stringify(real)}`);
    exigir(p.mide === 'filas' || (t?.filas.length === 1 && t.columnas.length === 1), donde, 'muestra más de un dato');
  } else if (p.tipo === 'ordena') {
    const bien = correr(p.lineas.join('\n'));
    exigir(!bien.error && !bien.aviso, donde, `el orden correcto falla: ${JSON.stringify(bien.error ?? bien.aviso)}`);
    exigir(new Set(p.lineas).size === p.lineas.length, donde, 'líneas repetidas');
    const otro = [...ordenes(p.lineas)].find((o) => o.some((l, i) => l !== p.lineas[i]) && hacenLoMismo(bien, correr(o.join('\n'))));
    exigir(!otro, donde, `otro orden también da el resultado:\n${otro?.join('\n')}`);
  } else exigir(false, donde, `tipo de pregunta desconocido: ${p.tipo}`);
}

function revisarReto(donde, reto, base, valores) {
  const { solucion, inicial, pruebas, pistas, revisiones } = reto;
  cuenta.pruebas += pruebas.length;
  exigir(pruebas.length && pistas.length, donde, 'faltan pruebas o pistas');
  const conBase = { solucion, pruebas, revisiones, base: base.sql, valores };
  const informeBien = calificar(solucion, conBase);
  exigir(informeBien.ok, donde, `la solución no pasa: ${JSON.stringify(informeBien)}`);
  const vacias = informeBien.pruebas.filter((p) => !p.partes.length);
  exigir(!vacias.length, donde, 'una prueba no compara nada');
  exigir(!calificar(inicial, conBase).ok, donde, 'el código inicial ya pasa las pruebas');

  const hechos = pruebas.map(({ antes, valores: suyos }) => [false, true].map((alReves) => ejecutar(solucion, { base: base.sql, antes, alReves, valores: { ...valores, ...suyos } })));
  for (const [bien, alReves] of hechos) {
    // Con dos filas empatadas en el orden, una respuesta buena podría darlas al revés.
    exigir(bien.resultados.every((t, i) => comparar(t, alReves.resultados[i], t.conOrden).ok), donde, `el resultado depende del orden en que se guardaron las filas:\n${bien.resultados.map(escribir).join('\n\n')}`);
  }
  const [{ resultados, aviso }] = hechos[0];
  exigir(!aviso || !resultados.length, donde, `la solución recibe un aviso: ${aviso}`);
  if (resultados.length) {
    const distintos = new Set(hechos.map(([r]) => JSON.stringify(r.resultados))).size;
    const datos = new Set(pruebas.map((p) => JSON.stringify([p.antes, p.valores]))).size; // las que solo cambian en `despues` parten de lo mismo
    exigir(datos > 1 && distintos === datos, donde, 'hacen falta dos pruebas con resultados distintos');
    exigir(resultados.every((t) => t.filas.length), donde, 'la solución no muestra ninguna fila');
  }
  for (const b of leerBloques(reto.enunciado)) {
    if (b.tipo === 'tabla' && !b.nombre) exigirTablas(`${donde}, enunciado`, [b.contenido], { resultados: resultados.slice(0, 1) }, solucion);
  }
}

for (const capitulo of capitulos) {
  for (const leccion of capitulo.lecciones) {
    const donde = `${capitulo.id}/${leccion.id}`;
    const suya = (parte) => baseDe(donde, parte.base ?? leccion.base);
    const llegan = (parte) => parte.valores ?? leccion.valores ?? {};
    cuenta.lecciones++;
    revisarTeoria(donde, leccion.teoria, suya(leccion), llegan(leccion));
    for (const [i, p] of leccion.preguntas.entries()) revisarPregunta(`${donde} pregunta ${i + 1}`, p, suya(p), llegan(p));
    cuenta.retos++;
    revisarReto(`${donde} reto`, leccion.reto, suya(leccion.reto), llegan(leccion.reto));
    if (!leccion.extra) continue;
    cuenta.extras++;
    revisarReto(`${donde} extra`, leccion.extra, suya(leccion.extra), llegan(leccion.extra));
  }
}
postMessage(informe);
