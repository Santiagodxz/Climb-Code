// El compilador oficial de TypeScript, sobre un solo archivo que vive en la
// memoria: revisa los tipos, dice cuál tiene cada nombre y lo convierte en JavaScript.
const CDN = 'https://cdn.jsdelivr.net/npm/typescript@6.0.3/lib';

async function bajar(nombre) {
  const respuesta = await fetch(`${CDN}/${nombre}`);
  if (!respuesta.ok) throw new Error(`No se encontró ${nombre}`);
  return respuesta.text();
}

export const ts = new Function(`${await bajar('typescript.min.js')}\nreturn ts;`)();

const ARCHIVO = '/tu-codigo.ts';
const MUNDO = '/mundo.d.ts';
const LENGUAJE = 'lib.es2023.d.ts';

// Lo que existe además del lenguaje. Es lo mismo que pone el motor de JavaScript.
const ENTORNO = `
interface Consola {
  log(...datos: unknown[]): void;
  info(...datos: unknown[]): void;
  warn(...datos: unknown[]): void;
  error(...datos: unknown[]): void;
  debug(...datos: unknown[]): void;
  table(...datos: unknown[]): void;
}
declare const console: Consola;
declare function prompt(mensaje?: string): string | null;
declare function alert(mensaje?: unknown): void;
declare function setTimeout<D extends unknown[]>(funcion: (...datos: D) => void, espera?: number, ...datos: D): number;
declare function setInterval<D extends unknown[]>(funcion: (...datos: D) => void, espera?: number, ...datos: D): number;
declare function clearTimeout(cita?: number): void;
declare function clearInterval(cita?: number): void;
declare function structuredClone<T>(dato: T): T;
declare function __aparte(): void;
`;

// Las descripciones del lenguaje: qué funciones tiene un texto, una lista, etcétera.
const suyas = [...ts.libMap].filter(([nombre]) => /^(es(5|20(1[5-9]|2[0-3]))(\.|$)|decorators)/.test(nombre)).map(([, archivo]) => archivo);
const archivos = new Map([[MUNDO, ENTORNO], ...await Promise.all(suyas.map(async (n) => [`/${n}`, await bajar(n)]))]);

const OPCIONES = {
  strict: true,
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleDetection: ts.ModuleDetectionKind.Force, // así los nombres del programa no chocan con los del lenguaje
  lib: [LENGUAJE],
  types: [],
  sourceMap: true,
};

let actual = '';
let version = 0;
const leerArchivo = (nombre) => (nombre === ARCHIVO ? actual : archivos.get(nombre));

// Recuerda lo que ya revisó: solo la primera vez se demora.
const servicio = ts.createLanguageService({
  getCompilationSettings: () => OPCIONES,
  getScriptFileNames: () => [MUNDO, ARCHIVO],
  getScriptVersion: (nombre) => (nombre === ARCHIVO ? String(version) : '1'),
  getScriptSnapshot: (nombre) => {
    const texto = leerArchivo(nombre);
    return texto === undefined ? undefined : ts.ScriptSnapshot.fromString(texto);
  },
  getCurrentDirectory: () => '/',
  getDefaultLibFileName: () => `/${LENGUAJE}`,
  fileExists: (nombre) => leerArchivo(nombre) !== undefined,
  readFile: leerArchivo,
});

function abrir(codigo) {
  if (codigo === actual && version) return;
  actual = codigo;
  version++;
}

/**
 * Revisa un programa sin ejecutarlo. `problemas` son los errores que encontró
 * TypeScript, en orden. `archivo` es el programa ya leído, y `tipos`, quien sabe de tipos.
 */
export function revisar(codigo) {
  abrir(codigo);
  const escritos = servicio.getSyntacticDiagnostics(ARCHIVO);
  // Si está mal escrito, lo que diga sobre los tipos no es de fiar.
  const problemas = escritos.length ? escritos : servicio.getSemanticDiagnostics(ARCHIVO);
  const programa = servicio.getProgram();
  return { problemas: [...problemas].sort((a, b) => a.start - b.start), archivo: programa.getSourceFile(ARCHIVO), tipos: programa.getTypeChecker() };
}

