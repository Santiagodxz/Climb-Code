// Ejecuta y califica programas de SQL. Cada vez empieza con las tablas como
// las dejó la lección: lo que alguien borra o cambia no afecta la siguiente vez.
import { cumple } from '../comun.js';
import { abrirBase } from './base.js';
import { describirError, descuido } from './errores.js';
import { leerInstrucciones, leerPiezas, niveles } from './lector.js';

/**
 * Ejecuta un programa sobre `base`, que son las instrucciones que crean las
 * tablas. `despues` se ejecuta al final, aparte. `valores` son los datos que
 * llegan de afuera: { buscado: 'Rosa' } es lo que vale `:buscado`. Devuelve:
 * - resultados: [{ columnas, filas, conOrden }], uno por cada consulta.
 * - cambios: [{ accion, filas }], uno por cada INSERT, UPDATE o DELETE.
 * - tablas: cómo quedó todo. `cambiadas` y `borradas` son los nombres de las que ya no son iguales.
 * - error y aviso, ya explicados. `vacio`, si no había nada que ejecutar.
 * - luego: lo mismo, para `despues`.
 */
export function ejecutar(codigo, { base = '', antes = '', despues = '', valores, alReves = false } = {}) {
  const db = abrirBase(`${base}\n${antes}`, valores);
  try {
    if (alReves) db.ejecutar('PRAGMA reverse_unordered_selects = ON');
    const inicio = db.contenido();
    const r = correr(db, codigo, inicio);
    if (db.abandonar() && !r.error) r.aviso ??= 'Hay un `BEGIN` sin su `COMMIT`: al terminar, esos cambios se pierden.';
    const tablas = db.contenido();
    const cambiadas = Object.keys(tablas).filter((n) => JSON.stringify(tablas[n]) !== JSON.stringify(inicio[n]));
    const borradas = Object.keys(inicio).filter((n) => !(n in tablas));
    return { ...r, tablas, cambiadas, borradas, luego: despues && !r.error ? correr(db, despues, tablas) : null };
  } finally {
    db.cerrar();
  }
}

const ACCIONES = ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'];

function correr(db, codigo, inicio) {
  const r = { resultados: [], cambios: [], error: null, aviso: null, vacio: false };
  const instrucciones = leerInstrucciones(codigo);
  if (!instrucciones.length) r.vacio = true;
  for (const instruccion of instrucciones) {
    let hecho;
    try {
      hecho = db.ejecutar(instruccion.texto);
    } catch (e) {
      r.error = describirError(e, { instruccion, codigo, esquema: db.esquema() });
      break;
    }
    if (hecho.tabla) r.resultados.push({ ...hecho.tabla, conOrden: pideOrden(instruccion.piezas) });
    const accion = instruccion.piezas.find((p) => ACCIONES.includes(p.alta))?.alta;
    if (!hecho.tabla && accion && instruccion.piezas[0].alta !== 'CREATE') r.cambios.push({ accion, filas: hecho.cambios });
    r.aviso ??= descuido(instruccion, hecho, inicio);
  }
  return r;
}

/** ¿El orden de las filas es parte de lo que se pide? Un ORDER BY entre paréntesis no cuenta. */
function pideOrden(piezas) {
  const nivel = niveles(piezas);
  return piezas.some((p, i) => p.alta === 'ORDER' && nivel[i] === 0);
}

// ---------------------------------------------------------------- comparación

/** Una celda sin sus detalles: 2 y 2.0 son el mismo número. */
const esencia = (celda) => {
  if (celda === null) return 'NULL';
  const texto = celda.numero ?? celda;
  return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/.test(texto) ? String(Number(Number(texto).toPrecision(10))) : `'${texto}`;
};
const deFila = (fila) => fila.map(esencia).join('\u0001');

/** Un nombre como «COUNT(*)» lo pone SQLite según cómo se escribió: no se exige. */
const esPropio = (columna) => /^[\p{L}_][\p{L}\p{N}_ ]*$/u.test(columna);

