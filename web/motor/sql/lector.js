// Lee un programa de SQL sin ejecutarlo: lo separa en palabras y en instrucciones.

const PIEZA = new RegExp([
  /(?<nada>\s+|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/,
  /(?<texto>'(?:[^']|'')*(?:'|$))/,
  /(?<nombre>"(?:[^"]|"")*(?:"|$))/, // un nombre entre comillas dobles
  /(?<numero>\d+(?:\.\d+)?|\.\d+)/,
  /(?<palabra>[\p{L}_][\p{L}\p{N}_]*)/,
  /(?<signo><>|!=|<=|>=|==|\|\||[^\s])/,
].map((r) => r.source).join('|'), 'gu');

/** Las piezas con sentido, cada una con su lugar. `alta` es la palabra en mayúsculas, para comparar. */
export function leerPiezas(codigo) {
  return [...codigo.matchAll(PIEZA)].filter((m) => m.groups.nada === undefined).map((m) => {
    const tipo = Object.keys(m.groups).find((t) => m.groups[t] !== undefined);
    return { tipo, texto: m[0], alta: tipo === 'palabra' ? m[0].toUpperCase() : m[0], inicio: m.index, fin: m.index + m[0].length };
  });
}

/** Una instrucción termina en punto y coma. La última puede no llevarlo. */
export function leerInstrucciones(codigo) {
  const instrucciones = [];
  let piezas = [];
  const cerrar = (fin) => {
    if (piezas.length) instrucciones.push({ piezas, inicio: piezas[0].inicio, texto: codigo.slice(piezas[0].inicio, fin) });
    piezas = [];
  };
  for (const p of leerPiezas(codigo)) {
    // Un TRIGGER lleva otras instrucciones adentro y termina en END.
    const adentro = piezas[0]?.alta === 'CREATE' && piezas.slice(1, 3).some((x) => x.alta === 'TRIGGER') && piezas.at(-1).alta !== 'END';
    if (p.texto === ';' && !adentro) cerrar(p.fin);
    else piezas.push(p);
  }
  cerrar(codigo.length);
  return instrucciones;
}

/** A qué profundidad de paréntesis está cada pieza. */
export function niveles(piezas) {
  let nivel = 0;
  return piezas.map(({ texto }) => {
    if (texto === ')') nivel--;
    const suyo = nivel;
    if (texto === '(') nivel++;
    return suyo;
  });
}

export const CLAUSULAS = ['SELECT', 'FROM', 'WHERE', 'GROUP', 'HAVING', 'ORDER', 'LIMIT'];

/**
 * Las partes de la consulta principal: { SELECT: [...piezas], FROM: [...] }.
 * Lo que está entre paréntesis queda dentro de la parte donde aparece.
 */
export function leerClausulas(piezas) {
  const nivel = niveles(piezas);
  const partes = {};
  let actual = null;
  for (const [i, p] of piezas.entries()) {
    if (nivel[i] === 0 && ['UNION', 'INTERSECT', 'EXCEPT'].includes(p.alta)) break;
    if (nivel[i] === 0 && CLAUSULAS.includes(p.alta) && !(p.alta in partes)) partes[actual = p.alta] = [];
    else if (actual) partes[actual].push(p);
  }
  return partes;
}

/** Separa por comas, sin entrar en los paréntesis. */
export function porComas(piezas) {
  const nivel = niveles(piezas);
  const grupos = [[]];
  for (const [i, p] of piezas.entries()) {
    if (p.texto === ',' && nivel[i] === 0) grupos.push([]);
    else grupos.at(-1).push(p);
  }
  return grupos.filter((g) => g.length);
}

export const RESERVADAS = new Set(`ADD ALL ALTER AND AS ASC AVG BEGIN BETWEEN BY CASE CAST CHECK COALESCE COLUMN COMMIT COUNT CREATE CROSS
  CURRENT_DATE DATE DEFAULT DELETE DESC DISTINCT DROP ELSE END EXCEPT EXISTS FOREIGN FROM FULL GLOB GROUP HAVING IF IFNULL IN INDEX INNER INSERT
  INTEGER INTERSECT INTO IS JOIN KEY LEFT LENGTH LIKE LIMIT LOWER MAX MIN NATURAL NOT NULL OFFSET ON OR ORDER OUTER OVER PARTITION PRIMARY
  RANK REAL RECURSIVE REFERENCES RENAME REPLACE RIGHT ROLLBACK ROUND ROW_NUMBER SELECT SET SUBSTR SUM TABLE TEXT THEN TO TOTAL TRANSACTION TRIM
  UNION UNIQUE UPDATE UPPER USING VALUES VIEW WHEN WHERE WITH`.split(/\s+/));
