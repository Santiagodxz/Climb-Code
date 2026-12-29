// Revisa las lecciones de TypeScript en un hilo, con el mismo motor que usan ellas.
import { acepta, calificar, ejecutar, mismaSalida, problemasDe, tipoDe } from '/motor/typescript/calificador.js';
import { ejecutar as ejecutarJS } from '/motor/javascript/calificador.js';
import { leerBloques } from '/js/bloques.js';
import { cargarCurso, exigir, informe, ordenes, revisarOpciones } from './comun.js';

const { cuenta } = informe;
const { capitulos } = await cargarCurso('typescript');

/** Un error como se escribe en las lecciones. */
const escribir = (e) => `${e.tipo}, línea ${e.linea}: ${e.detalle}`;

async function revisarTeoria(donde, teoria) {
  const bloques = leerBloques(teoria);
  for (const [i, b] of bloques.entries()) {
    exigir(['texto', 'programa', 'archivo', 'error'].includes(b.tipo), donde, `bloque desconocido «${b.tipo}»`);
    if (b.tipo !== 'programa') continue;
    cuenta.ejemplos++;
    const r = await (b.lenguaje === 'javascript' ? ejecutarJS : ejecutar)(b.codigo, { entrada: b.entrada ?? '' });
    if (b.muestra !== null) exigir(mismaSalida(r.salida, b.muestra), donde, `la salida no coincide:\n${b.codigo}\n→ ${JSON.stringify(r.salida)}`);
    if (b.marca === 'error') {
      const mensajes = bloques[i + 1]?.tipo === 'error' && bloques[i + 1].contenido.trim();
      const reales = r.error && [r.error, ...(r.error.otros ?? [])].map(escribir).join('\n');
      exigir(r.error, donde, `el ejemplo debería fallar:\n${b.codigo}`);
      if (r.error) exigir(mensajes === reales, donde, `mensaje de error distinto:\n${b.codigo}\n→\n${reales}`);
    } else {
      exigir(!r.error, donde, `el ejemplo falla: ${JSON.stringify(r.error)}\n${b.codigo}`);
      exigir(b.muestra !== null || !r.salida, donde, `falta mostrar la salida de:\n${b.codigo}\n→ ${JSON.stringify(r.salida)}`);
    }
  }
}

/** Lo que muestra un programa, o null si falla. */
async function mostrado({ entrada = '' }, codigo) {
  const r = await ejecutar(codigo, { entrada, maxVueltas: 5000 });
  return r.error ? null : r.salida;
}

const sinMarcas = (opcion) => opcion.replace(/^`|`$/g, '');

async function revisarPregunta(donde, p) {
  cuenta.preguntas++;
  exigir(p.explica, donde, 'falta la explicación');
  const problemas = p.codigo ? problemasDe(p.codigo) : [];
  if (p.codigo) exigir(Boolean(problemas.length) === Boolean(p.falla ?? p.mide === 'linea'), donde, `el código ${problemas.length ? `tiene errores: ${problemas.map(escribir).join(' / ')}` : 'debería tener errores'}`);
  if (p.tipo === 'opcion') {
    revisarOpciones(donde, p);
    // De cada forma de comprobar la respuesta: lo que muestra, el tipo de un nombre o lo que TypeScript deja escribir.
    if (p.comprobar) {
      const real = await mostrado(p, p.codigo);
      exigir(real !== null && mismaSalida(real, p.opciones[p.correcta]), donde, `la correcta no coincide con ${JSON.stringify(real)}`);
    }
    if (p.tipo_de) {
      const real = tipoDe(p.codigo, p.tipo_de, p.en_linea);
      exigir(real === sinMarcas(p.opciones[p.correcta]), donde, `la correcta no coincide con ${real}`);
    }
    if (p.uso) {
      for (const [i, o] of p.opciones.entries()) {
        const debe = (i === p.correcta) === (p.uso === 'acepta');
        exigir(acepta(p.codigo, sinMarcas(o)) === debe, donde, `TypeScript ${debe ? 'rechaza' : 'acepta'} la opción ${i + 1}, y no debería`);
      }
    }
  } else if (p.tipo === 'escribe') {
    exigir(!p.respuesta.includes('\n'), donde, 'la respuesta tiene varias líneas y la casilla solo admite una');
    if (p.mide === 'tipo') {
      const real = tipoDe(p.codigo, p.tipo_de, p.en_linea);
      exigir(real === p.respuesta, donde, `la respuesta no coincide con ${real}`);
    } else if (p.mide === 'linea') {
      exigir(problemas.length === 1 && String(problemas[0].linea) === p.respuesta, donde, `la respuesta no coincide con ${problemas.map(escribir).join(' / ')}`);
    } else {
      const real = await mostrado(p, p.codigo);
      exigir(real !== null && mismaSalida(real, p.respuesta), donde, `la respuesta no coincide con ${JSON.stringify(real)}`);
    }
  } else if (p.tipo === 'ordena') {
    const da = async (lineas) => {
      const real = await mostrado(p, lineas.join('\n'));
      return real !== null && mismaSalida(real, p.salida);
    };
    exigir(await da(p.lineas), donde, `el orden correcto no da el resultado: ${JSON.stringify(await ejecutar(p.lineas.join('\n')).then((r) => r.error ?? r.salida))}`);
    exigir(new Set(p.lineas).size === p.lineas.length, donde, 'líneas repetidas');
    for (const orden of ordenes(p.lineas)) {
      if (orden.every((l, i) => l === p.lineas[i]) || !(await da(orden))) continue;
      exigir(false, donde, `otro orden también da el resultado:\n${orden.join('\n')}`);
      break;
    }
  } else exigir(false, donde, `tipo de pregunta desconocido: ${p.tipo}`);
}

async function revisarReto(donde, reto) {
  cuenta.pruebas += reto.pruebas.length;
  exigir(reto.pruebas.length && reto.pistas.length, donde, 'faltan pruebas o pistas');
  exigir(reto.pruebas.every((p) => p.texto || !(p.despues || p.rechaza)), donde, 'a una prueba le falta el texto');
  const conSolucion = await calificar(reto.solucion, reto.pruebas, reto.revisiones);
  exigir(conSolucion.ok, donde, `la solución no pasa: ${JSON.stringify(conSolucion, null, 1)}`);
  exigir(!conSolucion.aviso, donde, `la solución recibe un aviso: ${conSolucion.aviso}`);
  exigir(!(await calificar(reto.inicial, reto.pruebas, reto.revisiones)).ok, donde, 'el código inicial ya pasa las pruebas');
  for (const { tipo, contenido } of leerBloques(reto.enunciado)) {
    if (tipo === 'salida') exigir(mismaSalida(contenido, reto.pruebas[0].salida ?? ''), donde, 'el enunciado muestra otra salida');
  }
}

for (const capitulo of capitulos) {
  for (const leccion of capitulo.lecciones) {
    const donde = `${capitulo.id}/${leccion.id}`;
    cuenta.lecciones++;
    await revisarTeoria(donde, leccion.teoria);
    for (const [i, p] of leccion.preguntas.entries()) await revisarPregunta(`${donde} pregunta ${i + 1}`, p);
    cuenta.retos++;
    await revisarReto(`${donde} reto`, leccion.reto);
    if (!leccion.extra) continue;
    cuenta.extras++;
    await revisarReto(`${donde} extra`, leccion.extra);
  }
}
postMessage(informe);
