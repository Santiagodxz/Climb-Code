// Cómo se ve cada dato en la consola. Sigue el estilo de los navegadores.

/** El texto que muestra console.log(...datos). */
export const linea = (datos) => datos.map((d) => (typeof d === 'string' ? d : ver(d))).join(' ');

const MAX_NIVEL = 4;

/** Un dato por dentro: los textos llevan comillas, para distinguirlos de los números. */
export function ver(dato, nivel = 0, padres = []) {
  if (typeof dato === 'string') return entreComillas(dato);
  if (typeof dato === 'bigint') return `${dato}n`;
  if (typeof dato === 'function') return verFuncion(dato);
  if (Object.is(dato, -0)) return '-0';
  if (dato === null || typeof dato !== 'object') return String(dato);
  if (dato instanceof Error) return `${dato.name}: ${dato.message}`;
  if (dato instanceof Date || dato instanceof RegExp) return String(dato);
  if (dato instanceof Promise) return 'Promise';
  if (globalThis.Element && dato instanceof Element) return dato.cloneNode(false).outerHTML.replace(/<\/[^>]+>$/, '');
  if (globalThis.NodeList && dato instanceof NodeList) return `NodeList(${dato.length}) ${ver([...dato], nivel, padres)}`;
  if (padres.includes(dato)) return '[Circular]';

  const lista = Array.isArray(dato);
  if (nivel >= MAX_NIVEL) return lista ? '[…]' : '{…}';
  const dentro = (d) => ver(d, nivel + 1, [...padres, dato]);
  if (lista) return `[${Array.from(dato, dentro).join(', ')}]`;
  if (dato instanceof Map) return `Map(${dato.size}) {${[...dato].map(([k, v]) => `${dentro(k)} => ${dentro(v)}`).join(', ')}}`;
  if (dato instanceof Set) return `Set(${dato.size}) {${[...dato].map(dentro).join(', ')}}`;

  const clase = Object.getPrototypeOf(dato)?.constructor?.name;
  const campos = Object.entries(dato).map(([k, v]) => `${/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k) ? k : entreComillas(k)}: ${dentro(v)}`);
  return `${clase && clase !== 'Object' ? `${clase} ` : ''}{${campos.join(', ')}}`;
}

function verFuncion(f) {
  const esClase = /^class\b/.test(Function.prototype.toString.call(f));
  return esClase ? `class ${f.name}` : `ƒ ${f.name}()`;
}

function entreComillas(texto) {
  const comilla = texto.includes("'") && !texto.includes('"') ? '"' : "'";
  const limpio = texto.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
  return comilla + (comilla === "'" ? limpio.replace(/'/g, "\\'") : limpio) + comilla;
}
