// Explica en español lo que encuentra TypeScript antes de ejecutar. Cada
// problema tiene un número, y de él depende la explicación.
import { parecido } from '../comun.js';
import { DE_PYTHON, explicarSintaxis } from '../javascript/errores.js';
import { ts } from './compilador.js';

/**
 * Los problemas de `revisar`, explicados. Un descuido suele causar varios: trae
 * uno por línea y, si el programa está mal escrito, solo el primero.
 */
export function describirProblemas({ problemas, archivo, tipos }) {
  const vistas = new Set();
  const todos = problemas.map((p) => describir(p, archivo, tipos)).filter(({ linea }) => !vistas.has(linea) && vistas.add(linea));
  if (todos[0]?.tipo === MAL_ESCRITO) return todos.slice(0, 1);
  // Si falta crear algo, de lo que salga de ahí no se sabe nada: eso no es otro error.
  const falta = todos.find(({ codigo }) => ['TS2304', 'TS2552'].includes(codigo));
  return todos.filter(({ codigo, linea }) => !(falta && linea > falta.linea && codigo === 'TS18046'));
}

const MAL_ESCRITO = 'Error de escritura';

function describir(p, archivo, tipos) {
  const cadena = mensajes(p.messageText);
  const nodo = nodoEn(archivo, p.start, p.length ?? 0);
  // Un paréntesis que falta al final se señala en la última línea que tiene algo.
  const ultima = archivo.getLineAndCharacterOfPosition(archivo.text.trimEnd().length).line + 1;
  const linea = Math.min(archivo.getLineAndCharacterOfPosition(p.start).line + 1, ultima);
  const escritura = p.code < 2000 || (p.code >= 17000 && p.code < 17010) || p.code === 17019;
  const datos = { p, cadena, nodo, archivo, tipos, linea, renglon: archivo.text.split('\n')[linea - 1] ?? '' };
  return {
    tipo: escritura ? MAL_ESCRITO : 'Error de tipos',
    linea,
    detalle: cadena[0],
    codigo: `TS${p.code}`,
    explicacion: explicar(p.code, datos, escritura),
    desde: p.start,
    hasta: p.start + (p.length ?? 0),
  };
}

function explicar(codigo, datos, escritura) {
  const [mensaje] = datos.cadena;
  // Los nombres y los tipos vienen entre comillas simples.
  const partes = [...mensaje.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  const suya = POR_NUMERO.get(codigo)?.(partes, datos);
  if (suya) return suya;
  if (escritura) return deEscritura(datos);
  return 'TypeScript encontró algo que no encaja en esta línea. Lee su mensaje: suele decir qué tipo esperaba y cuál encontró.';
}

/** Un mensaje puede traer otros adentro, cada vez más precisos: del primero al último. */
function mensajes(texto) {
  const cadena = [];
  // Si una función se puede usar de varias formas, la última suele ser la más completa.
  for (let m = texto; m; m = m.code === 2769 ? m.next?.at(-1) : m.next?.[0]) {
    cadena.push(typeof m === 'string' ? m : m.messageText);
    if (typeof m === 'string') break;
  }
  return cadena;
}

/** La pieza más pequeña del programa que ocupa ese lugar. */
function nodoEn(archivo, desde, largo) {
  let mejor = archivo;
  const mirar = (n) => {
    if (n.getStart(archivo) > desde || n.end < desde + largo) return;
    mejor = n;
    ts.forEachChild(n, mirar);
  };
  ts.forEachChild(archivo, mirar);
  return mejor;
}

/** Sube por el programa hasta encontrar una pieza de cierta clase. */
const arriba = (nodo, es) => { for (let n = nodo; n; n = n.parent) if (es(n)) return n; return null; };

// ------------------------------------------------------ nombres de los tipos

const SIMPLES = { string: ['un texto', 'textos'], number: ['un número', 'números'], boolean: ['verdadero o falso', 'valores verdadero o falso'], bigint: ['un entero gigante', 'enteros gigantes'] };

const deCodigo = (texto) => `\`${texto}\``;

/** Un tipo como se dice al hablar, con su nombre en TypeScript: «un texto (`string`)». */
function nombrar(tipo) {
  if (Object.hasOwn(SIMPLES, tipo)) return `${SIMPLES[tipo][0]} (${deCodigo(tipo)})`;
  const deLista = tipo.match(/^(\w+)\[\]$/)?.[1];
  if (Object.hasOwn(SIMPLES, deLista ?? '')) return `una lista de ${SIMPLES[deLista][1]} (${deCodigo(tipo)})`;
  if (/^"[^"]*"$/.test(tipo)) return `el texto ${deCodigo(tipo)}`;
  if (/^-?[\d.]+$/.test(tipo)) return `el número ${deCodigo(tipo)}`;
  if (/^\{.*\}$/.test(tipo)) return `un objeto ${deCodigo(tipo)}`;
  if (/^\(.*\) => /.test(tipo)) return `una función ${deCodigo(tipo)}`;
  return deCodigo(tipo);
}

/** Las partes de una unión, sin partir las que están dentro de otro tipo. */
function partir(tipo) {
  const partes = [''];
  let dentro = 0;
  for (const [i, letra] of [...tipo].entries()) {
    if ('([{<'.includes(letra)) dentro++;
    if (')]}'.includes(letra) || (letra === '>' && tipo[i - 1] !== '=')) dentro--;
    if (letra === '|' && !dentro) partes.push('');
    else partes[partes.length - 1] += letra;
  }
  return partes.map((p) => p.trim());
}

const NADA = ['undefined', 'null'];
const esLiteral = (t) => /^"[^"]*"$|^-?[\d.]+$/.test(t);
/** De un valor exacto, su tipo: `"hola"` es un `string`. */
const general = (t) => (esLiteral(t) ? (t.startsWith('"') ? 'string' : 'number') : t);
const oNada = (partes) => partes.filter((p) => NADA.includes(p)).map(deCodigo).join(' o ');
const quizas = (opcion) => (opcion ? ` ¿Querías escribir ${deCodigo(opcion)}?` : '');