/**
 * Compara dos tablas. Si no son iguales, `consejo` dice qué cambia; `sobran`,
 * la posición de las filas que no deberían estar, y `columna`, cuál es la única
 * que está mal, si es una sola.
 */
export function comparar(esperada, mia, conOrden) {
  const mal = (consejo, sobran = [], columna = null) => ({ ok: false, consejo, sobran, columna });
  const [van, hay] = [esperada.columnas, mia.columnas];
  if (van.length !== hay.length) return mal(`Se ${van.length === 1 ? 'espera 1 columna' : `esperan ${van.length} columnas`} y hay ${hay.length}.`);
  const distinta = van.findIndex((c, i) => esPropio(c) && c.toLowerCase() !== hay[i].toLowerCase());
  const faltan = [...esperada.filas.map(deFila)];
  const sobran = [];
  for (const [i, fila] of mia.filas.map(deFila).entries()) {
    const donde = faltan.indexOf(fila);
    if (donde < 0) sobran.push(i);
    else faltan.splice(donde, 1);
  }
  if (distinta >= 0) {
    const mismas = [...van].sort().join().toLowerCase() === [...hay].sort().join().toLowerCase();
    if (mismas) return mal('Las columnas son esas, pero van en otro orden.');
    if (!faltan.length && !sobran.length) return mal(`Los datos están bien. La columna ${distinta + 1} debe llamarse \`${van[distinta]}\`.`);
    return mal(`La columna ${distinta + 1} debe ser \`${van[distinta]}\`.`);
  }
  if (faltan.length || sobran.length) {
    const conocidas = new Set(esperada.filas.map(deFila));
    if (!faltan.length && sobran.every((i) => conocidas.has(deFila(mia.filas[i])))) return mal('Hay filas repetidas.', sobran);
    if (!faltan.length) return mal(sobran.length === 1 ? 'Sobra una fila.' : `Sobran ${sobran.length} filas.`, sobran);
    if (!sobran.length) return mal(faltan.length === 1 ? 'Falta una fila.' : `Faltan ${faltan.length} filas.`);
    if (esperada.filas.length !== mia.filas.length) return mal('Las filas no son las que se esperan.', sobran);
    const datos = (t, i) => t.filas.map((f) => esencia(f[i])).sort().join('\u0001');
    const malas = van.map((_, i) => i).filter((i) => datos(esperada, i) !== datos(mia, i));
    if (malas.length === 1) return mal(`Los datos de la columna \`${hay[malas[0]]}\` no son los que se esperan.`, sobran, malas[0]);
    return mal('Hay filas con datos distintos.', sobran);
  }
  if (conOrden && esperada.filas.some((f, i) => deFila(f) !== deFila(mia.filas[i]))) return mal('Las filas son esas, pero van en otro orden.');
  return { ok: true, consejo: null, sobran: [], columna: null };
}

const resultado = (error) => (error ? 'SQLite no lo acepta' : 'SQLite lo acepta');

