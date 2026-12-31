// Las tablas de las lecciones de SQL: dibujarlas y contar cómo le fue a una consulta.
import { h, enLinea, plural } from './formato.js';
import { alEjecutar, listaRevisiones, resumen, tarjetaAviso, tarjetaError, tarjetaPrueba } from './mensajes.js';

const MAX_VISIBLES = 60; // filas que se dibujan de un resultado

/** Una tabla escrita en una lección: las columnas en la primera línea y una fila en cada una de las demás. */
export function leerTabla(texto) {
  const [columnas, ...filas] = texto.trim().split('\n').map((linea) => linea.split('|').map((c) => c.trim()));
  const celda = (c) => (c === 'NULL' ? null : /^-?\d+(\.\d+)?$/.test(c) ? { numero: c } : c);
  return { columnas, filas: filas.map((f) => f.map(celda)) };
}

const contenido = (celda) => (celda === null ? h('span.nada', null, 'NULL') : celda.numero ?? (celda || h('span.nada', null, '(vacío)')));

/** `sobran` son las filas que se marcan porque no deberían estar así; si se sabe la `columna`, solo se marca esa. */
export function tabla({ columnas, filas }, titulo, { sobran = [], columna = null } = {}) {
  const numerica = columnas.map((_, i) => filas.some((f) => f[i]?.numero) && filas.every((f) => f[i] === null || f[i].numero));
  const clase = (i, n) => `${numerica[i] ? 'numero' : ''} ${i === columna && sobran.includes(n) ? 'distinta' : ''}`;
  return h('figure.tabla', null,
    titulo && h('figcaption', null, enLinea(titulo)),
    h('div.tabla-marco', { tabindex: '0', role: 'group', 'aria-label': `Tabla${titulo ? ` ${titulo.replace(/`/g, '')}` : ''}, ${plural(filas.length, 'fila', 'filas')}` },
      h('table', null,
        h('thead', null, h('tr', null, columnas.map((c, i) => h('th', { scope: 'col', clase: clase(i) }, c)))),
        h('tbody', null, filas.slice(0, MAX_VISIBLES).map((f, n) =>
          h('tr', { clase: columna === null && sobran.includes(n) ? 'distinta' : '' }, f.map((c, i) => h('td', { clase: clase(i, n) }, contenido(c)))))))),
    filas.length === 0 && h('p.tabla-nota', null, 'Ninguna fila.'),
    filas.length > MAX_VISIBLES && h('p.tabla-nota', null, `Y ${filas.length - MAX_VISIBLES} filas más.`));
}

/** Una tabla corta dentro de un botón, donde solo caben textos. */
export const miniatura = ({ columnas, filas }) => h('span.miniatura', { estilo: { '--columnas': columnas.length } },
  columnas.map((c) => h('span.titulo', null, c)), filas.flat().map((c) => h('span', null, contenido(c))));

/** Las tablas de una base que nombra un código. */
export function tablasNombradas(base, codigo) {
  const palabras = codigo.toLowerCase().match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? [];
  return Object.keys(base.tablas).filter((n) => palabras.includes(n.toLowerCase()));
}

export const dibujarTablas = (base, nombres) => nombres.map((n) => tabla(base.tablas[n], `\`${n}\``));

/** Los datos que llegan de afuera, con el nombre que tienen en la consulta. */
const queLlegan = (valores) => tabla({ columnas: ['nombre', 'valor'], filas: Object.entries(valores).map(([n, v]) => [`:${n}`, typeof v === 'number' ? { numero: String(v) } : v]) });

/** Todas las tablas de un reto, cerradas si son varias para que quepan, y los valores que recibe. */
export function tablasDelReto(base, valores) {
  return [
    Object.keys(valores).length > 0 && h('div.archivos', null, h('h3', null, 'Los valores que llegan'), queLlegan(valores)),
    lasTablas(base),
  ];
}

function lasTablas(base) {
  const todas = Object.entries(base.tablas);
  if (todas.length === 1) return h('div.archivos', null, h('h3', null, 'La tabla'), dibujarTablas(base, [todas[0][0]]));
  return todas.length > 0 && h('div.archivos', null, h('h3', null, 'Las tablas'), todas.map(([nombre, t]) =>
    h('details.prueba', null,
      h('summary', null, h('code', null, nombre), h('span.tabla-nota', null, plural(t.filas.length, 'fila', 'filas'))),
      h('p.tabla-nota', null, t.columnas.join(', ')),
      tabla(t))));
}

const ACCIONES = {
  INSERT: (n) => `Se ${n === 1 ? 'agregó' : 'agregaron'} ${plural(n, 'fila', 'filas')}.`,
  UPDATE: (n) => `Se ${n === 1 ? 'cambió' : 'cambiaron'} ${plural(n, 'fila', 'filas')}.`,
  DELETE: (n) => `Se ${n === 1 ? 'borró' : 'borraron'} ${plural(n, 'fila', 'filas')}.`,
  REPLACE: (n) => `Se ${n === 1 ? 'puso' : 'pusieron'} ${plural(n, 'fila', 'filas')}.`,
};

/** Lo que hizo un programa: sus resultados o, si solo cambió datos, cómo quedaron las tablas. */
export function loQueHizo(r) {
  const { resultados, cambios, tablas, cambiadas, borradas } = r;
  const partes = [
    ...cambios.map(({ accion, filas }) => h('p.tabla-nota', null, filas === 0 ? 'No cambió ninguna fila.' : ACCIONES[accion](filas))),
    ...borradas.map((n) => h('p.tabla-nota', null, enLinea(`La tabla \`${n}\` ya no existe.`))),
    ...resultados.map((t, i) => tabla(t, resultados.length > 1 ? `Resultado ${i + 1}` : 'Resultado')),
    ...(resultados.length ? [] : cambiadas.map((n) => tabla(tablas[n], `Así queda \`${n}\``))),
  ];
  if (!partes.length && !r.error) partes.push(h('p.tabla-nota', null, r.vacio ? 'Todavía no hay ninguna instrucción.' : 'Listo. Esta instrucción no muestra nada.'));
  return [...alEjecutar(r, 'SQLite'), ...partes];
}

/** Por qué un programa todavía no resuelve el reto. */
export function detalleSQL(informe, error) {
  const { pruebas, revisiones, aviso } = informe;
  if (informe.error) return [tarjetaError(informe.error, 'SQLite')];
  if (pruebas[0].vacio) return [tarjetaAviso('Todavía no hay ninguna instrucción. Lo que empieza con `--` es un comentario y no se ejecuta.')];

  const partes = [error && tarjetaError(error, 'SQLite'), aviso && tarjetaAviso(aviso), resumen(informe)].filter(Boolean);
  const primera = pruebas.findIndex((p) => !p.ok);
  if (primera < 0) return [...partes, listaRevisiones(revisiones)];
  return [...partes, ...pruebas.map((p, i) =>
    tarjetaPrueba({ ok: p.ok, titulo: p.texto ? enLinea(p.texto) : (i === 0 ? 'Con las tablas del reto' : 'Con otros datos'), abierta: i === primera },
      p.valores && queLlegan(p.valores),
      p.partes.filter((x) => p.ok || !x.ok).map(comparacion)))];
}

function comparacion({ titulo, esperada, obtenida, texto, ok, consejo, sobran, columna }) {
  const caja = (que, contenido) => h('div', null, h('p.tabla-nota', null, que), contenido);
  return h('div.comparacion', null,
    titulo && h('p', null, enLinea(titulo)),
    !ok && consejo && h('p.consejo', null, enLinea(consejo)),
    texto && h('div.comparar', null, caja('Se espera', h('p', null, texto[0])), caja('Pasa', h('p', null, texto[1]))),
    // Una al lado de la otra, si no son muy anchas.
    esperada && h('div.comparar', { clase: Math.max(esperada.columnas.length, obtenida?.columnas.length ?? 0) > 3 ? 'apilada' : '' },
      caja('Se espera', tabla(esperada)),
      caja('Tu resultado', obtenida ? tabla(obtenida, null, { sobran, columna }) : h('p.nada', null, 'Nada todavía'))));
}