/** Si el nombre es de una unión creada en el programa, sus partes. */
function desplegar(tipo, { archivo, tipos }) {
  const suya = archivo.statements.find((s) => ts.isTypeAliasDeclaration(s) && s.name.text === tipo && !s.typeParameters);
  const abierto = suya && tipos.getTypeAtLocation(suya.type);
  return abierto?.isUnion() ? partir(tipos.typeToString(abierto, undefined, ts.TypeFormatFlags.InTypeAlias | ts.TypeFormatFlags.NoTruncation)) : [tipo];
}

const VACIA = 'Aquí hay una lista que empezó vacía y sin tipo, así que TypeScript no sabe qué va a guardar. Díselo: `const lista: string[] = []`, por ejemplo.';

/** Por qué un tipo no sirve donde se espera otro. */
function noEncaja(de, a, datos, lugar = 'Aquí') {
  const { nodo } = datos;
  if (['String', 'Number', 'Boolean'].includes(de)) return `Los tipos simples van en minúscula: ${deCodigo(de.toLowerCase())}, no ${deCodigo(de)}.`;
  const [vienen, caben] = [de, a].map((t) => partir(t).flatMap((parte) => desplegar(parte, datos)));
  const va = `${lugar} va ${nombrar(a)}`;
  if (a === 'never') {
    return nodo.parent?.type?.kind === ts.SyntaxKind.NeverKeyword || ts.isReturnStatement(nodo) || datos.p.code === 1360 || arriba(nodo, ts.isCallExpression)?.expression.kind === ts.SyntaxKind.Identifier
      ? `Aquí ya no debería llegar nada, y todavía puede llegar ${nombrar(de)}. Falta atender ese caso.`
      : VACIA;
  }
  if (de === 'void') return `${va}, y esta función no entrega nada. ¿Le falta un \`return\`?`;
  if (de === 'unknown') return `${va}, y de este dato TypeScript no sabe nada (\`unknown\`). Revisa antes qué es, por ejemplo con \`typeof\`.`;
  if (/^Promise</.test(de) && !/Promise/.test(a)) return `${va}, y esto todavía es una promesa. Falta un \`await\`.`;
  const sinNada = vienen.filter((p) => !NADA.includes(p));
  if (sinNada.length < vienen.length && !caben.some((c) => NADA.includes(c))) {
    if (!sinNada.length) return `${va}, y ${oNada(vienen)} no lo es. Si puede faltar, dilo en el tipo: ${deCodigo(`${a} | ${de}`)}.`;
    return `Este dato puede ser ${oNada(vienen)}, y ${lugar[0].toLowerCase()}${lugar.slice(1)} siempre debe haber ${nombrar(a)}. Revísalo antes con un \`if\`, o dale un valor de reserva con \`??\`.`;
  }
  const literales = caben.filter(esLiteral);
  if (literales.length > 1 || (literales.length && literales.length === caben.filter((c) => !NADA.includes(c)).length)) {
    const cuales = deCodigo(caben.join(' | '));
    if (esLiteral(de)) {
      const similar = parecido(de.replace(/"/g, ''), literales.map((l) => l.replace(/"/g, '')));
      return caben.length === 1 ? `Aquí solo se acepta ${cuales}, y este dato es ${deCodigo(de)}.`
        : `${deCodigo(de)} no es uno de los valores permitidos: ${cuales}.${quizas(similar && `"${similar}"`)}`;
    }
    if (de === 'string' || de === 'number') return `${lugar} solo se acepta ${cuales}, y de este dato TypeScript solo sabe que es ${nombrar(de)}. Ponle ese mismo tipo a la variable de donde viene.`;
  }
  if (vienen.length > 1) {
    const sobran = vienen.filter((v) => !caben.includes(v));
    if (sobran.length && sobran.length < vienen.length) return `${va}, y este dato también puede ser ${sobran.map(nombrar).join(' o ')}. Averigua antes cuál es con un \`if\`.`;
  }
  // Si es una variable con todos los tipos posibles, conviene decir cuál es cuál.
  if (esLiteral(de) && !esLiteral(a)) return `${va}, y ${deCodigo(de)} es ${SIMPLES[general(de)][0]}.`;
  if (['true', 'false'].includes(de)) return `${va}, y ${deCodigo(de)} es un \`boolean\`.`;
  if (ts.isArrayLiteralExpression(nodo) && !/\[\]$|^\[|Array</.test(a)) return `${va}, y le diste una lista.`;
  return `${va}, y este dato es ${nombrar(de)}.`;
}

const NO_ENCAJA = /^(?:Type|Argument of type) '(.+?)' is not (?:assignable|comparable) to (?:type|parameter of type) '(.+?)'/;

/** Lo que falla por dentro, sin repetir el primer mensaje. `quien` es a lo que le falta algo. */
const porDentro = (datos, quien = 'Al objeto le') => {
  const cadena = datos.cadena.slice(1);
  return cadena.length ? causa({ ...datos, cadena }, undefined, quien) ?? '' : '';
};

