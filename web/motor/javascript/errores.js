// Explica en español los errores de JavaScript. Reconoce los mensajes de
// Chrome y Edge, y los más comunes de Firefox y Safari.
import { tokenizer } from 'https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.mjs';

// Los que detienen un programa. No son errores de JavaScript, sino de esta plataforma.
export class SalidaExcesiva extends Error {}
export class SinDatos extends Error {}
export class BucleSinFin extends Error {
  constructor(linea = null) { super(); this.linea = linea; }
}

// ------------------------------------------------------- mientras se ejecuta

/** En las páginas, `mirar` explica lo suyo y `conocidos` agrega nombres como document. */
export function describirError(e, { nodos, archivo, conocidos = [], mirar = () => null }) {
  const lanzados = nodos.filter((n) => n.type === 'ThrowStatement').map((n) => n.loc);
  // throw "texto" no guarda dónde pasó; si hay un solo throw, fue ese.
  const linea = lineaDe(e, archivo) ?? (lanzados.length === 1 ? lanzados[0].start.line : null);
  if (e instanceof SalidaExcesiva) return { tipo: 'SalidaExcesiva', linea, detalle: '', explicacion: 'Tu programa mostró muchísimo texto y lo detuve. ¿Hay un bucle que no termina?' };
  if (e instanceof SinDatos) return { tipo: 'Faltan datos', linea, detalle: '', explicacion: 'Tu programa pidió con `prompt` más datos de los que hay. Revisa cuántas veces lo llamas.' };
  if (e instanceof BucleSinFin) {
    return {
      tipo: 'Bucle sin fin', linea: e.linea, detalle: '',
      explicacion: e.linea
        ? 'Este bucle no termina, así que lo detuve. Revisa que su condición deje de cumplirse en algún momento.'
        : 'Un `setInterval` se repite sin parar. Detenlo con `clearInterval`.',
    };
  }
  const esError = e instanceof Error;
  const detalle = esError ? e.message : String(e);
  const propio = !esError || lanzados.some((l) => l.start.line <= linea && linea <= l.end.line);
  return {
    tipo: esError ? e.name : 'Error',
    linea,
    detalle,
    explicacion: propio
      ? 'Tu código lanzó este error con `throw` y ningún `catch` lo atrapó.'
      : mirar(detalle, linea) ?? explicar(e, detalle, nodos, linea, conocidos),
  };
}

/** La línea del programa donde pasó: el primer lugar de la pila que sea suyo. */
function lineaDe(e, archivo) {
  const [, linea] = String(e?.stack ?? '').match(new RegExp(`${archivo.replace('.', '\\.')}:(\\d+)`)) ?? [];
  return linea ? Number(linea) : null;
}

function explicar(e, detalle, nodos, linea, conocidos) {
  if (e instanceof RangeError) return deRango(detalle);
  if (e instanceof ReferenceError) return deNombre(detalle, nodos, linea, conocidos);
  for (const [patron, texto] of DE_TIPO) {
    const m = detalle.match(patron);
    if (m) return typeof texto === 'function' ? texto(...m.slice(1)) : texto;
  }
  return 'Algo salió mal en esta línea. Lee el mensaje de JavaScript: suele decir qué dato causó el problema.';
}

function deRango(detalle) {
  if (/call stack|too much recursion/i.test(detalle)) return 'Una función se llama a sí misma sin parar. Revisa cuándo debe detenerse.';
  if (/count/.test(detalle)) return '`repeat` necesita un número de veces que no sea negativo.';
  if (/digits|precision/.test(detalle)) return '`toFixed` acepta entre 0 y 100 decimales.';
  if (/array length/i.test(detalle)) return 'El tamaño de una lista no puede ser negativo ni tener decimales.';
  return 'Un número está fuera de lo que esta función acepta.';
}

