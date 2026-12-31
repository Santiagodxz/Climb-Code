// Ejecuta y califica los programas de JavaScript. Corre siempre en un hilo
// aparte: en las lecciones (trabajador.js) y al revisarlas (revisores/javascript.js).
import { parse } from 'https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.mjs';
import { cumple } from '../comun.js';
import { linea } from './consola.js';
import { BucleSinFin, SalidaExcesiva, SinDatos, describirError, describirSintaxis, descuido } from './errores.js';

export const ARCHIVO = 'tu-codigo.js';
const MAX_SALIDA = 20_000;
const MAX_VUELTAS = 5_000_000; // entre todos los bucles de un programa
const MAX_CITAS = 1000; // veces que se atiende un setTimeout o un setInterval

// ------------------------------------------------------------------ análisis

/** Recorre el programa ya analizado, pieza por pieza. */
export function recorrer(nodo, mirar) {
  mirar(nodo);
  for (const parte of Object.values(nodo)) {
    for (const n of Array.isArray(parte) ? parte : [parte]) {
      if (typeof n?.type === 'string') recorrer(n, mirar);
    }
  }
}

const igualLinea = (n) => n;

/**
 * Lee el programa sin ejecutarlo. Falla si está mal escrito. Si se escribió en
 * otro lenguaje, `lineaReal` dice de qué línea del original viene cada una.
 * `leer` es quien lo entiende: en React, uno que también sabe leer etiquetas.
 */
export function analizar(codigo, lineaReal = igualLinea, leer = parse) {
  const comentarios = [];
  const arbol = leer(codigo, { ecmaVersion: 'latest', locations: true, onComment: (_, texto) => comentarios.push(texto.trim()) });
  const nodos = [];
  recorrer(arbol, (n) => {
    nodos.push(n);
    n.loc = { start: { line: lineaReal(n.loc.start.line) }, end: { line: lineaReal(n.loc.end.line) } };
  });
  return { codigo, arbol, nodos, comentarios, lineaReal };
}

const BUCLES = ['WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement'];

/** Cambia trozos de un texto. Cada cambio es [desde, hasta, texto nuevo] y ninguno pisa a otro. */
export function aplicar(codigo, cambios) {
  // De atrás hacia adelante, para que las posiciones sigan valiendo. Lo que solo agrega va antes de lo que empieza ahí.
  return cambios.toSorted((a, b) => b[0] - a[0] || b[1] - a[1]).reduce((texto, [desde, hasta, nuevo]) => texto.slice(0, desde) + nuevo + texto.slice(hasta), codigo);
}

/** Lo que hay que agregar a cada bucle para que avise en cada vuelta, sin mover las líneas. Así se detiene el que no termina. */
export function avisosDeBucles({ nodos }) {
  const cambios = [];
  for (const { type, body, loc } of nodos) {
    if (!BUCLES.includes(type)) continue;
    const aviso = `__vuelta(${loc.start.line});`;
    if (body.type === 'BlockStatement') cambios.push([body.start + 1, body.start + 1, aviso]);
    else cambios.push([body.start, body.start, `{${aviso}`], [body.end, body.end, '}']);
  }
  return cambios;
}

export const vigilarBucles = (programa) => aplicar(programa.codigo, avisosDeBucles(programa));

// ----------------------------------------------------------------- ejecución

/**
 * Ejecuta un programa y devuelve lo que mostró, su error (si hubo), `valor`,
 * que lee sus variables, y `dentro`, que hace algo con su consola y su prompt.
 * `entrada` tiene un dato por línea para prompt(). `luego` es lo que mostró
 * después de llamar a __aparte(), si lo hizo.
 */
