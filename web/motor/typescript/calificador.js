// Ejecuta y califica programas de TypeScript. Primero se revisan los tipos; si
// están bien, el programa se convierte y lo ejecuta el motor de JavaScript.
import { cumple } from '../comun.js';
import { ayudantes as deJavaScript, ejecutar as ejecutarJS, mismaSalida } from '../javascript/calificador.js';
import { descuido } from '../javascript/errores.js';
import { convertir, nombreEn, revisar, tipoDe, ts } from './compilador.js';
import { describirProblemas } from './errores.js';

/** Los errores de un programa, sin ejecutarlo. */
export const problemasDe = (codigo) => describirProblemas(revisar(codigo));

/** El primer error, con los demás en `otros`. */
const juntar = ([primero, ...otros]) => (primero ? { ...primero, otros } : null);

/**
 * Ejecuta un programa. `error` puede ser de tipos, y entonces no se ejecutó
 * nada, o de JavaScript, si falló mientras corría.
 */
export async function ejecutar(codigo, opciones = {}) {
  const error = juntar(problemasDe(codigo));
  if (error) return { salida: '', luego: '', error, valor: () => undefined, programa: null };
  const { js, lineaReal } = convertir(codigo);
  const r = await ejecutarJS(js, { ...opciones, lineaReal });
  return { ...r, error: r.error && { ...r.error, de: 'JavaScript' } };
}

/** Lo mismo, contado para la página: con un aviso si hay un descuido que no da error. */
export async function correr(codigo, opciones) {
  const { salida, error, programa } = await ejecutar(codigo, opciones);
  return { salida, error, archivos: {}, aviso: programa && descuido(programa) };
}

// -------------------------------------------------------------- calificación

const SIN_NOMBRE = [2304, 2552, 2693, 2749].map((n) => `TS${n}`);

/** El programa con algo más al final, aparte: así lo que se agrega no choca con sus nombres. */
function conUso(codigo, uso) {
  const antes = `${codigo.trimEnd()}\n;__aparte();\n{\n`;
  const completo = `${antes}${uso.trimEnd()}\n}`;
  return { completo, problemas: () => problemasDe(completo).filter((p) => p.desde >= antes.length) };
}

/** ¿TypeScript deja escribir eso después del programa? */
export const acepta = (codigo, uso) => conUso(codigo, uso).problemas().length === 0;

/**
 * Una prueba puede comparar lo que muestra el programa (`salida`), usarlo
 * después de otra forma (`despues`, con su propia `salida` o sin ella) o
 * escribir algo que TypeScript no debe aceptar (`rechaza`).
 */
async function probar(codigo, { texto, entrada = '', salida, despues, rechaza }) {
  const informe = { texto, entrada, archivos: {}, quedan: [], esperada: salida ?? '', obtenida: '', error: null, uso: rechaza ?? despues };
  if (rechaza) {
    const [problema] = conUso(codigo, rechaza).problemas();
    // Si ni siquiera existe lo que se usa, o está mal escrito, el rechazo no prueba nada.
    const falta = problema && (SIN_NOMBRE.includes(problema.codigo) || problema.tipo !== 'Error de tipos');
    return { ...informe, debe: 'rechazar', acepta: !problema, motivo: problema?.explicacion, ok: Boolean(problema) && !falta };
  }
  if (!despues) {
    const r = await ejecutar(codigo, { entrada });
    return { ...informe, r, obtenida: r.salida, error: r.error, ok: !r.error && mismaSalida(r.salida, salida) };
  }
  const { completo, problemas } = conUso(codigo, despues);
  const [problema] = problemas();
  if (problema) return { ...informe, esperada: '', debe: 'aceptar', acepta: false, motivo: problema.explicacion, ok: false };
  const { js, lineaReal } = convertir(completo);
  const r = await ejecutarJS(js, { entrada, lineaReal });
  const error = r.error && { ...r.error, de: 'JavaScript', linea: r.error.linea <= codigo.trimEnd().split('\n').length ? r.error.linea : null };
  return { ...informe, debe: 'aceptar', acepta: true, obtenida: salida === undefined ? '' : r.luego, error, ok: !error && (salida === undefined || mismaSalida(r.luego, salida)) };
}

const { SyntaxKind: S } = ts;
const conModificador = (clase) => (n) => ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === clase);
const deClase = (...clases) => (n) => clases.includes(n.kind);