/** Todo lo que se puede comparar entre lo que hace la solución y lo que hizo el programa. */
export function compararTodo(bien, mio) {
  const partes = [];
  const agregar = (titulo, esperada, obtenida) => partes.push({ titulo, esperada, obtenida, ...(obtenida ? comparar(esperada, obtenida, esperada.conOrden) : { ok: false, consejo: null, sobran: [] }) });
  bien.resultados.forEach((t, i) => agregar(bien.resultados.length > 1 ? `Consulta ${i + 1}` : null, t, mio.resultados[i] ?? null));
  if (mio.resultados.length > bien.resultados.length && bien.resultados.length) {
    partes.push({ ok: false, sobran: [], consejo: `Tu programa tiene ${mio.resultados.length} consultas y el reto pide ${bien.resultados.length}. Deja solo ${bien.resultados.length === 1 ? 'la del reto' : 'las del reto'}.` });
  }
  const tocadas = new Set([...bien.cambiadas, ...mio.cambiadas].filter((n) => n in bien.tablas));
  for (const n of tocadas) agregar(`La tabla \`${n}\``, bien.tablas[n], mio.tablas[n] ?? null);
  for (const n of bien.borradas) if (n in mio.tablas) partes.push({ ok: false, sobran: [], consejo: `La tabla \`${n}\` todavía existe.` });
  if (bien.luego) {
    const [suyo, tuyo] = [bien.luego, mio.luego ?? { error: null, resultados: [] }];
    // Si la solución rechaza algo, rechazarlo es lo que se pide.
    const igual = Boolean(suyo.error) === Boolean(tuyo.error);
    if (suyo.error || !igual) partes.push({ ok: igual, sobran: [], consejo: null, texto: [resultado(suyo.error), resultado(tuyo.error)] });
    else suyo.resultados.forEach((t, i) => agregar(null, t, tuyo.resultados[i] ?? null));
  }
  return partes;
}

// --------------------------------------------------------------- calificación

/** Cómo haría SQLite las consultas del programa, con los índices que haya en ese momento. Una línea por paso: «SCAN ventas». */
function leerPlan(codigo, { base = '', antes = '', valores } = {}) {
  const db = abrirBase(`${base}\n${antes}`, valores);
  const lineas = [];
  try {
    for (const { texto, piezas } of leerInstrucciones(codigo)) {
      if (['SELECT', 'WITH', 'UPDATE', 'DELETE'].includes(piezas[0].alta)) lineas.push(...db.ejecutar(`EXPLAIN QUERY PLAN ${texto}`).tabla.filas.map((f) => f[3]));
      db.ejecutar(texto);
    }
  } catch { /* el error ya sale en las pruebas */ } finally {
    db.cerrar();
  }
  return lineas.join('\n');
}

/** Nombres disponibles en el campo `codigo` de cada revisión. */
export function ayudantes(codigo, con) {
  const piezas = leerPiezas(codigo).map((p) => p.alta);
  const cuantos = (buscado) => {
    const suyas = leerPiezas(buscado).map((p) => p.alta);
    return piezas.filter((_, i) => suyas.every((s, k) => piezas[i + k] === s)).length;
  };
  let leido;
  return { codigo, cuantos, usa: (buscado) => cuantos(buscado) > 0, plan: () => (leido ??= leerPlan(codigo, con)) };
}

/** Compara el programa con la solución en cada prueba, que puede cambiar las tablas antes de empezar y traer otros `valores`. */
export function calificar(codigo, { solucion, base = '', valores, pruebas, revisiones = [] }) {
  const informe = { ok: false, error: null, pruebas: [], revisiones: [], aviso: null };

  for (const [i, { texto, antes = '', despues = '', valores: suyos }] of pruebas.entries()) {
    const con = { base, antes, despues, valores: { ...valores, ...suyos } };
    const mio = ejecutar(codigo, con);
    if (mio.error && i === 0) return { ...informe, error: mio.error };
    const bien = ejecutar(solucion, con);
    if (bien.error) throw new Error(`la solución falla: ${JSON.stringify(bien.error)}`);
    const partes = mio.error ? [] : compararTodo(bien, mio);
    informe.pruebas.push({ texto, antes, despues, valores: suyos, error: mio.error, partes, vacio: mio.vacio, ok: !mio.error && partes.every((p) => p.ok) });
    if (i === 0 && mio.aviso !== bien.aviso) informe.aviso = mio.aviso;
  }
  const nombres = ayudantes(codigo, { base, antes: pruebas[0]?.antes, valores: { ...valores, ...pruebas[0]?.valores } });
  informe.revisiones = revisiones.map((revision) => ({ texto: revision.texto, ok: cumple(revision, nombres) }));
  informe.ok = informe.pruebas.every((p) => p.ok) && informe.revisiones.every((x) => x.ok);
  return informe;
}
