// Abre bases de datos de SQLite que viven en la memoria y ejecuta instrucciones en ellas.
import iniciar from 'https://cdn.jsdelivr.net/npm/@sqlite.org/sqlite-wasm@3.55.0-build1/dist/index.mjs';

const { capi, oo1 } = await iniciar({ print() {}, printErr() {} });

const MAX_FILAS = 2000; // las que se leen de un resultado

/** Un error de SQLite. `lugar` es la posición dentro de la instrucción, si se sabe. */
export class ErrorDeSQL extends Error {
  constructor(mensaje, lugar) { super(mensaje); this.lugar = lugar; }
}
export class DemasiadasFilas extends Error {}

/** SQLite cuenta en bytes, y las tildes ocupan dos. */
function enLetras(texto, bytes) {
  return bytes < 0 ? null : new TextDecoder().decode(new TextEncoder().encode(texto).slice(0, bytes)).length;
}

/** Un número lleva su texto: así 2.0 no se confunde con 2. */
function leerCelda(puntero, i) {
  const tipo = capi.sqlite3_column_type(puntero, i);
  if (tipo === capi.SQLITE_NULL) return null;
  if (tipo === capi.SQLITE_FLOAT) {
    const n = capi.sqlite3_column_double(puntero, i);
    return { numero: Number.isInteger(n) && Math.abs(n) < 1e15 ? n.toFixed(1) : String(n) };
  }
  const texto = capi.sqlite3_column_text(puntero, i);
  return tipo === capi.SQLITE_INTEGER ? { numero: texto } : texto;
}

export function abrirBase(inicial = '') {
  const db = new oo1.DB(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  if (inicial.trim()) db.exec(inicial);

  /** Ejecuta una instrucción. Devuelve su tabla, si muestra una, y cuántas filas cambió. */
  function ejecutar(texto) {
    const antes = capi.sqlite3_total_changes(db.pointer);
    let consulta = null;
    try {
      consulta = db.prepare(texto);
      const columnas = consulta.columnCount ? consulta.getColumnNames([]) : null;
      const filas = [];
      for (;;) {
        const paso = capi.sqlite3_step(consulta.pointer);
        if (paso === capi.SQLITE_DONE) break;
        if (paso !== capi.SQLITE_ROW) throw new Error('falló');
        if (filas.length === MAX_FILAS) throw new DemasiadasFilas();
        filas.push(columnas.map((_, i) => leerCelda(consulta.pointer, i)));
      }
      return { tabla: columnas && { columnas, filas }, cambios: capi.sqlite3_total_changes(db.pointer) - antes };
    } catch (e) {
      if (e instanceof DemasiadasFilas) throw e;
      const lugar = capi.sqlite3_error_offset(db.pointer);
      throw new ErrorDeSQL(capi.sqlite3_errmsg(db.pointer), enLetras(texto, lugar));
    } finally {
      consulta?.finalize();
    }
  }

  const valores = (sql) => ejecutar(sql).tabla.filas.map((f) => f.map((c) => c?.numero ?? c));
  const citar = (nombre) => `"${nombre.replace(/"/g, '""')}"`;

  return {
    ejecutar,
    cerrar: () => db.close(),
    /** Lo que se cambió después de un BEGIN sin COMMIT se pierde al salir. Dice si pasó eso. */
    abandonar() {
      const abierta = !capi.sqlite3_get_autocommit(db.pointer);
      if (abierta) ejecutar('ROLLBACK');
      return abierta;
    },
    /** Las tablas y vistas con sus columnas: { cerros: ['id', 'nombre'] }. */
    esquema() {
      const nombres = valores("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite%' ORDER BY rowid").flat();
      return Object.fromEntries(nombres.map((n) => {
        try { return [n, valores(`PRAGMA table_info(${citar(n)})`).map((c) => c[1])]; } catch { return [n, []]; } // una vista de una tabla que ya no está
      }));
    },
    /** Todo lo que hay guardado: { cerros: { columnas, filas } }. */
    contenido() {
      return Object.fromEntries(Object.keys(this.esquema()).flatMap((n) => {
        try { return [[n, ejecutar(`SELECT * FROM ${citar(n)}`).tabla]]; } catch { return []; }
      }));
    },
  };
}