/** Lo que solo existe en TypeScript. Lo demás se busca en el JavaScript. */
const PIEZAS = {
  interface: deClase(S.InterfaceDeclaration),
  type: deClase(S.TypeAliasDeclaration),
  enum: deClase(S.EnumDeclaration),
  any: deClase(S.AnyKeyword),
  unknown: deClase(S.UnknownKeyword),
  never: deClase(S.NeverKeyword),
  void: deClase(S.VoidKeyword),
  as: (n) => ts.isAsExpression(n) && !ts.isConstTypeReference(n.type),
  'as const': (n) => ts.isAsExpression(n) && ts.isConstTypeReference(n.type),
  satisfies: deClase(S.SatisfiesExpression),
  '!': deClase(S.NonNullExpression),
  '|': deClase(S.UnionType),
  '&': deClase(S.IntersectionType),
  '?': (n) => Boolean((ts.isPropertySignature(n) || ts.isParameter(n) || ts.isPropertyDeclaration(n) || ts.isMethodSignature(n)) && n.questionToken),
  '<T>': deClase(S.TypeParameter),
  keyof: (n) => ts.isTypeOperatorNode(n) && n.operator === S.KeyOfKeyword,
  'typeof tipo': deClase(S.TypeQuery),
  is: deClase(S.TypePredicate),
  '[]=': deClase(S.TupleType),
  class: deClase(S.ClassDeclaration, S.ClassExpression),
  extends: (n) => ts.isHeritageClause(n) && n.token === S.ExtendsKeyword,
  implements: (n) => ts.isHeritageClause(n) && n.token === S.ImplementsKeyword,
  private: conModificador(S.PrivateKeyword),
  protected: conModificador(S.ProtectedKeyword),
  abstract: conModificador(S.AbstractKeyword),
  static: conModificador(S.StaticKeyword),
  readonly: (n) => conModificador(S.ReadonlyKeyword)(n) || (ts.isTypeOperatorNode(n) && n.operator === S.ReadonlyKeyword),
  async: conModificador(S.AsyncKeyword),
  await: deClase(S.AwaitExpression),
  'throw': deClase(S.ThrowStatement),
  'try': deClase(S.TryStatement),
  in: (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === S.InKeyword,
  instanceof: (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === S.InstanceOfKeyword,
  '?.': (n) => Boolean(n.questionDotToken),
};

/** Nombres disponibles en el campo `codigo` de cada revisión: los de JavaScript y los de los tipos. */
export function ayudantes(codigo, { programa, valor }) {
  const suyos = deJavaScript(programa, valor);
  const { archivo } = revisar(codigo);
  const piezas = [];
  const mirar = (n) => { piezas.push(n); ts.forEachChild(n, mirar); };
  mirar(archivo);
  const cuantos = (pieza) => (Object.hasOwn(PIEZAS, pieza) ? piezas.filter(PIEZAS[pieza]).length : suyos.cuantos(pieza));
  /** El tipo escrito junto a un nombre. En una función, el de lo que entrega. */
  const anotado = (nombre) => {
    const n = piezas.find((x) => x.name?.text === nombre && (ts.isVariableDeclaration(x) || ts.isParameter(x) || ts.isFunctionDeclaration(x) || ts.isMethodDeclaration(x) || ts.isPropertyDeclaration(x) || ts.isPropertySignature(x)));
    const flecha = n?.initializer && ts.isArrowFunction(n.initializer) ? n.initializer : null;
    return (n?.type ?? flecha?.type)?.getText(archivo) ?? null;
  };
  return {
    ...suyos,
    codigo,
    piezas,
    cuantos,
    usa: (pieza) => cuantos(pieza) > 0,
    /** Está ese tipo escrito, tal cual: hayTipo('Record<string, number>'). */
    hayTipo: (texto) => piezas.some((n) => ts.isTypeNode(n) && sinEspacios(n.getText(archivo)) === sinEspacios(texto)),
    anotado,
    tipo: (nombre) => tipoDe(codigo, nombre),
  };
}

const sinEspacios = (t) => t.replace(/\s+/g, '');

/** Compara el programa con cada prueba. Devuelve un informe como el de JavaScript. */
export async function calificar(codigo, pruebas, revisiones = []) {
  const informe = { ok: false, error: juntar(problemasDe(codigo)), pruebas: [], revisiones: [], aviso: null };
  if (informe.error) return informe;
  for (const prueba of pruebas) {
    const { r, ...suyo } = await probar(codigo, prueba);
    informe.pruebas.push(suyo);
  }
  const r = await ejecutar(codigo, { entrada: pruebas[0].entrada ?? '' });
  if (!r.programa) return { ...informe, error: r.error, pruebas: [] };
  informe.aviso = descuido(r.programa);
  if (!r.error) {
    const nombres = ayudantes(codigo, r);
    informe.revisiones = revisiones.map((revision) => ({ texto: revision.texto, ok: r.dentro(() => cumple(revision, nombres)) }));
  }
  informe.ok = informe.pruebas.every((p) => p.ok)
    && informe.revisiones.length === revisiones.length && informe.revisiones.every((x) => x.ok);
  return informe;
}

export { mismaSalida, nombreEn, tipoDe };
