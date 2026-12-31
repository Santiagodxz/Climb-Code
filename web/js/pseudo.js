// El pseudocódigo en la página: sus colores y su estructura, para dibujarlo como diagrama.

const sinTildes = (texto) => texto.normalize('NFD').replace(/[\u0300-\u0302\u0304-\u036f]/g, '').normalize('NFC').toLowerCase();

const PALABRAS = new Set(['algoritmo', 'finalgoritmo', 'proceso', 'finproceso', 'leer', 'escribir', 'sin', 'saltar', 'si', 'entonces', 'sino', 'finsi', 'mientras', 'hacer', 'finmientras',
  'repetir', 'hasta', 'que', 'para', 'con', 'paso', 'finpara', 'segun', 'de', 'otro', 'modo', 'finsegun', 'funcion', 'finfuncion', 'definir', 'como']);
const OPERADORES = new Set(['y', 'o', 'no', 'mod']);

globalThis.CodeMirror?.defineMode('pseudo', (config) => ({
  startState: () => ({ hondo: 0 }),
  token(flujo, estado) {
    if (flujo.sol()) estado.hondo = flujo.indentation() / config.indentUnit;
    if (flujo.eatSpace()) return null;
    if (flujo.match('//')) { flujo.skipToEnd(); return 'comment'; }
    if (flujo.match(/^(?:"[^"]*"?|'[^']*'?)/)) return 'string';
    if (flujo.match(/^\d+(?:\.\d+)?/)) return 'number';
    if (flujo.match(/^[\p{L}_][\p{L}\p{N}_]*/u)) {
      const palabra = sinTildes(flujo.current());
      if (PALABRAS.has(palabra) || OPERADORES.has(palabra)) return 'keyword';
      return palabra === 'verdadero' || palabra === 'falso' ? 'atom' : 'variable';
    }
    flujo.next();
    return 'operator';
  },
  lineComment: '//',
}));

// ------------------------------------------------------------- estructura

const sinComentario = (linea) => linea.replace(/("[^"]*"|'[^']*')|\/\/.*/g, (_, texto) => texto ?? '').trim().replace(/;$/, '');

/** `Para i <- 1 Hasta n` es un dato que empieza, una pregunta y un paso: así se dibuja. */
function partesDelPara(linea) {
  const [, variable, desde, hasta, paso = '1'] = linea.match(/^para\s+([\p{L}\w]+)\s*(?:<-|←|=)\s*(.+?)\s+hasta\s+(.+?)(?:\s+con\s+paso\s+(.+?))?\s+hacer$/iu);
  const baja = paso.startsWith('-');
  return { inicio: `${variable} <- ${desde}`, pregunta: `${variable} ${baja ? '>=' : '<='} ${hasta}`, avance: `${variable} <- ${variable} ${baja ? '-' : '+'} ${paso.replace(/^-\s*/, '')}` };
}

/**
 * Las instrucciones de un pseudocódigo, unas dentro de otras. El revisor ya
 * comprobó que esté bien escrito, así que aquí no se buscan errores.
 */
export function leerPseudo(codigo) {
  const raiz = [];
  const abiertos = [{ lista: raiz }];
  const poner = (nodo) => { abiertos.at(-1).lista.push(nodo); return nodo; };
  codigo.split('\n').forEach((original, i) => {
    const texto = sinComentario(original);
    const plano = sinTildes(texto);
    const linea = i + 1;
    if (!texto || /^(algoritmo|proceso|definir)\b/.test(plano) || /^fin\s*(algoritmo|proceso)$/.test(plano)) return;
    const entre = (antes, despues) => texto.slice(antes, texto.length - despues).trim();
    if (/^si\b/.test(plano)) {
      const nodo = poner({ tipo: 'si', texto: entre(2, 8), linea, si: [], no: [] });
      abiertos.push({ lista: nodo.si, nodo });
    } else if (plano === 'sino') abiertos.at(-1).lista = abiertos.at(-1).nodo.no;
    else if (/^mientras\b/.test(plano)) {
      const nodo = poner({ tipo: 'mientras', texto: entre(8, 5), linea, cuerpo: [] });
      abiertos.push({ lista: nodo.cuerpo });
    } else if (/^para\b/.test(plano)) {
      const { inicio, pregunta, avance } = partesDelPara(texto);
      poner({ tipo: 'proceso', texto: inicio, linea });
      const nodo = poner({ tipo: 'mientras', texto: pregunta, linea, cuerpo: [] });
      abiertos.push({ lista: nodo.cuerpo, alCerrar: () => nodo.cuerpo.push({ tipo: 'proceso', texto: avance, linea }) });
    } else if (plano === 'repetir') {
      const nodo = poner({ tipo: 'repetir', linea, cuerpo: [] });
      abiertos.push({ lista: nodo.cuerpo, nodo });
    } else if (/^hasta\s+que\b/.test(plano)) Object.assign(abiertos.pop().nodo, { texto: texto.replace(/^hasta\s+que\s*/i, ''), linea });
    else if (/^fin/.test(plano)) abiertos.pop().alCerrar?.();
    else poner({ tipo: /^(leer|escribir)\b/.test(plano) ? 'datos' : 'proceso', texto, linea });
  });
  return raiz;
}