export async function ejecutar(codigo, { entrada = '', maxVueltas = MAX_VUELTAS, lineaReal = igualLinea } = {}) {
  let programa;
  try {
    programa = analizar(codigo, lineaReal);
  } catch (e) {
    const error = describirSintaxis(e, codigo);
    return { salida: '', luego: '', error: { ...error, linea: lineaReal(error.linea) }, valor: () => undefined, programa: null };
  }

  const pendientes = entrada ? entrada.replace(/\n$/, '').split('\n') : [];
  const reloj = crearReloj();
  let salida = '';
  let aparte = Infinity;
  let vueltas = 0;
  let evaluar = null;
  let fallo = null; // { e }: el primer error, aunque el programa lo atrape si es de los que lo detienen
  const detener = (e) => { fallo = { e }; throw e; };

  const escribir = (...datos) => {
    salida += `${linea(datos)}\n`;
    if (salida.length > MAX_SALIDA) {
      salida = salida.slice(0, MAX_SALIDA);
      detener(new SalidaExcesiva());
    }
  };
  const mundo = {
    console: { log: escribir, info: escribir, warn: escribir, error: escribir, debug: escribir, table: escribir },
    alert: escribir,
    prompt: () => (pendientes.length ? pendientes.shift() : detener(new SinDatos())),
    ...reloj.funciones,
    __aparte: () => { aparte = salida.length; },
    __vuelta: (l) => { if (++vueltas > maxVueltas) detener(new BucleSinFin(l)); },
    __variables: (f) => { evaluar = f; },
  };
  const devolver = reemplazar(self, mundo);
  const alRechazar = (evento) => { evento.preventDefault(); fallo ??= { e: evento.reason }; };
  self.addEventListener('unhandledrejection', alRechazar);

  try {
    // Todo va en la primera línea, para que los números de línea sean los del programa.
    (0, eval)(`(function () { 'use strict'; ${vigilarBucles(programa)}\n;__variables((__n) => eval(__n)); })\n//# sourceURL=${ARCHIVO}`)();
    await reloj.agotar(() => fallo);
  } catch (e) {
    fallo ??= { e };
  } finally {
    self.removeEventListener('unhandledrejection', alRechazar);
    devolver();
  }

  return {
    salida,
    luego: salida.slice(aparte),
    programa,
    error: fallo && describirError(fallo.e, { ...programa, archivo: ARCHIVO }),
    valor(nombre) {
      try { return evaluar(nombre); } catch { return undefined; }
    },
    /** Las funciones del programa necesitan su mundo también cuando las llama una revisión. */
    dentro(f) {
      vueltas = 0;
      const salir = reemplazar(self, mundo);
      try { return f(); } finally { salir(); }
    },
  };
}

function reemplazar(objeto, nuevos) {
  const antes = Object.keys(nuevos).map((k) => [k, Object.getOwnPropertyDescriptor(objeto, k)]);
  for (const [k, value] of Object.entries(nuevos)) Object.defineProperty(objeto, k, { value, configurable: true, writable: true });
  return () => {
    for (const [k, original] of antes) {
      if (original) Object.defineProperty(objeto, k, original);
      else delete objeto[k];
    }
  };
}

const canal = new MessageChannel();
/** Deja que terminen las promesas que ya están listas. */
const respirar = () => new Promise((seguir) => { canal.port1.onmessage = seguir; canal.port2.postMessage(0); });

/** Un reloj que no hace esperar: salta de una cita de setTimeout a la siguiente. */
function crearReloj() {
  const citas = new Map();
  let ahora = 0;
  let ultima = 0;
  const citar = (repite) => (f, espera = 0, ...datos) => {
    const cada = Math.max(Number(espera) || 0, repite ? 1 : 0);
    citas.set(++ultima, { f, datos, cuando: ahora + cada, cada: repite ? cada : null });
    return ultima;
  };
  const cancelar = (id) => { citas.delete(id); };
  return {
    funciones: { setTimeout: citar(false), setInterval: citar(true), clearTimeout: cancelar, clearInterval: cancelar },
    async agotar(hayFallo) {
      for (let i = 0; ; i++) {
        await respirar();
        if (hayFallo()) return;
        if (!citas.size) return void (await respirar()); // el aviso de una promesa fallida llega un poco después
        if (i === MAX_CITAS) throw new BucleSinFin();
        const [id, cita] = [...citas].reduce((a, b) => (b[1].cuando < a[1].cuando ? b : a));
        ahora = cita.cuando;
        if (cita.cada === null) citas.delete(id);
        else cita.cuando += cita.cada;
        if (typeof cita.f === 'function') cita.f(...cita.datos); // con otra cosa, el navegador no hace nada
      }
    },
  };
}