/** Busca en los mensajes la causa más precisa que se pueda contar. */
function causa(datos, lugar, quien = null) {
  const { cadena } = datos;
  const ruta = [];
  const aQuien = () => (ruta.length ? `En ${deCodigo(ruta.join('.'))} ` : `${quien ?? 'Al objeto le'} `);
  for (const [i, m] of cadena.entries()) {
    const propiedad = m.match(/^Types of property '(.+?)' are incompatible/)?.[1] ?? m.match(/^The types of '(.+?)' are incompatible/)?.[1];
    if (propiedad) { ruta.push(propiedad); continue; }
    const devuelve = m.match(/^The types returned by '(.+?)\(.*' are incompatible/)?.[1];
    if (devuelve) { ruta.push(`${devuelve}()`); continue; }
    const falta = m.match(/^Property '(.+?)' is missing in type '(.+)' but required in type '(.+)'/);
    if (falta && (i || quien)) return `${aQuien()}falta ${deCodigo(falta[1])}.`;
    const varias = m.match(/missing the following properties from type '(.+)': (.+)/);
    if (varias && (i || quien)) return `${aQuien()}faltan propiedades: ${enlistar(varias[2])}.`;
    const opcional = m.match(/^Property '(.+?)' is optional in type '(.+)' but required in type '(.+)'/);
    if (opcional) return `${deCodigo(opcional[1])} puede faltar en este dato, y ${deCodigo(opcional[3])} la exige.`;
    if (/^Types of parameters/.test(m)) {
      const [, de, a] = cadena.at(-1).match(NO_ENCAJA) ?? [];
      return de ? `Esta función recibe ${nombrar(a)}, y la van a llamar con ${nombrar(de)}.` : null;
    }
    const pocas = m.match(/^Target signature provides too few arguments. Expected (\d+) or more, but got (\d+)/);
    if (pocas) return `Esta función pide ${datosDe(pocas[1])}, y quien la llama solo le va a dar ${pocas[2]}.`;
    if (/readonly.+cannot be assigned to the mutable type/.test(m)) return SOLO_LECTURA;
    const largo = m.match(/^(?:Source|Target) (has|requires|allows only) (\d+) element\(s\) but (?:target|source) (requires|allows only|may have more|has) ?(\d+)?/);
    if (largo) return `La cantidad de datos no coincide: hay ${largo[1] === 'has' ? largo[2] : largo[4] ?? 'más'} y deben ser ${largo[1] === 'has' ? largo[4] : largo[2]}.`;
  }
  const [, de, a] = (ruta.length ? cadena.at(-1) : cadena[0]).match(NO_ENCAJA) ?? [];
  if (!de) return null;
  if (ruta.length) return noEncaja(de, a, datos, `En ${deCodigo(ruta.join('.'))}`);
  // Entre dos funciones, lo que cambia suele ser lo que entregan.
  if (/=> /.test(de) && /=> /.test(a) && cadena.length > 1) {
    const [, suyo, pedido] = cadena.at(-1).match(NO_ENCAJA) ?? [];
    if (suyo) return `Esta función debe entregar ${nombrar(pedido)}, y entrega ${nombrar(suyo)}.`;
  }
  if (/=> /.test(a) && !/=> /.test(de)) return `${lugar ?? 'Aquí'} va una función ${deCodigo(a)}, y le diste ${de === 'void' ? 'lo que entrega al llamarla, que no es nada. Quítale los paréntesis' : nombrar(de)}.`;
  if (/=> /.test(de) && !/=> /.test(a)) return `${lugar ?? 'Aquí'} va ${nombrar(a)}, y le diste la función misma. ¿Faltan los paréntesis para llamarla?`;
  return noEncaja(de, a, datos, lugar);
}

const enlistar = (texto) => texto.replace(/, and (\d+) more\.?$/, (_, n) => ` y ${n} más`).split(', ').map((x) => x.replace(/^([\w$\u00C0-\uFFFF]+)/u, '`$1`')).join(', ').replace(/\.$/, '');
const datosDe = (n) => (Number(n) === 1 ? '1 dato' : `${n} datos`);

function asignacion(_, datos) {
  const { nodo } = datos;
  const { parent: padre } = nodo;
  let lugar;
  if (padre && ts.isVariableDeclaration(padre) && padre.name === nodo) lugar = `En ${deCodigo(nodo.text)}`;
  else if (padre && (ts.isPropertyAssignment(padre) || ts.isShorthandPropertyAssignment(padre) || ts.isPropertyDeclaration(padre)) && padre.name === nodo) lugar = `En ${deCodigo(nodo.getText())}`;
  else if (padre && ts.isBinaryExpression(padre) && padre.left === nodo) lugar = `En ${deCodigo(nodo.getText())}`;
  else if (padre && ts.isParameter(padre)) lugar = `En ${deCodigo(padre.name.getText())}`;
  else if (padre && ts.isArrayLiteralExpression(padre)) lugar = 'En esta lista';
  const [de, a] = datos.cadena[0].match(NO_ENCAJA)?.slice(1) ?? [];
  const entrega = ts.isReturnStatement(nodo) || (padre && (ts.isReturnStatement(padre) || (ts.isArrowFunction(padre) && padre.body === nodo)));
  const mala = arriba(nodo, (n) => ts.isFunctionLike(n));
  if (entrega && a === 'void') return `La función promete no entregar nada (\`void\`), y aquí entrega ${nombrar(de)}.`;
  if (entrega && de && mala?.type && !/=> /.test(de + a)) {
    const detalle = causa(datos);
    if (/^(Este dato puede|`|Al objeto|En `|Aquí ya|Aquí hay)/.test(detalle ?? '')) return `La función promete entregar ${nombrar(a)}. ${detalle}`;
    return `La función promete entregar ${nombrar(a)}, y aquí entrega ${nombrar(de)}.`;
  }
  return causa(datos, lugar);
}

// ------------------------------------------------- llamadas y propiedades

/** El nombre de la función que se llama, y los nombres de lo que pide. */
function llamada({ nodo, tipos }) {
  const l = arriba(nodo, (n) => ts.isCallExpression(n) || ts.isNewExpression(n));
  if (!l) return null;
  const pedidos = tipos.getResolvedSignature(l)?.parameters ?? [];
  const nombre = ts.isPropertyAccessExpression(l.expression) ? l.expression.name.text : l.expression.getText();
  // Los nombres de lo que ya trae el lenguaje están en inglés y no ayudan.
  const suyos = pedidos.map((s) => (s.valueDeclaration?.getSourceFile() === l.getSourceFile() ? s.name : null));
  return { l, nombre: nombre.length > 24 ? 'Esta función' : deCodigo(nombre), pedidos: suyos };
}