// Lo que se escribe distinto en Python.
const DE_PYTHON = {
  print: 'Para mostrar algo se usa `console.log(...)`.',
  input: 'Para pedir un dato se usa `prompt(...)`.',
  len: 'El tamaño se lee con `.length`, sin paréntesis: `lista.length`.',
  int: 'Para convertir un texto en número se usa `Number(...)`.',
  float: 'Para convertir un texto en número se usa `Number(...)`.',
  str: 'Para convertir un dato en texto se usa `String(...)`.',
  range: 'JavaScript no tiene `range`. Usa `for (let i = 0; i < n; i++)`.',
  round: 'Para redondear se usa `Math.round(...)`.',
  True: 'Se escribe `true`, todo en minúsculas.',
  False: 'Se escribe `false`, todo en minúsculas.',
  None: 'Lo más parecido en JavaScript es `null`.',
};

const CONOCIDOS = ['console', 'prompt', 'alert', 'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'JSON', 'Date', 'Map', 'Set',
  'Error', 'Promise', 'parseInt', 'parseFloat', 'isNaN', 'true', 'false', 'null', 'undefined', 'NaN', 'Infinity', 'setTimeout', 'setInterval'];

function deNombre(detalle, nodos, linea, conocidos) {
  const antes = detalle.match(/Cannot access '(.+?)' before|can't access lexical declaration '(.+?)'|Cannot access (uninitialized) variable/);
  if (antes) {
    const cual = antes[1] ?? antes[2];
    // let total = total + 1: casi siempre se quería cambiar la variable de afuera.
    const creadas = nodos.filter((n) => n.type === 'VariableDeclarator' && n.id.name === cual);
    if (creadas.length > 1 && creadas.some((n) => n.loc.start.line === linea)) return `Aquí, \`let\` crea otra variable \`${cual}\`, que todavía no tiene dato. Para cambiar la de afuera, quita el \`let\`.`;
    return `Usas ${cual ? `\`${cual}\`` : 'una variable'} antes de la línea que la crea. Mueve esa línea más arriba.`;
  }

  const nombre = detalle.match(/^(\S+) is not defined|Can't find variable: (\S+)/)?.slice(1).find(Boolean);
  if (!nombre) return 'Usas un nombre que JavaScript no conoce.';
  const asigna = nodos.some((n) => n.type === 'AssignmentExpression' && n.left.name === nombre);
  const suyos = nombresCreados(nodos);
  const similar = parecido(nombre, [...suyos, ...CONOCIDOS, ...conocidos]);
  if (Object.hasOwn(DE_PYTHON, nombre)) return DE_PYTHON[nombre];
  if (similar) return `JavaScript no conoce el nombre \`${nombre}\`. ¿Querías escribir \`${similar}\`?`;
  if (asigna) return `La variable \`${nombre}\` no existe todavía. Créala con \`let ${nombre} = ...\`.`;
  if (suyos.includes(nombre)) return `\`${nombre}\` existe, pero no aquí: lo creaste entre otras llaves, y fuera de ellas no se ve.`;
  if (nodos.some((n) => n.type === 'CallExpression' && n.callee.name === nombre)) return `Llamas a la función \`${nombre}\`, pero todavía no la has creado.`;
  return `JavaScript no conoce el nombre \`${nombre}\`. Si es un texto, le faltan las comillas. Si es una variable, créala antes.`;
}

function nombresCreados(nodos) {
  const nombres = new Set();
  const anotar = (p) => {
    if (!p) return;
    if (p.type === 'Identifier') nombres.add(p.name);
    if (p.type === 'ObjectPattern') p.properties.forEach((x) => anotar(x.value ?? x.argument));
    if (p.type === 'ArrayPattern') p.elements.forEach(anotar);
    if (p.type === 'AssignmentPattern') anotar(p.left);
    if (p.type === 'RestElement') anotar(p.argument);
  };
  for (const n of nodos) {
    if (n.type === 'VariableDeclarator' || n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') anotar(n.id);
    if (/Function/.test(n.type)) n.params.forEach(anotar);
  }
  return [...nombres];
}

const metodosDe = (o) => Object.getOwnPropertyNames(o).filter((n) => /^[a-z]/.test(n) && n !== 'constructor');
const DE_LISTAS = metodosDe(Array.prototype);
const DE_TEXTOS = metodosDe(String.prototype);
const DE_NUMEROS = metodosDe(Number.prototype);
const GRUPOS = { console: metodosDe(console), Math: metodosDe(Math), Number: metodosDe(Number), Object: metodosDe(Object), JSON: metodosDe(JSON), Array: metodosDe(Array), String: metodosDe(String) };

function noEsFuncion(expresion) {
  const nombre = expresion.match(/([\w$\u00C0-\uFFFF]+)$/u)?.[1];
  const grupo = expresion.match(/^(\w+)\.\w+$/)?.[1];
  if (!nombre || !expresion.includes('.')) {
    return nombre && !/\)$/.test(expresion)
      ? `Hay paréntesis después de \`${nombre}\`, que no es una función. ¿Sobran, o usaste ese nombre para otra cosa?`
      : 'Hay paréntesis después de algo que no es una función. ¿Falta un `;` o un operador antes de ellos?';
  }
  if (nombre === 'length') return '`length` se escribe sin paréntesis.';
  if (Object.hasOwn(GRUPOS, grupo)) {
    const similar = parecido(nombre, GRUPOS[grupo]);
    return `\`${grupo}\` no tiene ninguna función llamada \`${nombre}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`;
  }
  if (nombre === 'append') return 'En JavaScript, para agregar un dato al final de una lista se usa `push`.';
  if (DE_NUMEROS.includes(nombre) && nombre !== 'toString') return `Solo los números tienen \`${nombre}\`. ¿Falta convertir el dato con \`Number(...)\`?`;
  const lista = DE_LISTAS.includes(nombre);
  const texto = DE_TEXTOS.includes(nombre);
  if (lista && texto) return `Solo los textos y las listas tienen \`${nombre}\`, y este dato no es nada de eso.`;
  if (lista) return `Solo las listas tienen \`${nombre}\`, y este dato no es una lista.`;
  if (texto) return `Solo los textos tienen \`${nombre}\`. ¿El dato es un número o una lista?`;
  const similar = parecido(nombre, [...DE_LISTAS, ...DE_TEXTOS, ...DE_NUMEROS]);
  return `Este dato no tiene ninguna función llamada \`${nombre}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ''}`;
}

const sinNada = (que) => `Lo que está antes de ${que} vale \`undefined\` o \`null\`: no hay ningún dato ahí. Revisa la posición, el nombre o si a una función le falta el \`return\`.`;

// Partes del mensaje de un TypeError y lo que significan.
const DE_TIPO = [
  [/Assignment to constant variable|invalid assignment to const|readonly property/, 'Esa variable se creó con `const`, así que no puede cambiar. Si debe cambiar, créala con `let`.'],
  [/^Cannot (?:read|set) properties of (?:undefined|null) \((?:reading|setting) '(.+?)'\)/, (p) => sinNada(/^\d+$/.test(p) ? `\`[${p}]\`` : `\`.${p}\``)],
  [/can't access property "(.+?)"|undefined is not an object/, (p) => sinNada(p ? `\`.${p}\`` : 'el punto')],
  [/^Cannot destructure/, 'Intentas sacar datos de algo que vale `undefined` o `null`.'],
  [/^Class constructor (\S+) cannot be invoked without 'new'/, (c) => `Los objetos se crean con \`new\`: \`new ${c}(...)\`.`],
  [/^(.+?) is not a constructor/, (c) => `Después de \`new\` va una clase, y \`${c}\` no lo es.`],
  [/^(.+?) is not iterable|not a function or its return value is not iterable/, (que) => `${que && !/\s/.test(que) ? `\`${que}\`` : 'Ese dato'} no se puede recorrer con \`for...of\` ni abrir con \`...\`. Solo las listas y los textos. Para un objeto, usa \`Object.entries(...)\`.`],
  [/^(.+?) is not a function/, noEsFuncion],
  [/convert undefined or null to object/, 'Le pasaste `undefined` o `null` a una función que esperaba un objeto.'],
  [/Reduce of empty array/, '`reduce` no sabe por dónde empezar con una lista vacía. Dale un valor inicial, como `0`, después de la función.'],
  [/read only property '(\d+)' of string|create property '.*' on string/, 'Un texto no se puede cambiar por partes. Crea uno nuevo.'],
  [/create property '(.+?)' on (\w+)/, (p) => `Solo los objetos pueden guardar datos como \`${p}\`, y este dato no es un objeto.`],
  [/read only|not extensible/, 'Este dato no se puede cambiar.'],
  [/Cannot use 'in' operator/, '`in` busca una clave dentro de un objeto, y lo que está a la derecha no lo es.'],
  [/circular structure/, 'Ese objeto se contiene a sí mismo, así que no se puede convertir en texto.'],
];

// ------------------------------------------------------ antes de ejecutarse

export function describirSintaxis(e, codigo) {
  const linea = e.loc?.line ?? null;
  // Se muestra el mensaje del propio navegador, que es el que verá en otras páginas.
  let detalle = String(e.message).replace(/ \(\d+:\d+\)$/, '');
  try { (0, eval)(`'use strict';throw null;${codigo}`); } catch (propio) { if (propio instanceof SyntaxError) detalle = propio.message; }
  return { tipo: 'SyntaxError', linea: Math.min(linea ?? 1, codigo.trimEnd().split('\n').length), detalle, explicacion: explicarSintaxis(e, codigo) };
}

function explicarSintaxis(e, codigo) {
  const mensaje = String(e.message);
  const donde = e.pos ?? codigo.length;
  const renglon = codigo.split('\n')[(e.loc?.line ?? 1) - 1] ?? '';
  const repetido = mensaje.match(/Identifier '(.+?)' has already been declared/)?.[1];
  const raro = mensaje.match(/Unexpected character '(.+?)'/)?.[1];

  if (repetido && !/^\s*for\b/.test(renglon)) return `Ya hay algo llamado \`${repetido}\`. Para cambiar una variable no repitas \`let\`: escribe \`${repetido} = ...\`.`;
  if (/Unterminated string/.test(mensaje)) return 'Falta cerrar las comillas de este texto.';
  if (/Unterminated template/.test(mensaje)) return 'Falta cerrar la comilla invertida de este texto.';
  if (/Unterminated comment/.test(mensaje)) return 'Este comentario empieza con `/*` y nunca se cierra con `*/`.';
  if (/^\s*#/.test(renglon)) return 'Los comentarios de JavaScript empiezan con `//`, no con `#`.';
  if (raro && /[“”‘’«»]/.test(raro)) return 'Esas comillas no sirven en el código. Usa las rectas: `"` o `\'`.';
  if (raro) return `JavaScript no entiende el signo \`${raro}\` en este lugar.`;
  if (/\.style\.[a-z]+-[a-z]/.test(renglon)) return 'En JavaScript, los estilos con guion se escriben juntos y con mayúscula: `backgroundColor`.';
  if (/directly after number/.test(mensaje)) return 'Un nombre no puede empezar con un número.';
  if (/keyword '(.+?)' is reserved/.test(mensaje)) return `\`${mensaje.match(/keyword '(.+?)'/)[1]}\` es una palabra de JavaScript, así que no sirve como nombre.`;
  if (/Assigning to rvalue/.test(mensaje)) return 'A la izquierda del `=` va el nombre de una variable. Para comparar se usa `===`.';
  if (/'return' outside/.test(mensaje)) return '`return` solo sirve dentro de una función.';
  if (/Unsyntactic (break|continue)/.test(mensaje)) return `\`${mensaje.match(/Unsyntactic (\w+)/)[1]}\` solo sirve dentro de un bucle.`;

  if (/\bawait\b/.test(renglon)) return '`await` solo sirve dentro de una función creada con `async`.';

  // Lo que se escribe distinto en Python o se olvida seguido.
  const reservada = renglon.match(/\b(?:let|const|function)\s+(class|new|return|if|else|for|while|function|const|switch|case|default|this|true|false|null|typeof|delete|in|do|try|catch|throw|import|export|var|with|enum|super|void)\b/)?.[1];
  if (reservada) return `\`${reservada}\` es una palabra de JavaScript, así que no sirve como nombre.`;
  if (/=\s+>/.test(renglon)) return 'La flecha se escribe junta: `=>`.';
  if (/^\s*function\s*\(/.test(renglon)) return 'A esta función le falta el nombre, antes de los paréntesis.';
  if (/^\s*for\s*\((let|const)[^;)]*,[^;)]*,[^;)]*\)/.test(renglon)) return 'Las tres partes del `for` se separan con `;`, no con comas.';
  if (/\belif\b/.test(renglon)) return 'En JavaScript se escribe `else if`, con dos palabras.';
  if (/^\s*def\s/.test(renglon)) return 'Las funciones se crean con `function`.';
  if (/^\s*const\s+[\w$\u00C0-\uFFFF]+\s*;?\s*$/u.test(renglon)) return 'Una variable creada con `const` necesita su valor desde el principio: `const nombre = ...`.';
  if (/^\s*(\}\s*)?(else\s+)?(if|while)\s+[^(\s]/.test(renglon)) return 'La condición va entre paréntesis: `if (edad > 17) {`.';
  if (/^\s*for\s+[^(\s]/.test(renglon)) return 'Lo que va después de `for` se escribe entre paréntesis.';
  if (/^\s*\}?\s*else\s*\(/.test(renglon)) return '`else` no lleva condición. Si necesitas otra, escribe `else if (...)`.';
  const palabra = renglon.match(/[\w)\]"'`]\s+(and|or|not)\s/)?.[1] ?? renglon.match(/\(\s*(not)\s/)?.[1];
  if (palabra) return `En vez de \`${palabra}\`, JavaScript usa \`${{ and: '&&', or: '||', not: '!' }[palabra]}\`.`;

  const abiertos = sinCerrar(codigo, donde);
  const resto = codigo.slice(donde);
  if (!resto.trim() && abiertos.length) {
    const { signo, linea } = abiertos.at(-1);
    return `Falta cerrar ${NOMBRES[signo]} \`${signo}\` de la línea ${linea}.`;
  }
  const cierre = resto.match(/^[)\]}]/)?.[0];
  if (cierre) {
    const abierto = abiertos.at(-1);
    if (!abierto) return `Sobra ${NOMBRES[cierre]} \`${cierre}\`: no hay nada abierto que cerrar.`;
    if (PAREJAS[abierto.signo] !== cierre) return `Antes de \`${cierre}\` falta cerrar ${NOMBRES[abierto.signo]} \`${abierto.signo}\` de la línea ${abierto.linea}.`;
    return `Falta algo antes de \`${cierre}\`. Revisa si la expresión quedó a medias.`;
  }
  const abierto = abiertos.at(-1);
  if (/^[;{]/.test(resto) && abierto && abierto.signo !== '{') return `Falta cerrar ${NOMBRES[abierto.signo]} \`${abierto.signo}\` de la línea ${abierto.linea}.`;
  if (abierto && abierto.signo !== '{' && /^["'`\w$]/.test(resto)) return 'Entre dos datos falta algo: una coma, un `+` o cerrar un paréntesis.';
  if (/^;/.test(resto)) return 'Falta algo antes de `;`. Revisa si la cuenta o la expresión quedó a medias.';
  if (/^:/.test(resto)) return 'Los dos puntos no van aquí. En JavaScript, un bloque se abre con `{` y se cierra con `}`.';
  const sorpresa = resto.match(/^[\p{L}\p{N}_$]+|^["']/u)?.[0];
  if (sorpresa) return `JavaScript no esperaba \`${sorpresa}\` aquí. Suele faltar algo justo antes: una coma, un signo o cerrar un paréntesis.`;
  return 'JavaScript no entiende cómo está escrita esta línea. Revisa comillas, paréntesis, llaves y comas.';
}

const PAREJAS = { '(': ')', '[': ']', '{': '}', '${': '}' };
const NOMBRES = { '(': 'el paréntesis', '[': 'el corchete', '{': 'la llave', '${': 'la llave', ')': 'un paréntesis', ']': 'un corchete', '}': 'una llave' };

/** Paréntesis, corchetes y llaves que siguen abiertos al llegar a una posición. */
function sinCerrar(codigo, hasta) {
  const pila = [];
  try {
    for (const t of tokenizer(codigo, { ecmaVersion: 'latest', locations: true })) {
      if (t.start >= hasta) break;
      const signo = t.type.label;
      if (Object.hasOwn(PAREJAS, signo)) pila.push({ signo, linea: t.loc.start.line });
      else if (PAREJAS[pila.at(-1)?.signo] === signo) pila.pop();
    }
  } catch { /* lo que falta por leer tampoco se entiende */ }
  return pila;
}

// ------------------------------------------------- descuidos que no dan error

const ESPERAN_RESPUESTA = new Set(['map', 'filter', 'find', 'findIndex', 'some', 'every', 'reduce', 'sort', 'toSorted']);

/** JavaScript no avisa de estos descuidos: el programa sigue y el resultado sale mal. */
export function descuido({ nodos }) {
  const creados = nodos.filter((n) => n.type === 'FunctionDeclaration').map((n) => n.id.name);
  const sueltas = new Set(nodos.filter((n) => n.type === 'ExpressionStatement').map((n) => n.expression));
  const noEntrega = (f) => f?.body?.type === 'BlockStatement'
    && !nodos.some((n) => (n.type === 'ReturnStatement' && n.argument || n.type === 'ThrowStatement') && n.start >= f.start && n.end <= f.end);
  const funcion = (nombre) => nodos.find((n) => n.type === 'FunctionDeclaration' && n.id.name === nombre)
    ?? nodos.find((n) => n.type === 'VariableDeclarator' && n.id.name === nombre)?.init;
  for (const n of nodos) {
    const en = `En la línea ${n.loc.start.line}`;
    if (n.type === 'CallExpression') {
      const accion = n.callee.property?.name;
      const [primero] = n.arguments;
      if (ESPERAN_RESPUESTA.has(accion) && !sueltas.has(n) && /^(Arrow)?Function/.test(primero?.type) && noEntrega(primero)) return `${en}, la función que recibe \`${accion}\` no entrega nada. Entre llaves necesita un \`return\`; sin ellas, no.`;
      if (['setTimeout', 'setInterval'].includes(n.callee.name) && primero?.type === 'CallExpression' && noEntrega(funcion(primero.callee.name))) return `${en}, \`${primero.callee.name}\` se llama de una vez y no después. Pasa la función: ${primero.arguments.length ? `\`() => ${primero.callee.name}(...)\`` : `\`${primero.callee.name}\`, sin paréntesis`}.`;
    }
    if (['ForStatement', 'ForOfStatement', 'WhileStatement'].includes(n.type) && n.body.type === 'EmptyStatement') return `${en} sobra el \`;\` después de los paréntesis: por él, el bucle no repite nada.`;
    if (n.type === 'IfStatement' && n.consequent.type === 'EmptyStatement') return `${en} sobra el \`;\` después del \`if\`: por él, la condición no decide nada.`;
    if (['IfStatement', 'WhileStatement'].includes(n.type) && n.test.type === 'AssignmentExpression' && n.test.operator === '=') return `${en} hay un solo \`=\`, que guarda un valor. Para comparar se usa \`===\`.`;
    if (n.type === 'MemberExpression' && !n.computed && n.property.name !== 'length' && parecido(n.property.name, ['length'])) return `${en} dice \`${n.property.name}\`. ¿Querías escribir \`length\`?`;
    if (n.type === 'Literal' && typeof n.value === 'string' && n.value.includes('${')) return `${en} hay un \`\${}\` entre comillas normales. Solo funciona entre comillas invertidas.`;
    if (n.type === 'ExpressionStatement') {
      const x = n.expression;
      if (x.type === 'BinaryExpression' && ['==', '==='].includes(x.operator)) return `${en}, \`${x.operator}\` compara, pero no guarda nada. Para cambiar la variable se usa un solo \`=\`.`;
      if (x.type === 'Identifier' && creados.includes(x.name)) return `${en}, a \`${x.name}\` le faltan los paréntesis: sin ellos la función no se ejecuta.`;
    }
  }
  return null;
}

// -------------------------------------------------------------- parecidos

/** El nombre conocido más cercano, o null si ninguno se parece. */
export function parecido(nombre, conocidos) {
  const igual = conocidos.find((c) => c !== nombre && c.toLowerCase() === nombre.toLowerCase());
  if (igual) return igual;
  const maximo = nombre.length < 4 ? 1 : 2;
  let mejor = null;
  let menor = maximo + 1;
  for (const c of conocidos) {
    if (c === nombre || c.length < 3 || Math.abs(c.length - nombre.length) > maximo) continue;
    const d = distancia(nombre, c);
    if (d < menor) { mejor = c; menor = d; }
  }
  return mejor;
}

/** Cuántas letras hay que cambiar, poner, quitar o intercambiar para ir de una palabra a otra. */
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