// -------------------------------------------------------------- calificación

/** Ignora los espacios al final de cada línea y las líneas vacías finales. */
const normalizar = (texto) => texto.split('\n').map((l) => l.trimEnd()).join('\n').trimEnd();

export const mismaSalida = (una, otra) => normalizar(una) === normalizar(otra);

const deTipo = (...tipos) => (n) => tipos.includes(n.type);
const conSigno = (signo) => (n) => ['BinaryExpression', 'LogicalExpression', 'UnaryExpression', 'UpdateExpression', 'AssignmentExpression'].includes(n.type) && n.operator === signo;

const PIEZAS = {
  if: deTipo('IfStatement'),
  else: (n) => n.type === 'IfStatement' && Boolean(n.alternate),
  switch: deTipo('SwitchStatement'),
  while: deTipo('WhileStatement', 'DoWhileStatement'),
  for: deTipo('ForStatement', 'ForOfStatement', 'ForInStatement'),
  'for of': deTipo('ForOfStatement'),
  break: deTipo('BreakStatement'),
  continue: deTipo('ContinueStatement'),
  let: (n) => n.type === 'VariableDeclaration' && n.kind === 'let',
  const: (n) => n.type === 'VariableDeclaration' && n.kind === 'const',
  function: deTipo('FunctionDeclaration', 'FunctionExpression'),
  return: deTipo('ReturnStatement'),
  '=>': deTipo('ArrowFunctionExpression'),
  '`': deTipo('TemplateLiteral'), // un texto con comillas invertidas
  '?:': deTipo('ConditionalExpression'),
  '...': deTipo('SpreadElement', 'RestElement'),
  '{}=': deTipo('ObjectPattern', 'ArrayPattern'), // sacar varios datos a la vez
  '[]': (n) => n.type === 'MemberExpression' && n.computed,
};

/** 'console.log' de un console.log(...); null si no se puede escribir así. */
function nombreDe(n) {
  if (n.type === 'Identifier') return n.name;
  if (n.type !== 'MemberExpression' || n.computed) return null;
  const antes = nombreDe(n.object);
  return antes && `${antes}.${n.property.name}`;
}

/** Nombres disponibles en el campo `codigo` de cada revisión. */
export function ayudantes({ codigo, nodos, comentarios }, valor) {
  const cuantos = (pieza) => nodos.filter(PIEZAS[pieza] ?? conSigno(pieza)).length;
  const llamados = nodos.filter((n) => n.type === 'CallExpression').map((n) => n.callee);
  return {
    codigo,
    nodos,
    comentarios,
    valor,
    cuantos,
    usa: (pieza) => cuantos(pieza) > 0,
    llamadas: (nombre) => llamados.filter((c) => nombreDe(c) === nombre).length,
    metodo: (nombre) => llamados.filter((c) => c.type === 'MemberExpression' && c.property.name === nombre).length,
    igual: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  };
}

/** Compara el programa con cada prueba. Devuelve el mismo informe que el de Python. */
export async function calificar(codigo, pruebas, revisiones = []) {
  const informe = { ok: false, error: null, pruebas: [], revisiones: [], aviso: null };
  for (const [i, prueba] of pruebas.entries()) {
    const entrada = prueba.entrada ?? '';
    const r = await ejecutar(codigo, { entrada });
    if (!r.programa) return { ...informe, error: r.error };
    informe.pruebas.push({
      entrada, archivos: {}, quedan: [], esperada: prueba.salida, obtenida: r.salida, error: r.error,
      ok: !r.error && mismaSalida(r.salida, prueba.salida),
    });
    if (i > 0) continue;
    informe.aviso = descuido(r.programa);
    if (!r.error) {
      const nombres = ayudantes(r.programa, r.valor);
      informe.revisiones = revisiones.map((revision) => ({ texto: revision.texto, ok: r.dentro(() => cumple(revision, nombres)) }));
    }
  }
  informe.ok = informe.pruebas.every((p) => p.ok)
    && informe.revisiones.length === revisiones.length && informe.revisiones.every((x) => x.ok);
  return informe;
}