function argumento(_, datos) {
  const f = llamada(datos);
  const i = f?.l.arguments?.findIndex((a) => a === datos.nodo || (a.getStart() <= datos.p.start && a.end >= datos.p.start + datos.p.length)) ?? -1;
  const nombre = f?.pedidos[i];
  return causa(datos, nombre ? `En ${deCodigo(nombre)}` : undefined);
}

function cantidad(_, datos) {
  const [, pide, da] = datos.cadena[0].match(/Expected (?:at least )?([\d-]+) arguments?, but got (\d+)/) ?? [];
  if (!pide) return null;
  const f = llamada(datos);
  const minimo = Number(pide.split('-')[0]);
  const cuantos = /at least/.test(datos.cadena[0]) ? `por lo menos ${datosDe(pide)}` : pide.includes('-') ? `entre ${pide.replace('-', ' y ')} datos` : pide === '0' ? null : datosDe(pide);
  if (!cuantos) return `${f?.nombre ?? 'Esta función'} no recibe ningún dato, y le diste ${da}.`;
  const faltan = Number(da) < minimo ? f?.pedidos.slice(Number(da), minimo).filter(Boolean).map(deCodigo) ?? [] : [];
  return `${f?.nombre ?? 'Esta función'} recibe ${cuantos}, y le diste ${da}.${faltan.length ? ` Falta${faltan.length > 1 ? 'n' : ''} ${faltan.join(' y ')}.` : ''}`;
}

const metodosDe = (o) => new Set(Object.getOwnPropertyNames(o));
const DE = { listas: metodosDe(Array.prototype), textos: metodosDe(String.prototype), números: metodosDe(Number.prototype) };
const DE_OTROS = { append: 'Para agregar un dato al final de una lista se usa `push`.', len: 'El tamaño se lee con `length`.', size: 'El tamaño se lee con `length`.', upper: 'Se llama `toUpperCase`.', lower: 'Se llama `toLowerCase`.', contains: 'Se llama `includes`.', add: 'Para agregar un dato al final de una lista se usa `push`.' };

const SOLO_LECTURA = 'Esta lista es de solo lectura (`readonly`), y aquí se necesita una que se pueda cambiar. Haz una copia con `[...lista]`, o declara `readonly` también aquí.';

function propiedad([nombre, suyo, sugerido], datos) {
  const tipo = general(suyo);
  const culpable = datos.cadena[1]?.match(/does not exist on type '(.+?)'/)?.[1];
  const cual = deCodigo(nombre);
  if (tipo === 'never') return `Aquí TypeScript ya descartó todos los tipos posibles, así que no hay de dónde leer ${cual}. Revisa las condiciones de antes.`;
  if (/^Promise</.test(tipo)) return `Esto todavía es una promesa, y por eso no tiene ${cual}. Falta un \`await\`.`;
  if (culpable && culpable !== tipo) return `No todos los tipos posibles tienen ${cual}: ${nombrar(culpable)} no. Averigua antes cuál es con un \`if\`.`;
  if (datos.nodo.parent?.expression?.kind === ts.SyntaxKind.ThisKeyword) return `La clase \`${tipo}\` no declara ${cual}. Las propiedades se escriben con su tipo antes del \`constructor\`.${quizas(sugerido)}`;
  if (sugerido) return `${mayuscula(quienEs(tipo))} no tiene ${cual}.${quizas(sugerido)}`;
  const esLista = /\[\]$|^\[|^Array<|^readonly .*\[\]$/.test(tipo);
  if (Object.hasOwn(DE_OTROS, nombre) && (esLista || tipo === 'string')) return DE_OTROS[nombre];
  if (/^readonly /.test(tipo) && DE.listas.has(nombre)) return `Esta lista es de solo lectura (\`readonly\`), así que no tiene ${cual} ni nada que la cambie.`;
  const duenos = Object.entries(DE).filter(([, suyas]) => suyas.has(nombre)).map(([de]) => de);
  if (duenos.length) return `Solo ${duenos.length === 1 ? `los ${duenos[0]}`.replace('los listas', 'las listas') : 'los textos y las listas'} tienen ${cual}, y este dato es ${nombrar(tipo)}.`;
  return `${mayuscula(quienEs(tipo))} no tiene ninguna propiedad llamada ${cual}. Revisa el nombre${esLista || Object.hasOwn(SIMPLES, tipo) ? '' : ', o agrégala al tipo'}.`;
}

const quienEs = (tipo) => (Object.hasOwn(SIMPLES, tipo) ? nombrar(tipo) : /\[\]$/.test(tipo) ? `una lista (${deCodigo(tipo)})` : /^\{.*\}$/.test(tipo) ? 'este objeto' : /^typeof /.test(tipo) ? deCodigo(tipo.slice(7)) : `el tipo ${deCodigo(tipo)}`);
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);

function sobra([nombre, tipo, sugerido]) {
  return `${deCodigo(nombre)} no es parte de ${deCodigo(tipo)}.${sugerido ? quizas(sugerido) : ' Quítala, revisa el nombre o agrégala al tipo.'}`;
}

function puedeFaltar([nombre], { cadena, nodo }) {
  const que = /'undefined'/.test(cadena[0]) && /null/.test(cadena[0]) ? '`null` o `undefined`' : /undefined/.test(cadena[0]) ? '`undefined`' : '`null`';
  const quien = nombre && !NADA.includes(nombre) ? deCodigo(nombre) : nodo.getText().length < 40 ? deCodigo(nodo.getText()) : 'Este dato';
  return `${quien} puede ser ${que}. Revísalo antes con un \`if\`, o usa \`?.\` para leerlo solo si existe.`;
}

// ------------------------------------------------------------------- nombres

function piezas(archivo) {
  const todas = [];
  const mirar = (n) => { todas.push(n); ts.forEachChild(n, mirar); };
  mirar(archivo);
  return todas;
}

