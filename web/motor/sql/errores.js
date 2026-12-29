// Explica en español los errores de SQLite y los descuidos que no dan error.
import { parecido } from '../comun.js';
import { DemasiadasFilas } from './base.js';
import { CLAUSULAS, RESERVADAS, leerClausulas, niveles, porComas } from './lector.js';

const ESCRITURA = 'Error de escritura';
const NOMBRE = 'Nombre desconocido';
const REGLA = 'La tabla no lo acepta';
const ORDEN = 'El orden es `SELECT`, `FROM`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY` y `LIMIT`.';

const citar = (nombres) => nombres.map((n) => `\`${n}\``).join(', ').replace(/, ([^,]*)$/, ' y $1');
const quizas = (nombre) => (nombre ? ` ¿Querías escribir \`${nombre}\`?` : '');
const sinComillas = (texto) => texto.replace(/^(["'])(.*?)\1?$/, '$2');

/** Un error con su línea y su explicación. `esquema` son las tablas que hay en ese momento. */
export function describirError(e, { instruccion, codigo, esquema }) {
  if (e instanceof DemasiadasFilas) {
    return { tipo: 'Demasiadas filas', linea: null, detalle: '', explicacion: 'El resultado tiene miles de filas y lo detuve. ¿Falta decir cómo se unen las tablas?' };
  }
  const { piezas, inicio } = instruccion;
  const detalle = e.message;
  let lugar = e.lugar;
  for (const [patron, tipo, explicar] of ERRORES) {
    const m = detalle.match(patron);
    if (!m) continue;
    // Si SQLite no dice dónde fue, se busca el nombre del que habla.
    if (lugar === null && m[1]) lugar = piezas.findLast((p) => p.alta === m[1].toUpperCase())?.inicio - inicio;
    const i = Number.isInteger(lugar) ? piezas.findIndex((p) => p.inicio - inicio >= lugar) : -1;
    const explicacion = explicar({ piezas, i, esquema, dato: m.slice(1) });
    if (detalle === 'incomplete input') lugar = piezas.at(-1).inicio - inicio;
    return { tipo, linea: lineaDe(codigo, inicio + (Number.isInteger(lugar) ? lugar : 0)), detalle, explicacion };
  }
  return { tipo: 'Error de SQL', linea: lineaDe(codigo, inicio), detalle, explicacion: 'Algo salió mal en esta instrucción. Lee el mensaje de SQLite: suele nombrar la parte que causó el problema.' };
}

const lineaDe = (codigo, lugar) => codigo.slice(0, lugar).split('\n').length;

// Cada error: cómo lo dice SQLite, el título y la explicación.
const ERRORES = [
  [/^near "(.*)": syntax error$/s, ESCRITURA, deEscritura],
  [/^incomplete input$/, ESCRITURA, ({ piezas }) => {
    if (abiertos(piezas) > 0) return 'Falta cerrar un paréntesis.';
    if (casosAbiertos(piezas) > 0) return SIN_END;
    const ultima = piezas.at(-1);
    if (piezas[0].alta === 'WITH' && ultima.texto === ')') return 'Después de los pasos de `WITH` falta la consulta que los usa.';
    return piezas.length === 1 ? `Después de \`${ultima.texto}\` falta el resto de la instrucción.` : `La instrucción termina antes de tiempo: falta algo después de \`${ultima.texto}\`.`;
  }],
  [/^unrecognized token: "(.*)"$/s, ESCRITURA, ({ dato: [pieza] }) => {
    if (/^['"]/.test(pieza)) return 'Falta cerrar la comilla de este texto.';
    if (COMILLAS_CURVAS.test(pieza)) return CON_COMILLAS_CURVAS;
    return `SQL no entiende el signo \`${pieza}\`.`;
  }],
  [/^no such column: (.*?)(?: - should this be a string literal in single-quotes\?)?$/s, NOMBRE, deColumna],
  [/^table (\S+) has no column named (.*)$/, NOMBRE, ({ dato: [tabla, nombre], esquema }) => {
    const suyas = esquema[tabla] ?? [];
    return `La tabla \`${tabla}\` no tiene ninguna columna \`${nombre}\`.${quizas(parecido(nombre, suyas)) || ` Las que hay son ${citar(suyas)}.`}`;
  }],
  [/^no such table: (?:main\.)?(.*)$/, NOMBRE, ({ dato: [nombre], esquema }) => {
    const tablas = Object.keys(esquema);
    const similar = parecido(nombre, tablas);
    if (similar) return `No hay ninguna tabla \`${nombre}\`.${quizas(similar)}`;
    if (!tablas.length) return `No hay ninguna tabla \`${nombre}\`: todavía no has creado ninguna.`;
    return `No hay ninguna tabla \`${nombre}\`. ${tablas.length === 1 ? 'La única es' : 'Las que hay son'} ${citar(tablas)}.`;
  }],
  [/^no such function: (.*)$/, NOMBRE, ({ dato: [nombre] }) => DE_OTROS[nombre.toUpperCase()]
    ?? `SQLite no tiene la función \`${nombre}\`.${quizas(parecido(nombre.toUpperCase(), FUNCIONES))}`],
  [/^ambiguous column name: (.*)$/, 'Nombre repetido', ({ piezas, dato: [nombre], esquema }) => {
    const corto = nombre.split('.').at(-1);
    const una = tablasUsadas(piezas, esquema).find(({ tabla }) => esquema[tabla].includes(corto));
    return `Varias de las tablas que uniste tienen una columna \`${corto}\`. Di de cuál hablas, por ejemplo \`${una?.alias ?? una?.tabla ?? 'tabla'}.${corto}\`.`;
  }],
  [/^misuse of (?:aggregate|aliased aggregate)(?: function)?:? (\w+)/, 'Cálculo fuera de lugar', ({ piezas, i, dato: [nombre] }) => {
    const antes = piezas.slice(0, Math.max(i, 0)).findLast((p) => CLAUSULAS.includes(p.alta));
    // SQLite culpa al cálculo de SELECT cuando WHERE usa su alias.
    const alias = piezas.slice(0, piezas.findIndex((p) => p.alta === 'FROM')).filter((p, k) => ['AS', ')'].includes(piezas[k - 1]?.alta)).map((p) => p.alta);
    const suyo = leerClausulas(piezas).WHERE?.find((p) => alias.includes(p.alta) && p.alta !== ')');
    if (suyo) return `\`${suyo.texto}\` es un cálculo que resume varias filas, y \`WHERE\` mira las filas una por una, antes de agruparlas. Para filtrar grupos se usa \`HAVING\`.`;
    if (antes?.alta === 'WHERE' && ['=', '>', '<', '>=', '<=', '<>', '!='].includes(piezas[i - 1]?.texto)) return `\`WHERE\` mira las filas una por una, así que ahí no cabe \`${nombre}\`. Para comparar con un cálculo, usa una consulta entre paréntesis: \`(SELECT ${nombre}(...) FROM ...)\`.`;
    if (antes?.alta === 'WHERE') return `\`WHERE\` mira las filas una por una, antes de agruparlas, así que ahí no cabe \`${nombre}\`. Para filtrar grupos se usa \`HAVING\`.`;
    return `\`${nombre}\` no se puede usar aquí. ¿Está dentro de otro cálculo, como \`SUM(COUNT(...))\`? Para resumir un resumen hace falta una consulta dentro de otra.`;
  }],
  [/^misuse of (?:aliased )?window function (\w+)/, 'Cálculo fuera de lugar', ({ piezas, i, dato: [nombre] }) => (piezas[i + 1]?.texto === '(' && !piezas.slice(i).some((p) => p.alta === 'OVER')
    ? `\`${nombre}\` necesita saber cómo mirar a las otras filas: \`${nombre}() OVER (ORDER BY ...)\`.`
    : `\`${nombre}\` se calcula con \`OVER\`, y eso solo puede ir en \`SELECT\` y en \`ORDER BY\`. Para filtrar por él, calcúlalo antes con \`WITH\`.`)],
  [/^aggregate functions are not allowed in the GROUP BY clause$/, 'Cálculo fuera de lugar', () => '`GROUP BY` lleva las columnas que forman los grupos, no los cálculos.'],
  [/^HAVING clause on a non-aggregate query$/, 'HAVING sin grupos', () => '`HAVING` filtra grupos, y aquí no hay ninguno. Para filtrar filas se usa `WHERE`.'],
  [/^(ORDER BY|LIMIT) clause should come after (\S+(?: ALL)?) not before$/, ESCRITURA, ({ dato: [parte, union] }) => `Con \`${union}\`, \`${parte}\` va una sola vez, al final, y se aplica a todo el conjunto.`],
  [/^table "?(.*?)"? has more than one primary key$/, 'Dos claves primarias', () => 'Una tabla tiene una sola clave primaria. Si la forman dos columnas juntas, escribe al final `PRIMARY KEY (una, otra)`.'],
  [/^Cannot add a NOT NULL column with default value NULL$/, REGLA, () => 'Las filas que ya están quedarían sin dato en esa columna. Agrega un valor inicial con `DEFAULT`.'],
  [/^wrong number of arguments to function (\w+)/, 'Faltan o sobran datos', ({ dato: [nombre] }) => `\`${nombre}\` no recibe esa cantidad de datos. Revisa lo que va entre sus paréntesis.`],
  [/^row value misused$/, 'Sobran columnas', () => 'Hay un grupo de datos donde solo cabe uno. Si es una consulta de adentro, haz que muestre una sola columna.'],
  [/^sub-select returns (\d+) columns - expected (\d+)$/, 'Sobran columnas', ({ dato: [hay, van] }) => `La consulta de adentro entrega ${hay} columnas y aquí ${van === '1' ? 'solo cabe una' : `caben ${van}`}.`],
  [/^SELECTs to the left and right of (.*) do not have the same number of result columns$/, 'Las consultas no encajan', ({ dato: [signo] }) => `Las consultas que une \`${signo}\` deben mostrar la misma cantidad de columnas.`],
  [/^\d+(?:st|nd|rd|th) (ORDER|GROUP) BY term out of range/, 'Número fuera de lugar', ({ dato: [donde] }) => `En \`${donde} BY\`, un número es la posición de una columna del resultado, y no hay tantas. Usa mejor el nombre.`],
  [/^\S+ (?:ORDER|GROUP) BY term does not match any column in the result set$/, NOMBRE, () => 'Al ordenar consultas unidas, usa el nombre de una columna de la primera.'],
  [/^table (\S+) has (\d+) columns but (\d+) values were supplied$/, 'No cuadran los datos', ({ dato: [tabla, columnas, valores] }) => `\`${tabla}\` tiene ${contar(columnas, 'columna')} y escribiste ${contar(valores, 'dato')}. Completa los que faltan o di qué columnas llenas: \`INSERT INTO ${tabla} (...)\`.`],
  [/^(\d+) values for (\d+) columns$/, 'No cuadran los datos', ({ dato: [valores, columnas] }) => `Nombraste ${contar(columnas, 'columna')} y escribiste ${contar(valores, 'dato')}. Tiene que haber uno para cada una.`],
  [/^all VALUES must have the same number of terms$/, 'No cuadran los datos', () => 'Todas las filas deben tener la misma cantidad de datos. A una le falta o le sobra alguno.'],
  [/^UNIQUE constraint failed: (.*)$/, REGLA, ({ dato: [cual] }) => `Ya hay una fila con ese valor en ${citar(cual.split(', '))}, y ahí no se puede repetir.`],
  [/^NOT NULL constraint failed: (.*)$/, REGLA, ({ dato: [cual] }) => `\`${cual}\` no puede quedar sin dato.`],
  [/^CHECK constraint failed: (.*)$/s, REGLA, ({ dato: [regla] }) => `El dato no cumple la condición de la tabla: \`${regla}\`.`],
  [/^FOREIGN KEY constraint failed$/, REGLA, () => 'Esto dejaría una fila señalando a otra que no existe. Revisa que el id exista en la otra tabla, o borra primero las filas que lo usan.'],
  [/^datatype mismatch$/, REGLA, () => 'Una columna con `INTEGER PRIMARY KEY` solo acepta números enteros.'],
  [/^cannot store (\w+) value in (\w+) column (.*)$/, REGLA, ({ dato: [, tipo, columna] }) => `\`${columna}\` solo acepta datos de tipo \`${tipo}\`.`],
  [/^(?:table|view|index) "?(.*?)"? already exists$/, 'Ya existe', ({ dato: [nombre] }) => `Ya hay algo llamado \`${nombre}\`. Usa otro nombre.`],
  [/^duplicate column name: (.*)$/, 'Nombre repetido', ({ dato: [nombre] }) => `La columna \`${nombre}\` está dos veces.`],
  [/^unknown column "(.*)" in foreign key definition$/, NOMBRE, ({ dato: [nombre] }) => `\`FOREIGN KEY\` habla de la columna \`${nombre}\`, que no está en la tabla.`],
  [/^foreign key mismatch - "(.*)" referencing "(.*)"$/, REGLA, ({ dato: [, otra] }) => `La columna de \`${otra}\` a la que señalas debe ser \`PRIMARY KEY\` o \`UNIQUE\`.`],
  [/^cannot (commit|rollback) - no transaction is active$/, 'No hay nada abierto', () => 'No hay ningún `BEGIN` antes de esta línea, o ya se cerró.'],
  [/^cannot start a transaction within a transaction$/, 'Ya hay uno abierto', () => 'Ya hay un `BEGIN` abierto. Ciérralo con `COMMIT` o `ROLLBACK` antes de abrir otro.'],
  [/^a (?:NATURAL join may not have an ON or USING clause|JOIN clause is required before (?:ON|USING))$/, ESCRITURA, () => '`ON` va después de un `JOIN`, para decir cómo se unen las dos tablas.'],
];

const contar = (n, que) => `${n} ${que}${Number(n) === 1 ? '' : 's'}`;
const abiertos = (piezas) => piezas.reduce((n, p) => n + (p.texto === '(') - (p.texto === ')'), 0);
const casosAbiertos = (piezas) => piezas.reduce((n, p) => n + (p.alta === 'CASE') - (p.alta === 'END'), 0);
const SIN_END = 'Falta cerrar el `CASE` con `END`.';
const COMILLAS_CURVAS = /[“”‘’«»]/;
const CON_COMILLAS_CURVAS = 'Estas comillas no sirven en SQL. Usa la comilla simple recta: `\'`.';

const esNombre = (texto, esquema) => Object.entries(esquema).some(([t, columnas]) => [t, ...columnas].some((n) => n.toLowerCase() === texto.toLowerCase()));

/** Una palabra de SQL mal escrita. Los nombres propios de las tablas no cuentan. */
function reservadaParecida(pieza, esquema) {
  if (pieza?.tipo !== 'palabra' || RESERVADAS.has(pieza.alta) || esNombre(pieza.texto, esquema)) return null;
  return parecido(pieza.alta, [...RESERVADAS]);
}

// Descuidos propios de cada instrucción. Se comparan con lo escrito hasta donde
// SQLite se detuvo: las palabras en mayúsculas, separadas por un espacio.
const ADENTRO = 'La consulta de adentro va entre paréntesis.';
const FORMAS = [
  [/^UPDATE FROM$/, 'La tabla va justo después de `UPDATE`, sin `FROM`: `UPDATE tabla SET columna = valor`.'],
  [/^DELETE \*$/, '`DELETE` borra filas completas, así que no lleva `*`: `DELETE FROM tabla WHERE ...`.'],
  [/^INSERT INTO \S+ SET$/, '`SET` es de `UPDATE`. Aquí van las columnas entre paréntesis y después `VALUES (...)`.'],
  [/^INSERT INTO \S+ (?!VALUES|SELECT|\()\S+$/, 'Las columnas van entre paréntesis: `INSERT INTO tabla (columna, otra) VALUES (...)`.'],
  [/^INSERT .* VALUES (?!\()\S+$/, 'Los datos de cada fila van entre paréntesis: `VALUES (...)`.'],
  [/^INSERT .* VALUES .*\) \($/, 'Entre una fila y otra va una coma: `VALUES (...), (...)`.'],
  [/^(CREATE|DROP|ALTER) (?!TABLE|VIEW|INDEX)\S+$/, (accion) => `Después de \`${accion}\` hay que decir qué: \`${accion} TABLE\`.`],
  [/^CREATE TABLE \S+ (?!\()\S+$/, 'Las columnas van entre paréntesis: `CREATE TABLE tabla (...)`.'],
  [/^CREATE TABLE .*[(,] PRIMARY KEY (?!\()\S+$/, 'Las columnas de la clave van entre paréntesis: `PRIMARY KEY (una, otra)`.'],
  [/^CREATE TABLE .*[(,] FOREIGN KEY (?!\()\S+$/, 'La columna va entre paréntesis: `FOREIGN KEY (columna) REFERENCES tabla (id)`.'],
  [/^CREATE TABLE .* CHECK (?!\()\S+$/, 'La condición de `CHECK` va entre paréntesis: `CHECK (precio > 0)`.'],
  [/^CREATE TABLE .* REFERENCES (\S+) (?![(,)])\S+$/, (tabla) => `La columna que señalas va entre paréntesis: \`REFERENCES ${tabla.toLowerCase()} (id)\`. Si lo que sigue es otra columna, falta una coma.`],
  [/^CREATE TABLE .*, (?:PRIMARY KEY|FOREIGN KEY|CHECK|UNIQUE) \(.*, \S+$/, 'Las columnas van primero. Las reglas de toda la tabla, como `PRIMARY KEY (...)`, van al final.'],
  [/^CREATE TABLE .* NOTNULL$/, 'Son dos palabras: `NOT NULL`.'],
  [/^CREATE VIEW \S+ SELECT$/, 'Entre el nombre y la consulta va `AS`: `CREATE VIEW nombre AS SELECT ...`.'],
  [/^CREATE (?:UNIQUE )?INDEX ON$/, 'El índice necesita un nombre: `CREATE INDEX nombre ON tabla (columna)`.'],
  [/^CREATE (?:UNIQUE )?INDEX \S+ (?!ON )\S+$/, 'Entre el nombre del índice y la tabla va `ON`: `CREATE INDEX nombre ON tabla (columna)`.'],
  [/^CREATE (?:UNIQUE )?INDEX \S+ ON \S+ (?!\()\S+$/, 'La columna va entre paréntesis: `CREATE INDEX nombre ON tabla (columna)`.'],
  [/^ALTER TABLE \S+ RENAME (?:COLUMN )?\S+ (?!TO )\S+$/, 'Entre el nombre viejo y el nuevo va `TO`.'],
  [/ (ROW_NUMBER|RANK|DENSE_RANK) \( \) \($/, (nombre) => `Falta \`OVER\` antes de este paréntesis: \`${nombre}() OVER (...)\`.`],
  [/ OVER (?:ORDER|PARTITION) /, 'Lo que sigue a `OVER` va entre paréntesis: `OVER (ORDER BY ...)`.'],
  [/ OVER \( ORDER .* PARTITION$/, 'Dentro de `OVER`, `PARTITION BY` va antes de `ORDER BY`.'],
  [/^WITH \S+ AS SELECT$/, 'Los pasos de `WITH` van entre paréntesis: `WITH nombre AS (SELECT ...)`.'],
  [/^WITH .* WITH$/, '`WITH` se escribe una sola vez. Los pasos se separan con comas.'],
  [/ (?:EXISTS|IN|=|<>|!=|<|>|<=|>=) SELECT$/, ADENTRO],
  [/ JOIN ON$/, 'Falta la tabla entre `JOIN` y `ON`.'],
];

function deEscritura({ piezas, i, esquema, dato: [cerca] }) {
  const esta = piezas[i];
  const antes = piezas[i - 1];
  const hastaAqui = piezas.slice(0, i + 1).map((p) => p.alta).join(' ');
  for (const [forma, explicacion] of FORMAS) {
    const m = i > 0 && hastaAqui.match(forma);
    if (m) return typeof explicacion === 'string' ? explicacion : explicacion(m[1]);
  }
  if (cerca === ';' && abiertos(piezas) > 0) {
    return piezas[0].alta === 'CREATE' ? 'Dentro de los paréntesis, las columnas se separan con comas, no con punto y coma.' : 'Falta cerrar un paréntesis antes del punto y coma.';
  }
  if (!esta) return `Algo no encaja cerca de \`${cerca}\`. Revisa lo que está justo antes.`;
  if (i === 0) {
    const similar = reservadaParecida(esta, esquema);
    return similar ? `No entiendo \`${cerca}\`.${quizas(similar)}` : `Una instrucción no puede empezar por \`${cerca}\`. Lo normal es empezar por \`SELECT\`.`;
  }
  if (piezas.some((p) => p.tipo !== 'texto' && COMILLAS_CURVAS.test(p.texto))) return CON_COMILLAS_CURVAS;
  // SQLite se detiene una palabra después de la que está mal: por eso se miran las dos.
  for (const p of [esta, antes]) {
    const similar = reservadaParecida(p, esquema);
    if (similar) return `No entiendo \`${p.texto}\`.${quizas(similar)}`;
  }
  if (['ORDER', 'GROUP', 'PARTITION'].includes(antes.alta)) return `Después de \`${antes.alta}\` va \`BY\`: \`${antes.alta} BY ${cerca}\`.`;
  if (antes.alta === 'TOP' || cerca.toUpperCase() === 'TOP') return 'SQLite no usa `TOP`. Para quedarte con las primeras filas, termina la consulta con `LIMIT`.';
  if (antes.texto === ',') return `Sobra la coma que está antes de \`${cerca}\`.`;
  if (antes.texto === '=' && ['>', '<'].includes(cerca)) return `Los signos van al revés: \`${cerca}=\`.`;
  if (cerca === '=' && ['>', '<', '!'].includes(antes.texto)) return `Escribe los dos signos juntos: \`${antes.texto}=\`.`;

  if (antes.alta === 'AS') return `\`${cerca}\` es una palabra de SQL y no sirve como nombre. Usa otro.`;
  if (antes.alta === 'NOT' && ['IN', 'LIKE', 'BETWEEN'].includes(esta.alta)) return `La columna va antes de \`NOT\`: \`columna NOT ${esta.alta}\`.`;

  const suyas = piezas.slice(0, i);
  const primera = piezas[0].alta;
  const ultima = suyas.findLast((p) => ['BETWEEN', 'AND', 'IN', 'WHEN', 'THEN', 'VALUES'].includes(p.alta))?.alta;
  if (ultima === 'BETWEEN' && [',', 'Y', 'OR', ')'].includes(esta.alta)) return '`BETWEEN` lleva `AND` entre los dos valores: `BETWEEN 1 AND 5`.';
  if (ultima === 'IN' && (antes.alta === 'IN' || abiertos(suyas) === 0) && ['texto', 'numero', 'signo'].includes(esta.tipo)) return 'Los valores de `IN` van entre paréntesis: `IN (\'a\', \'b\')`.';
  if (ultima === 'WHEN' && !['=', '<', '>'].includes(cerca) && esta.tipo !== 'signo') return 'Entre la condición de `WHEN` y su resultado va `THEN`.';
  if (primera === 'WITH' && esta.alta === 'SELECT' && antes.texto === '(' && piezas[i - 2]?.alta !== 'AS') return 'Entre el nombre y el paréntesis va `AS`: `WITH nombre AS (...)`.';
  if (primera === 'DELETE' && i === 1) {
    return piezas[2]?.alta === 'FROM'
      ? '`DELETE` borra filas completas, así que no lleva columnas. Para vaciar un solo dato se usa `UPDATE tabla SET columna = NULL`.'
      : 'Falta `FROM`: `DELETE FROM tabla`.';
  }
  if (primera === 'INSERT' && i === 1) return 'Falta `INTO`: `INSERT INTO tabla`.';
  if (primera === 'UPDATE' && !suyas.some((p) => p.alta === 'SET')) return 'Falta `SET`, para decir qué cambia: `UPDATE tabla SET columna = valor`.';
  const pendientes = abiertos(suyas);
  if (CLAUSULAS.includes(esta.alta)) {
    if (casosAbiertos(suyas) > 0) return SIN_END;
    if (pendientes > 0) return `Falta cerrar un paréntesis antes de \`${cerca}\`.`;
    const desde = suyas.findLastIndex((p) => p.alta === 'SELECT');
    const nivel = niveles(piezas);
    const anteriores = suyas.slice(desde).filter((p, k) => nivel[desde + k] === nivel[i] && CLAUSULAS.includes(p.alta));
    const tarde = anteriores.find((p) => CLAUSULAS.indexOf(p.alta) > CLAUSULAS.indexOf(esta.alta));
    if (tarde && esta.alta !== 'SELECT') return `\`${esta.alta}\` va antes de \`${tarde.alta}\`. ${ORDEN}`;
    if (anteriores.some((p) => p.alta === esta.alta) && esta.alta !== 'SELECT') return `Hay dos \`${esta.alta}\` en la misma consulta. Une las condiciones con \`AND\` o con \`OR\`.`;
    if (antes.alta !== 'BY' && (antes.tipo === 'signo' && antes.texto !== ')' && antes.texto !== '*')) return `Falta algo entre \`${antes.texto}\` y \`${cerca}\`.`;
    if (['AND', 'OR', 'NOT', 'WHERE', 'FROM', 'SELECT', 'BY', 'HAVING', 'IN', 'LIKE', 'BETWEEN'].includes(antes.alta)) return `Falta algo entre \`${antes.texto}\` y \`${cerca}\`.`;
  }
  if (['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'BEGIN', 'COMMIT', 'ROLLBACK'].includes(esta.alta)) return `Aquí empieza otra instrucción. Termina la anterior con punto y coma: \`;\`.`;
  if (cerca === ')') return pendientes > 0 ? `Falta algo antes de \`)\`.` : 'Sobra un paréntesis: este no abre en ninguna parte.';
  if (antes.texto === '*' && !suyas.some((p) => p.alta === 'FROM')) return `Falta \`FROM\` antes de \`${cerca}\`.`;
  if (['texto', 'nombre', 'numero'].includes(esta.tipo) || (esta.tipo === 'palabra' && !RESERVADAS.has(esta.alta))) {
    return pendientes > 0 || primera === 'SELECT'
      ? `Entre \`${antes.texto}\` y \`${cerca}\` falta algo: una coma, un signo o una palabra.`
      : `\`${cerca}\` no va aquí. Revisa lo que está justo antes.`;
  }
  return `Algo no encaja cerca de \`${cerca}\`. Revisa lo que está justo antes.`;
}

/** Las tablas que nombra una instrucción, cada una con su alias, si lo tiene. */
function tablasUsadas(piezas, esquema) {
  return piezas.flatMap((p, i) => {
    const tabla = Object.keys(esquema).find((t) => t.toUpperCase() === p.alta);
    if (!tabla || !['FROM', 'JOIN', ',', 'UPDATE', 'INTO'].includes(piezas[i - 1]?.alta)) return [];
    const sigue = piezas[i + 1]?.alta === 'AS' ? piezas[i + 2] : piezas[i + 1];
    return [{ tabla, alias: sigue && /^[\p{L}_]/u.test(sigue.texto) && !RESERVADAS.has(sigue.alta) ? sigue.texto : null }];
  });
}

function deColumna({ piezas, i, esquema, dato: [nombre] }) {
  if (COMILLAS_CURVAS.test(nombre)) return CON_COMILLAS_CURVAS;
  // ALTER TABLE le pone comillas al nombre, aunque no las tuviera.
  if (piezas[0].alta === 'ALTER') nombre = sinComillas(nombre);
  if (nombre.startsWith('"')) return `Las comillas dobles son para nombres de columnas. Los textos van entre comillas simples: \`'${sinComillas(nombre)}'\`.`;
  const [corto, alias] = nombre.split('.').reverse();
  const usadas = piezas.map((p) => p.texto.toLowerCase());
  const [cerca, lejos] = [true, false].map((si) => Object.entries(esquema).filter(([t]) => usadas.includes(t.toLowerCase()) === si));
  const suyas = [...new Set(cerca.flatMap(([, columnas]) => columnas))];
  const conAlias = alias && tablasUsadas(piezas, esquema).find((u) => u.alias && u.tabla.toLowerCase() === alias.toLowerCase());
  if (conAlias) return `En esta consulta, \`${conAlias.tabla}\` se llama \`${conAlias.alias}\`. Escribe \`${conAlias.alias}.${corto}\`.`;
  if (alias && suyas.includes(corto)) return `\`${alias}\` no es ninguna de las tablas de esta consulta, o esa tabla no tiene \`${corto}\`.`;
  const similar = parecido(corto, suyas);
  if (similar) return `No hay ninguna columna \`${nombre}\`.${quizas(similar)}`;
  const palabra = reservadaParecida(piezas[i], esquema);
  if (palabra) return `No entiendo \`${corto}\`.${quizas(palabra)}`;
  const otra = lejos.find(([, columnas]) => columnas.includes(corto));
  if (otra) return `\`${corto}\` está en la tabla \`${otra[0]}\`, y esta consulta no la usa.`;
  const antes = piezas[i - 1];
  const comparado = antes && (['=', '<>', '!=', '==', '>', '<', '>=', '<='].includes(antes.texto) || antes.alta === 'LIKE' || (['(', ','].includes(antes.texto) && piezas.slice(0, i).some((p) => ['IN', 'VALUES'].includes(p.alta))));
  if (comparado) return `No hay ninguna columna \`${corto}\`. Si es un texto, va entre comillas simples: \`'${corto}'\`.`;
  return `No hay ninguna columna \`${nombre}\`.${suyas.length ? ` Las que hay son ${citar(suyas)}.` : ' ¿Falta decir de qué tabla, con `FROM`?'}`;
}

const FUNCIONES = ['ABS', 'AVG', 'COALESCE', 'COUNT', 'DATE', 'GROUP_CONCAT', 'IFNULL', 'INSTR', 'JULIANDAY', 'LENGTH', 'LOWER', 'MAX', 'MIN', 'NULLIF', 'RANK', 'REPLACE', 'ROUND', 'ROW_NUMBER', 'STRFTIME', 'SUBSTR', 'SUM', 'TRIM', 'UPPER'];

// Lo que se llama distinto en otras bases de datos o en otros programas.
const DE_OTROS = {
  LEN: 'En SQLite, el largo de un texto se mide con `LENGTH`.',
  YEAR: 'En SQLite, el año de una fecha se saca con `strftime(\'%Y\', fecha)`.',
  MONTH: 'En SQLite, el mes de una fecha se saca con `strftime(\'%m\', fecha)`.',
  DAY: 'En SQLite, el día de una fecha se saca con `strftime(\'%d\', fecha)`.',
  NOW: 'En SQLite, la fecha de hoy es `date(\'now\')`.',
  GETDATE: 'En SQLite, la fecha de hoy es `date(\'now\')`.',
  DATEDIFF: 'En SQLite, los días entre dos fechas salen de restar `julianday(una) - julianday(otra)`.',
  ISNULL: 'Para poner otro valor en lugar de `NULL` se usa `COALESCE(dato, valor)`.',
  NVL: 'Para poner otro valor en lugar de `NULL` se usa `COALESCE(dato, valor)`.',
  AVERAGE: 'El promedio se calcula con `AVG`.',
  PROMEDIO: 'El promedio se calcula con `AVG`.',
  SUMA: 'La suma se calcula con `SUM`.',
  LEFT: 'Para tomar el comienzo de un texto se usa `SUBSTR(texto, 1, cuantas)`.',
};

// ----------------------------------------------------------------- descuidos

const RESUMENES = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'TOTAL', 'GROUP_CONCAT'];

/**
 * Lo que SQLite acepta pero casi nunca es lo que se quería. `hecho` es lo que
 * pasó al ejecutar la instrucción; `antes`, lo que había en las tablas.
 */
export function descuido({ piezas }, hecho, antes) {
  const primera = piezas[0].alta;
  for (const [i, p] of piezas.entries()) {
    const sigue = piezas[i + 1];
    if (['=', '==', '<>', '!='].includes(p.texto) && sigue?.alta === 'NULL' && !(primera === 'UPDATE' && !piezas.slice(0, i).some((x) => x.alta === 'WHERE'))) {
      return `Nada es igual a \`NULL\`, ni siquiera otro \`NULL\`. Se pregunta con \`${['=', '=='].includes(p.texto) ? 'IS NULL' : 'IS NOT NULL'}\`.`;
    }
    if (['OR', 'AND'].includes(p.alta) && ['texto', 'numero'].includes(sigue?.tipo) && !piezas.slice(0, i).some((x) => x.alta === 'BETWEEN')
      && [undefined, 'AND', 'OR', ')', ';', 'ORDER', 'GROUP', 'LIMIT'].includes(piezas[i + 2]?.alta)) {
      return `A cada lado de \`${p.alta}\` va una condición completa. \`${sigue.texto}\` está solo: falta decir con qué columna se compara.`;
    }
    if (p.tipo === 'numero' && /^\d{1,3}\.\d\d0$/.test(p.texto)) return `En SQL el punto separa los decimales: \`${p.texto}\` es ${Number(p.texto)}. Los miles se escriben sin punto.`;
    if (p.alta === 'LIKE' && sigue?.tipo === 'texto' && !/[%_]/.test(sigue.texto)) return `Sin \`%\` ni \`_\`, \`LIKE ${sigue.texto}\` solo encuentra el texto completo.`;
  }
  const columnas = Object.values(antes).flatMap((t) => t.columnas);
  if (primera === 'UPDATE') {
    const nivel = niveles(piezas);
    const afuera = piezas.filter((_, i) => nivel[i] === 0).map((p) => p.alta);
    const cambios = afuera.slice(0, afuera.includes('WHERE') ? afuera.indexOf('WHERE') : undefined);
    if (cambios.includes('AND') && !cambios.includes('CASE')) return 'Los cambios de `SET` se separan con comas. Con `AND`, SQLite los toma como una sola condición y guarda 1 o 0.';
  }
  if (['UPDATE', 'DELETE'].includes(primera) && !piezas.some((p) => p.alta === 'WHERE') && hecho.cambios > 1) {
    return `Sin \`WHERE\`, esta instrucción ${primera === 'UPDATE' ? 'cambia' : 'borra'} todas las filas: fueron ${hecho.cambios}.`;
  }
  if (primera === 'CREATE') return comaEntreColumnas(piezas);
  if (primera !== 'SELECT') return null;
  const partes = leerClausulas(piezas);
  return comaQueFalta(partes, columnas) ?? sinUnir(partes, antes) ?? sueltas(partes, columnas) ?? otraEscritura(piezas, hecho, antes);
}

/** SELECT nombre altura: la segunda columna se toma como otro nombre de la primera. */
function comaQueFalta({ SELECT }, columnas) {
  for (const grupo of porComas(SELECT)) {
    const [una, otra] = grupo.filter((p) => p.alta !== 'DISTINCT');
    if (grupo.length === 2 && columnas.includes(una.texto) && columnas.includes(otra?.texto)) return `¿Falta una coma entre \`${una.texto}\` y \`${otra.texto}\`? Sin ella, \`${otra.texto}\` es solo otro nombre para \`${una.texto}\`.`;
  }
  return null;
}

/** (id INTEGER nombre TEXT): SQLite lo toma como una sola columna con un tipo muy largo. */
function comaEntreColumnas(piezas) {
  const TIPOS = ['INTEGER', 'TEXT', 'REAL'];
  const i = piezas.findIndex((p, k) => TIPOS.includes(p.alta) && piezas[k + 1]?.tipo === 'palabra' && !RESERVADAS.has(piezas[k + 1].alta) && TIPOS.includes(piezas[k + 2]?.alta));
  return i < 0 ? null : `¿Falta una coma antes de \`${piezas[i + 1].texto}\`? Sin ella, SQLite cree que es parte de la columna anterior.`;
}

/** Dos tablas sin una condición que las una: cada fila de una con todas las de la otra. */
function sinUnir({ FROM = [], WHERE = [] }, antes) {
  const nivel = niveles(FROM);
  const fuera = FROM.filter((_, i) => nivel[i] === 0);
  if (fuera.some((p) => ['CROSS', 'NATURAL'].includes(p.alta))) return null;
  const uniones = fuera.filter((p) => p.alta === 'JOIN').length;
  const condiciones = fuera.filter((p) => ['ON', 'USING'].includes(p.alta)).length;
  if (uniones > condiciones) return 'Hay un `JOIN` sin `ON`. Así cada fila de una tabla se junta con todas las de la otra.';
  const tablas = porComas(FROM).filter(([p]) => p.texto in antes);
  if (tablas.length > 1 && !WHERE.some((p) => p.texto === '=')) return 'Pusiste dos tablas en `FROM` sin decir cómo se unen. Así cada fila de una se junta con todas las de la otra.';
  return null;
}

/** Las piezas sin las consultas de adentro, que tienen sus propias reglas. */
function sinConsultasDentro(piezas) {
  const nivel = niveles(piezas);
  let hasta = null; // el nivel donde se cierra la que se está saltando
  return piezas.filter((p, i) => {
    if (hasta === null && p.texto === '(' && piezas[i + 1]?.alta === 'SELECT') hasta = nivel[i];
    else if (hasta !== null && p.texto === ')' && nivel[i] === hasta) hasta = null;
    else return hasta === null;
    return false;
  });
}

/** Una columna que no está en GROUP BY al lado de un cálculo que resume. */
function sueltas({ SELECT, GROUP }, columnas) {
  const items = porComas(sinConsultasDentro(SELECT)).filter((item) => item.length);
  const resume = (item) => item.some((p, i) => RESUMENES.includes(p.alta) && item[i + 1]?.texto === '(') && !item.some((p) => p.alta === 'OVER');
  if (!items.some(resume) || items.some((item) => item.some((p) => ['MIN', 'MAX', 'OVER'].includes(p.alta)))) return null;
  const ultima = (item) => (item[1]?.texto === '.' ? item[2] : item[0])?.texto;
  const grupos = (GROUP ? porComas(GROUP.slice(1)) : []).map(ultima);
  if (grupos.some((g) => /(^|_)id$|^\d+$/i.test(g ?? ''))) return null; // con el id, lo demás ya está decidido
  const suelta = items.find((item) => !resume(item) && columnas.includes(ultima(item)) && item.every((p) => p.alta !== '(') && !grupos.includes(ultima(item)));
  if (!suelta) return null;
  const cual = ultima(suelta);
  return GROUP
    ? `\`${cual}\` no está en \`GROUP BY\`. Cada grupo tiene varios valores, y SQLite muestra uno cualquiera.`
    : `El cálculo resume todas las filas en una, y \`${cual}\` muestra el valor de una cualquiera. Para un resultado por cada \`${cual}\`, agrega \`GROUP BY ${cual}\`.`;
}

const sinAcentos = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Sin resultados porque un texto se escribió con otras mayúsculas o tildes. */
function otraEscritura(piezas, { tabla }, antes) {
  if (tabla?.filas.length !== 0) return null;
  const guardados = Object.values(antes).flatMap((t) => t.filas.flat()).filter((c) => typeof c === 'string');
  for (const [i, p] of piezas.entries()) {
    if (p.tipo !== 'texto' || !['=', '==', '(', ','].includes(piezas[i - 1]?.texto)) continue;
    const buscado = p.texto.slice(1, -1).replace(/''/g, "'");
    if (guardados.includes(buscado)) continue;
    const real = guardados.find((g) => sinAcentos(g.trim()) === sinAcentos(buscado.trim()));
    if (real) return `No hay ningún \`${p.texto}\`, pero sí \`'${real}'\`. Los textos se comparan letra por letra.`;
  }
  return null;
}