/** Convierte el programa en JavaScript. `lineaReal` dice de qué línea del original viene cada una. */
export function convertir(codigo) {
  abrir(codigo);
  const { outputFiles } = servicio.getEmitOutput(ARCHIVO);
  const salida = (fin) => outputFiles.find((a) => a.name.endsWith(fin)).text;
  const lineas = leerMapa(JSON.parse(salida('.map')).mappings);
  return {
    js: salida('.js').replace(/^export \{\};$/m, '').replace(/^\/\/# sourceMappingURL=.*$/m, ''),
    lineaReal: (n) => (n === null ? null : lineas[Math.min(n, lineas.length) - 1]),
  };
}

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Para cada línea del JavaScript, la línea del original (ver «source map» en internet). */
function leerMapa(texto) {
  let linea = 0;
  let ultima = 1;
  return texto.split(';').map((renglon) => {
    let primera = null;
    for (const tramo of renglon.split(',').filter(Boolean)) {
      const numeros = [];
      let valor = 0;
      let lugar = 0;
      for (const letra of tramo) {
        const n = LETRAS.indexOf(letra);
        valor += (n & 31) << lugar;
        lugar += 5;
        if (n & 32) continue;
        numeros.push(valor & 1 ? -(valor >> 1) : valor >> 1);
        valor = 0;
        lugar = 0;
      }
      if (numeros.length < 3) continue;
      linea += numeros[2];
      primera ??= linea + 1;
    }
    ultima = primera ?? ultima;
    return ultima;
  });
}

const DE_NOMBRES = { parameter: 'parámetro', property: 'propiedad', method: 'método', getter: 'propiedad', setter: 'propiedad', 'local var': 'variable', 'local function': 'función', 'type parameter': 'tipo variable', 'enum member': 'valor', index: 'por posición', alias: 'nombre' };

/** Lo que sabe TypeScript del nombre que está en una posición, o null si ahí no hay ninguno. */
export function nombreEn(codigo, posicion) {
  abrir(codigo);
  const dato = servicio.getQuickInfoAtPosition(ARCHIVO, posicion);
  if (!dato) return null;
  const texto = ts.displayPartsToString(dato.displayParts).replace(/^\(([\w ]+)\)/, (todo, que) => (DE_NOMBRES[que] ? `(${DE_NOMBRES[que]})` : todo));
  const { textSpan: { start, length } } = dato;
  return /__aparte/.test(texto) ? null : { texto, desde: start, hasta: start + length };
}

/** El tipo de un nombre la última vez que aparece en el programa, o en una línea. */
export function tipoDe(codigo, nombre, linea = null) {
  const { archivo, tipos } = revisar(codigo);
  const hallados = [];
  const mirar = (n) => {
    if (ts.isIdentifier(n) && n.text === nombre && (!linea || archivo.getLineAndCharacterOfPosition(n.getStart()).line === linea - 1)) hallados.push(n);
    ts.forEachChild(n, mirar);
  };
  mirar(archivo);
  const esDeclarado = (n) => !linea && ts.isTypeAliasDeclaration(n.parent) && n.parent.name === n;
  // En `p.turno` se nombra una propiedad, y no la variable `turno`.
  const esPropiedad = (n) => n.parent.name === n && [ts.isPropertyAccessExpression, ts.isPropertyAssignment, ts.isPropertySignature].some((es) => es(n.parent));
  const elegido = hallados.find(esDeclarado) ?? hallados.findLast((n) => !esPropiedad(n)) ?? hallados.at(-1);
  if (!elegido) return null;
  const { NoTruncation, InTypeAlias } = ts.TypeFormatFlags;
  return tipos.typeToString(tipos.getTypeAtLocation(elegido), undefined, NoTruncation | (esDeclarado(elegido) ? InTypeAlias : 0));
}