const DE_OTROS_TIPOS = { int: 'number', integer: 'number', float: 'number', double: 'number', decimal: 'number', numero: 'number', número: 'number', num: 'number', str: 'string', text: 'string', texto: 'string', char: 'string', bool: 'boolean', booleano: 'boolean', Any: 'any', dict: 'Record<string, ...>', list: 'string[]', lista: 'string[]', None: 'null', func: '() => void' };
const DE_LA_WEB = ['document', 'window', 'fetch', 'localStorage', 'require', 'process', 'module', 'HTMLElement', 'Event'];

function desconocido([nombre, sugerido], { nodo, archivo, tipos }) {
  const cual = deCodigo(nombre);
  if (DE_LA_WEB.includes(nombre)) return `${cual} no existe aquí: este programa corre por su cuenta, fuera de una página.`;
  const { parent: padre } = nodo;
  const heredada = ts.isExpressionWithTypeArguments(padre) && padre.parent.token === ts.SyntaxKind.ExtendsKeyword && ts.isClassDeclaration(padre.parent.parent);
  if (ts.isNewExpression(padre) || heredada) {
    const clase = parecido(nombre, [...piezas(archivo).filter(ts.isClassDeclaration).map((c) => c.name?.text ?? ''), 'Map', 'Set', 'Promise', 'Date', 'Error']);
    return `La clase ${cual} no existe todavía.${clase ? quizas(clase) : ' Créala, o revisa el nombre.'}`;
  }
  const enUnTipo = Boolean(arriba(nodo, (n) => ts.isTypeNode(n)));
  if (enUnTipo) {
    if (Object.hasOwn(DE_OTROS_TIPOS, nombre)) return `En TypeScript ese tipo se llama ${deCodigo(DE_OTROS_TIPOS[nombre])}.`;
    return `No existe ningún tipo llamado ${cual}.${sugerido ? quizas(sugerido) : ' Créalo, o revisa el nombre.'}`;
  }
  if (Object.hasOwn(DE_PYTHON, nombre)) return DE_PYTHON[nombre];
  const renombra = piezas(archivo).find((n) => ts.isBindingElement(n) && n.propertyName?.getText() === nombre && Object.hasOwn(SIMPLES, n.name.getText()));
  if (renombra) return `Entre estas llaves, \`${renombra.getText()}\` no pone un tipo: cambia el nombre. El tipo va después de las llaves: \`{ ${nombre} }: { ${nombre}: ${renombra.name.getText()} }\`.`;
  if (sugerido) return `TypeScript no conoce el nombre ${cual}.${quizas(sugerido)}`;
  if (piezas(archivo).some((n) => n.name?.text === nombre && (ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)))) return `${cual} existe, pero no aquí: se creó entre otras llaves, y fuera de ellas no se ve.`;
  const visibles = tipos.getSymbolsInScope(nodo, ts.SymbolFlags.Value).map((s) => s.name).filter((n) => !n.startsWith('__'));
  const similar = parecido(nombre, visibles);
  if (similar) return `TypeScript no conoce el nombre ${cual}.${quizas(similar)}`;
  if (ts.isBinaryExpression(padre) && padre.left === nodo && padre.operatorToken.kind === ts.SyntaxKind.EqualsToken) return `La variable ${cual} no existe todavía. Créala con \`let ${nombre} = ...\`.`;
  if (ts.isCallExpression(padre) && padre.expression === nodo) return `Llamas a la función ${cual}, pero todavía no la has creado.`;
  if (ts.isShorthandPropertyAssignment(padre)) return `No hay ninguna variable ${cual}. Escribe su valor: \`${nombre}: ...\`.`;
  return `TypeScript no conoce el nombre ${cual}. Si es un texto, le faltan las comillas. Si es una variable, créala antes.`;
}

// ------------------------------------------------------- todo lo que se sabe

function operador([signo, uno, otro]) {
  if (partir(uno).concat(partir(otro)).some((t) => NADA.includes(t))) return `Uno de los dos datos puede ser ${oNada([...new Set([...partir(uno), ...partir(otro)])])}, y con eso no se puede usar \`${signo}\`. Revísalo antes con un \`if\`, o dale un valor de reserva con \`??\`.`;
  if (signo === '+') return `\`+\` suma números o junta textos, y aquí hay ${nombrar(uno)} y ${nombrar(otro)}.`;
  return `\`${signo}\` no sirve entre ${nombrar(uno)} y ${nombrar(otro)}.`;
}

const cuenta = (lado) => (_, { nodo, tipos }) => {
  const tipo = general(tipos.typeToString(tipos.getTypeAtLocation(nodo)));
  if (partir(tipo).some((t) => NADA.includes(t))) return `Lo que está a la ${lado} del signo puede ser ${oNada(partir(tipo))}, y con eso no se hacen cuentas. Revísalo antes con un \`if\`, o dale un valor de reserva con \`??\`.`;
  return `Las cuentas se hacen con números, y a la ${lado} del signo hay ${nombrar(tipo)}.${tipo === 'string' ? ' Conviértelo con `Number(...)`.' : ''}`;
};

function sinParentesis(_, { nodo, tipos, cadena }) {
  const texto = nodo.getText();
  if (/not compatible with each other|none of those signatures/i.test(cadena.join(' '))) return 'Esto puede ser una de varias funciones, y ningún dato les sirve a todas. Averigua antes cuál es.';
  const tipo = tipos.typeToString(tipos.getTypeAtLocation(nodo));
  return `${texto.length < 30 ? deCodigo(texto) : 'Esto'} es ${nombrar(tipo)}, no una función: no lleva paréntesis.`;
}

const PRIVADA = ([nombre, clase]) => `${deCodigo(nombre)} es privada: solo se usa dentro de la clase ${deCodigo(clase)}. Desde afuera, usa uno de sus métodos.`;
const FALTA_UNA = ([nombre, , tipo]) => `Falta ${deCodigo(nombre)}, que ${deCodigo(tipo)} exige.`;
const FALTAN = (_, { cadena }) => { const [, tipo, cuales] = cadena[0].match(/from type '(.+)': (.+)$/) ?? []; return tipo && `Faltan propiedades que ${deCodigo(tipo)} exige: ${enlistar(cuales)}.`; };
const SIN_ANOTAR = ([nombre]) => `TypeScript no puede saber qué tipo tiene ${deCodigo(nombre)}. Escríbelo después del nombre: \`${nombre}: string\`, por ejemplo.`;
const YA_EXISTE = ([nombre]) => `Ya hay algo llamado ${deCodigo(nombre)}. Usa otro nombre, o quita uno de los dos.`;
const NO_CUMPLE = ([de, a], datos) => {
  if (a === 'never') return noEncaja(de, a, datos);
  return `Este valor no cumple con ${deCodigo(a)}. ${porDentro(datos) || noEncaja(de, a, datos)}`;
};
const SIN_SUPER = () => 'Una clase que extiende a otra debe llamar a `super(...)` al empezar su `constructor`, antes de usar `this`.';
const LE_FALTAN_METODOS = (partes, { cadena }) => {
  const clase = partes[0];
  const cuales = cadena[0].match(/: (.+?)\.?$/)?.[1] ?? cadena[0].match(/abstract member '?(.+?)'? from class/)?.[1] ?? '';
  return `A la clase ${deCodigo(clase)} le falta escribir lo que su clase base dejó pendiente: ${cuales.replace(/'/g, '').split(/, (?:and )?/).map(deCodigo).join(', ')}.`;
};

const TODOS = {
  '2322 2820': asignacion,
  2345: argumento,
  '2554 2555 2575 2794': cantidad,
  '2339 2551 2576': propiedad,
  '2550': ([nombre, tipo]) => `${mayuscula(quienEs(tipo))} no tiene ${deCodigo(nombre)}.`,
  '2353 2561': sobra,
  '2741': FALTA_UNA,
  '2739 2740': FALTAN,
  '2304 2552 2584 2580 2581 2582 2583 2591 2592 2593': desconocido,
  2503: ([nombre]) => `TypeScript no conoce ${deCodigo(nombre)}.`,
  '18047 18048 18049 2531 2532 2533': puedeFaltar,
  '2722 2721 2723': () => 'Esta función puede no existir. Llámala solo si está, con `?.()`.',
  '18046 2571': ([nombre], { nodo }) => `De ${deCodigo(nombre === 'unknown' || !nombre ? nodo.getText() : nombre)} TypeScript no sabe nada (\`unknown\`), y no deja usarlo hasta que revises qué es, por ejemplo con \`typeof\`.`,
  '7006 7031 7019': SIN_ANOTAR,
  '7005 7034': ([nombre]) => `TypeScript no puede saber qué va a guardar ${deCodigo(nombre)}. Escribe su tipo al crearla: \`let ${nombre}: string[] = []\`, por ejemplo.`,
  '7010 7011': () => 'TypeScript no puede saber qué entrega esta función. Escríbelo después de los paréntesis: `(...): number`.',
  '7022 7023 7024': ([nombre]) => `${nombre && nombre !== 'any' ? deCodigo(nombre) : 'Esta función'} depende de sí misma, así que TypeScript no puede deducir su tipo. Escríbelo.`,
  '7053 7015 7017': (_, { cadena }) => {
    const clave = cadena[0].match(/expression of type '(.+?)' can't/)?.[1];
    const suelta = cadena[1]?.match(/^Property '(.+?)' does not exist on type '(.+?)'/);
    if (suelta) return `${mayuscula(quienEs(suelta[2]))} no tiene ninguna propiedad llamada ${deCodigo(suelta[1])}.`;
    if (/index type '(unknown|\{\}|[A-Z])'/.test(cadena[0])) return 'TypeScript no sabe si este dato tiene esa propiedad. Dilo en el tipo de la clave: `K extends keyof T`.';
    return `Aquí se busca por ${nombrar(clave ?? 'string')} en un objeto que solo tiene ciertas propiedades, y TypeScript no puede saber si está. Si las claves pueden ser cualquiera, el tipo del objeto debe ser \`Record<string, ...>\`. Si son unas cuantas, usa su \`keyof\`.`;
  },
  2540: ([nombre]) => `${deCodigo(nombre)} es de solo lectura (\`readonly\`): se le da valor al crearla y no cambia más.`,
  4104: () => SOLO_LECTURA,
  2542: () => 'Es de solo lectura (`readonly`): se puede leer, pero no cambiar.',
  2588: ([nombre]) => `${deCodigo(nombre)} se creó con \`const\`, así que no puede cambiar. Si debe cambiar, créala con \`let\`.`,
  2355: () => 'Esta función promete entregar un dato y no tiene ningún `return`.',
  2366: () => 'Hay un camino en el que esta función termina sin entregar nada. Falta un `return` al final, o atender algún caso.',
  2847: () => 'Hay un camino en el que esta función termina sin entregar nada. Falta un `return`.',
  '2367 2678': ([uno, otro], datos) => {
    const [a, b] = [uno, otro].map((t) => partir(t).flatMap((parte) => desplegar(parte, datos)));
    const [solo, varios] = a.length === 1 ? [a, b] : [b, a];
    const similar = esLiteral(solo[0]) && parecido(solo[0].replace(/"/g, ''), varios.map((x) => x.replace(/"/g, '')));
    return `Esta comparación nunca se cumple: ${deCodigo(a.join(' | '))} y ${deCodigo(b.join(' | '))} no tienen nada en común.${quizas(similar && `"${similar}"`)}`;
  },
  2362: cuenta('izquierda'),
  2363: cuenta('derecha'),
  2365: operador,
  2356: (_, { nodo, tipos }) => `Solo se puede aumentar o disminuir un número, y esto es ${nombrar(tipos.typeToString(tipos.getTypeAtLocation(nodo)))}.`,
  2349: sinParentesis,
  '2351 2350': (_, { nodo }) => `Después de \`new\` va una clase, y ${deCodigo(nodo.getText().replace(/^new\s+/, '').replace(/\(.*$/s, ''))} no lo es.`,
  2348: ([tipo]) => `Los objetos se crean con \`new\`: \`new ${tipo.replace(/^typeof /, '')}(...)\`.`,
  2420: ([clase, tipo], datos) => `La clase ${deCodigo(clase)} no cumple con ${deCodigo(tipo)}. ${porDentro(datos, 'Le')}`.trim(),
  2416: ([nombre, , base], datos) => `${deCodigo(nombre)} no es como lo pide ${deCodigo(base)}. ${porDentro(datos)}`.trim(),
  2415: ([clase, base]) => `La clase ${deCodigo(clase)} cambia algo de ${deCodigo(base)} de una forma que ya no es compatible.`,
  2430: ([una, otra], datos) => `${deCodigo(una)} cambia algo de ${deCodigo(otra)} por un tipo que no es compatible. ${porDentro(datos)}`.trim(),
  2564: ([nombre]) => `${deCodigo(nombre)} se queda sin valor. Dáselo al declararla o en el \`constructor\`.`,
  '2341 2445 18013': PRIVADA,
  2511: () => 'Una clase abstracta no crea objetos: sirve de base para otras. Usa `new` con una de las que la extienden.',
  '2515 2654 2655 2656 18052 2653': LE_FALTAN_METODOS,
  '2314 2707': ([tipo]) => `${deCodigo(tipo)} necesita que le digas con qué trabaja, entre \`< >\`. Por ejemplo: \`${tipo.replace(/<.*$/, '')}<string>\`.`,
  2315: ([tipo]) => `${deCodigo(tipo)} no recibe tipos entre \`< >\`.`,
  2344: ([de, a], datos) => `${deCodigo(de)} no sirve aquí: el tipo debe cumplir con ${deCodigo(a)}. ${porDentro(datos, 'Le')}`.trim(),
  2677: () => 'Lo que va después de `is` debe ser uno de los tipos que puede tener el parámetro.',
  2558: (_, { cadena }) => { const [, pide, da] = cadena[0].match(/Expected ([\d-]+) type arguments?, but got (\d+)/) ?? []; return `Entre \`< >\` van ${pide === '1' ? '1 tipo' : `${pide} tipos`}, y hay ${da}.`; },
  2300: YA_EXISTE,
  '2451 2440': ([nombre]) => `Ya hay algo llamado ${deCodigo(nombre)}. Para cambiar una variable no repitas \`let\`: escribe \`${nombre} = ...\`.`,
  '2393 2323': () => 'Hay dos funciones con el mismo nombre. Cambia uno.',
  '2448 2449 2474': ([nombre]) => `Usas ${deCodigo(nombre)} antes de la línea que la crea. Mueve esa línea más arriba.`,
  2454: ([nombre]) => `${deCodigo(nombre)} todavía no tiene ningún valor en este punto. Dale uno al crearla, o en todos los caminos.`,
  '2693 2585': ([nombre]) => `${deCodigo(nombre)} es un tipo: existe para revisar el programa, pero desaparece al ejecutarlo. No se puede usar como un dato.`,
  2749: ([nombre]) => `${deCodigo(nombre)} es un dato, no un tipo. Si quieres el tipo que tiene, escribe \`typeof ${nombre}\`.`,
  2352: ([de, a]) => `\`as\` no puede convertir ${nombrar(de)} en ${nombrar(a)}: no se parecen en nada. Si necesitas otro dato, conviértelo de verdad.`,
  1360: NO_CUMPLE,
  '2801 2773': () => 'Esto es una promesa, y una promesa siempre cuenta como verdadera. Falta un `await`.',
  2774: () => 'Esta condición siempre se cumple, porque la función existe. ¿Faltan los paréntesis para llamarla?',
  '2872 2873': (_, { cadena }) => `Esta condición ${/always truthy/.test(cadena[0]) ? 'siempre' : 'nunca'} se cumple, sin importar los datos.`,
  '2869 2881': () => 'Sobra el `??`: lo que está a su izquierda nunca es `null` ni `undefined`.',
  2769: (_, datos) => {
    const adentro = datos.cadena.findIndex((m) => NO_ENCAJA.test(m));
    const f = llamada(datos);
    const detalle = adentro > 0 ? causa({ ...datos, cadena: datos.cadena.slice(adentro) }) : null;
    const ultimo = f?.l.arguments?.at(-1);
    if (detalle === VACIA || (ultimo && ts.isArrayLiteralExpression(ultimo) && !ultimo.elements.length)) return `${f.nombre} empieza con una lista vacía, así que TypeScript no sabe qué va a guardar. Díselo entre \`< >\`: \`${f.l.expression.name?.text ?? 'reduce'}<string[]>(...)\`, por ejemplo.`;
    return `Ninguna de las formas de usar ${(f?.nombre ?? 'esta función').replace('Esta', 'esta')} acepta esos datos. ${detalle ?? 'Revisa cuántos le das y de qué tipo son.'}`;
  },
  2493: ([tupla, largo, lugar]) => `${deCodigo(tupla)} solo tiene ${largo} ${largo === '1' ? 'dato' : 'datos'}, y las posiciones empiezan en 0: no existe la ${lugar}.`,
  '2488 2495 2461 2548 2549 2802': ([tipo]) => `${mayuscula(nombrar(tipo))} no se puede recorrer ni abrir con \`...\`. Solo las listas, los textos y los \`Map\` o \`Set\`. Para un objeto, usa \`Object.entries(...)\`.`,
  2538: ([tipo]) => `${mayuscula(nombrar(tipo))} no sirve para buscar entre corchetes: va una posición o un nombre.${partir(tipo).includes('undefined') ? ' Revisa antes que exista.' : ''}`,
  2536: ([clave, tipo]) => `${deCodigo(clave)} no siempre es una propiedad de ${deCodigo(tipo)}. Dilo en el tipo: \`extends keyof ${tipo}\`.`,
  2307: () => 'Aquí cada programa es un solo archivo, así que no se puede importar otro.',
  '2377 17009 2376 2401': SIN_SUPER,
  2683: () => 'Aquí TypeScript no sabe qué es `this`. Dentro de una clase, usa una función flecha.',
  2790: () => 'Solo se pueden borrar las propiedades opcionales, las que llevan `?` en su tipo.',
  2698: () => '`...` solo puede copiar las propiedades de un objeto, y este dato podría no serlo.',
  '2456 2310': ([nombre]) => `El tipo ${deCodigo(nombre)} se define con él mismo, y así nunca termina.`,
  2559: ([de, a]) => `${mayuscula(nombrar(de))} no tiene ninguna de las propiedades de ${deCodigo(a)}.`,
  2556: () => 'Con `...` se envían muchos datos, y esta función recibe una cantidad fija.',
  2391: () => 'A esta función le falta su cuerpo, entre llaves.',
  2389: () => 'A esta función le falta su cuerpo, entre llaves.',
  2312: () => 'Una interfaz solo puede extender un tipo de objeto.',

  2703: () => '`delete` solo sirve para borrar una propiedad de un objeto.',
  '1308 1103': () => '`await` solo sirve dentro de una función creada con `async`.',
  1064: (_, { nodo }) => `Una función \`async\` siempre entrega una promesa: \`Promise<${nodo.getText()}>\`.`,
  1068: () => 'Dentro de una clase, las propiedades van sin `let` ni `const`, y los métodos, sin `function`.',
  1002: () => 'Falta cerrar las comillas de este texto.',
  1160: () => 'Falta cerrar la comilla invertida de este texto.',
  1010: () => 'Este comentario empieza con `/*` y nunca se cierra con `*/`.',
  1015: () => 'Un parámetro con valor de reserva ya es opcional: quita el `?`.',
  1016: () => 'Los parámetros opcionales van al final, después de los obligatorios.',
  1014: () => 'El parámetro con `...` recoge todo lo que sobra, así que va al final.',
  1155: () => 'Una variable creada con `const` necesita su valor desde el principio: `const nombre = ...`.',
  1108: () => '`return` solo sirve dentro de una función.',
  1351: () => 'Un nombre no puede empezar con un número.',
  '1389 1359': ([nombre]) => nombre && `${deCodigo(nombre)} es una palabra de TypeScript, así que no sirve como nombre.`,
  17019: () => 'El `?` va junto al nombre, no después del tipo: `nombre?: string`.',
  17020: () => 'El `?` va junto al nombre, no antes del tipo: `nombre?: string`.',
  '1104 1105 1107': () => '`break` y `continue` solo sirven dentro de un bucle.',
};

const POR_NUMERO = new Map(Object.entries(TODOS).flatMap(([numeros, f]) => (f ? numeros.split(' ').map((n) => [Number(n), f]) : [])));

// ----------------------------------------------------- mal escrito

const TIPO_ESCRITO = 'string|number|boolean|any|unknown|void|never';
const SIN_PISTA = /no entiende cómo está escrita esta línea|no esperaba/;

function deEscritura({ p, cadena, renglon, linea, archivo }) {
  const antes = archivo.text.slice(archivo.text.lastIndexOf('\n', p.start - 1) + 1, p.start);
  if (/[“”‘’«»]/.test(archivo.text[p.start])) return 'Esas comillas no sirven en el código. Usa las rectas: `"` o `\'`.';
  if (/^\s*(?:let|const)\s+\d/.test(renglon)) return 'Un nombre no puede empezar con un número.';
  if (/\)\s*(?::\s*[^=]+)?->/.test(renglon)) return 'La flecha se escribe `=>`.';
  if (/\)\s*:\s*\{\s*(return\b.*)?$/.test(renglon)) return 'Después de los dos puntos falta el tipo de lo que entrega la función: `(...): number {`.';
  const privada = renglon.match(/^\s*(private|public|protected|static|abstract)\s/)?.[1];
  if (privada && p.code === 1128) return `${deCodigo(privada)} solo sirve dentro de una clase.`;
  if (/^\s*interface\s+[^{]*=/.test(renglon)) return '`interface` no lleva `=`: después del nombre van directo las llaves. El que lleva `=` es `type`.';
  if (/^\s*type\s+[\w$\u00C0-\uFFFF]+(<[^>]*>)?\s*\{/u.test(renglon)) return 'A `type` le falta el `=`: `type Nombre = { ... }`. La que no lo lleva es `interface`.';
  const suelto = renglon.match(new RegExp(`(?:^|[(,{;])\\s*([\\p{L}_$][\\p{L}\\p{N}_$]*)\\s+(${TIPO_ESCRITO})\\b`, 'u'));
  if (suelto && !/^(let|const|type|return|as|new|typeof|keyof|readonly|void|interface|function|class|extends|is)$/.test(suelto[1])) return `Entre un nombre y su tipo van dos puntos: \`${suelto[1]}: ${suelto[2]}\`.`;
  const alReves = renglon.match(new RegExp(`(?:^|[(,]|\\blet|\\bconst)\\s*(${TIPO_ESCRITO}|int|float|String)(?:\\[\\])?\\s+([\\p{L}_$][\\p{L}\\p{N}_$]*)`, 'u'));
  if (alReves) return `El tipo va después del nombre: \`${alReves[2]}: ${{ int: 'number', float: 'number', String: 'string' }[alReves[1]] ?? alReves[1]}\`.`;
  if (p.code === 1110) return /:\s*$/.test(antes) ? 'Después de los dos puntos falta el tipo.' : 'Aquí falta un tipo.';
  const texto = explicarSintaxis({ message: cadena[0], pos: p.start, loc: { line: linea } }, archivo.text).replaceAll('JavaScript', 'TypeScript');
  const esperado = cadena[0].match(/^'(.+)' expected/)?.[1];
  return SIN_PISTA.test(texto) && esperado && ![',', ';'].includes(esperado) ? `Aquí falta ${deCodigo(esperado)}.` : texto;
}
