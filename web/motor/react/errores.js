// Explica en español lo que dicen React y el compilador de JSX.
import { parecido } from '../comun.js';
import { explicarSintaxis, nombresCreados } from '../javascript/errores.js';
import { piezasDe } from './compilar.js';

// ------------------------------------------------------ antes de ejecutarse

const VACIAS = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'];

/**
 * La primera etiqueta que no se cierra bien, o null: { abierta, linea, cierre, donde }.
 * `cierre` es la que se cierra en su lugar, si la hay. Se cuentan aparte porque el
 * compilador, al perderse entre ellas, se queja de algo que viene mucho después.
 */
function sinCerrar(codigo) {
  const pila = [];
  let actual = null; // la etiqueta que se está leyendo: { nombre, linea, cierra, sola }
  try {
    for (const { type: { label }, value, loc } of piezasDe(codigo, { ecmaVersion: 'latest', locations: true })) {
      if (label === 'jsxTagStart') actual = { nombre: '', linea: loc.start.line, cierra: false, sola: false, empieza: true };
      else if (!actual) continue;
      else if (label === 'jsxTagEnd') {
        if (actual.cierra) {
          const abierta = pila.pop();
          if (!abierta) return null;
          if (abierta.nombre !== actual.nombre) return { abierta: abierta.nombre, linea: abierta.linea, cierre: actual.nombre, donde: actual.linea };
        } else if (!actual.sola) pila.push(actual);
        actual = null;
      } else if (label === '/') { if (actual.empieza) actual.cierra = true; else actual.sola = true; } else {
        if (actual.empieza && label === 'jsxName') actual.nombre = value;
        else if (label === '.' && !actual.espacio) { actual.nombre += '.'; continue; } else if (actual.nombre.endsWith('.')) actual.nombre += value;
        actual.empieza = false;
      }
    }
  } catch (e) {
    // Desde aquí ya no se entiende. Si más adelante sí se cierra, lo que estorba es otra cosa.
    if (pila.length && codigo.slice(e.pos).includes(`</${pila.at(-1).nombre}>`)) return null;
  }
  const ultima = pila.at(-1);
  return ultima ? { abierta: ultima.nombre, linea: ultima.linea, cierre: null, donde: ultima.linea } : null;
}

/** Lo que es propio de JSX. Devuelve null si el error es de JavaScript a secas. */
function deJsx(mensaje, codigo, donde, renglon) {
  const resto = codigo.slice(donde);
  const antes = codigo.slice(0, donde);
  if (/<!--/.test(renglon)) return 'Los comentarios de HTML no sirven en JSX. Aquí se escriben `{/* así */}`.';
  if (/Adjacent JSX elements/.test(mensaje)) return 'Un componente devuelve un solo elemento, y aquí hay varios seguidos. Envuélvelos en otro, o en un fragmento: `<>` al comienzo y `</>` al final.';
  const suelto = mensaje.match(/Unexpected token `([>}])`/)?.[1];
  if (suelto) return `En el texto de una etiqueta no puede ir un \`${suelto}\` suelto. ¿Sobra, o falta algo antes? Si quieres mostrarlo, va como texto: \`{'${suelto}'}\`.`;
  if (/non-empty expression/.test(mensaje)) return 'Entre esas llaves falta un dato.';
  if (/JSX value should be either/.test(mensaje)) return 'Después del `=` va un texto entre comillas o un dato entre llaves: `km={5}`.';
  if (/style=\{\s*['"\w-]+\s*:/.test(renglon)) return '`style` recibe un objeto, así que lleva dos pares de llaves: `style={{ color: \'green\' }}`.';
  const instruccion = resto.match(/^(if|for|while|switch|const|let|return)\b/)?.[1];
  if (instruccion && /\{\s*$/.test(antes) && /<[\w>]/.test(antes)) {
    return `Entre las llaves de JSX va un dato, no una instrucción como \`${instruccion}\`. ${{ if: 'Para escoger se usa `condición ? esto : aquello`.', for: 'Para repetir se usa `map`.' }[instruccion] ?? 'Hazlo antes del `return`.'}`;
  }
  if (/export\s+default\s+(const|let|var)\b/.test(renglon)) return '`export default` no va junto a `const`. Usa `export default function Nombre() {`.';
  if (/'import' and 'export'/.test(mensaje)) return 'Los `import` y los `export` van fuera de las funciones, al comienzo o al final del archivo. ¿Falta cerrar una llave antes?';
  if (/^,/.test(resto) && /<[\w.]+(\s[^<>]*)?$/.test(antes)) return 'Entre los atributos de una etiqueta no van comas, solo espacios.';
  if (/^\}/.test(resto)) {
    const adentro = antes.slice(antes.lastIndexOf('{') + 1);
    if (/\?(?![.?])[^:]*$/.test(adentro)) return 'A la pregunta con `?` le falta la otra parte. Si no quieres mostrar nada, escribe `: null`.';
  }
  const repetido = mensaje.match(/Identifier '(.+?)' has already been declared/)?.[1];
  if (repetido && new RegExp(`import[^;]*\\b${repetido}\\b`).test(codigo)) return `\`${repetido}\` ya llega con un \`import\`. No hace falta crearlo otra vez, o cámbiale el nombre a uno de los dos.`;
  return null;
}

export function describirSintaxisJsx(e, codigo) {
  const suelta = /closing tag|Unterminated JSX contents|Unexpected token `[>}]`/.test(e.message) && sinCerrar(codigo);
  if (suelta) {
    const { abierta, linea, cierre, donde } = suelta;
    return {
      tipo: 'SyntaxError', linea: donde, de: 'El compilador',
      detalle: cierre === null ? 'Unterminated JSX contents.' : `Expected corresponding JSX closing tag for <${abierta}>.`,
      explicacion: VACIAS.includes(abierta) ? `En JSX todas las etiquetas se cierran, también las que van solas: \`<${abierta} />\`.`
        : cierre === null ? `La etiqueta \`<${abierta}>\` se abre aquí y nunca se cierra. Falta \`</${abierta}>\`.`
          : `Aquí se cierra \`</${cierre}>\`, pero antes falta cerrar \`<${abierta}>\`, de la línea ${linea}.`,
    };
  }
  const detalle = String(e.message).replace(/ \(\d+:\d+\)$/, '');
  const linea = Math.min(e.loc?.line ?? 1, codigo.trimEnd().split('\n').length);
  const renglon = codigo.split('\n')[(e.loc?.line ?? 1) - 1] ?? '';
  return {
    tipo: 'SyntaxError', linea, detalle, de: 'El compilador',
    explicacion: deJsx(detalle, codigo, e.pos ?? codigo.length, renglon) ?? explicarSintaxis(e, codigo, piezasDe),
  };
}

// ------------------------------------------------------- mientras se ejecuta

export const DE_REACT = ['useState', 'useEffect', 'useRef', 'useReducer', 'useContext', 'createContext', 'useMemo', 'useCallback', 'useId', 'memo', 'lazy',
  'Suspense', 'Fragment', 'Component', 'use', 'useActionState', 'useOptimistic', 'useTransition', 'useDeferredValue', 'useLayoutEffect', 'StrictMode'];
// Estos existen, pero nadie los busca por error.
export const OTROS_DE_REACT = ['Activity', 'Children', 'Profiler', 'PureComponent', 'act', 'cache', 'cacheSignal', 'captureOwnerStack', 'cloneElement', 'createElement', 'createRef', 'forwardRef',
  'isValidElement', 'startTransition', 'useDebugValue', 'useEffectEvent', 'useImperativeHandle', 'useInsertionEffect', 'useSyncExternalStore', 'version'];

const OTROS_HOOKS = 'Un componente debe usar los mismos hooks, en el mismo orden, cada vez que se dibuja. ¿Alguno está dentro de un `if` o después de un `return`?';
const FUERA = 'Los hooks, como `useState`, solo se llaman dentro de un componente o de otro hook, al comienzo.';
const SIN_PARAR = 'Un efecto cambia el estado, ese cambio lo ejecuta otra vez, y así sin parar. Revisa su lista de dependencias.';

const primera = (claves) => claves.split(',')[0].trim();

// Lo que dice React, y JavaScript cuando el problema viene de usar mal React.
const ERRORES = [
  [/^Objects are not valid as a React child \(found: object with keys \{(.*?)\}\)/, (claves) => `Un objeto no se puede mostrar entero. Escoge cuál de sus datos va ahí${claves ? `, como \`.${primera(claves)}\`` : ''}. ¿O sobra un par de llaves?`],
  [/^Objects are not valid as a React child \(found: \[object Date\]/, 'Una fecha no se puede mostrar así. Conviértela en texto, por ejemplo con `.toLocaleDateString()`.'],
  [/^Objects are not valid as a React child \(found: \[object Promise\]/, 'Esto es una promesa: los datos todavía no han llegado. Guárdalos en el estado cuando lleguen.'],
  [/^Objects are not valid as a React child/, 'Un objeto no se puede mostrar entero. Escoge cuál de sus datos va ahí.'],
  [/^Element type is invalid/, 'Aquí se usa como componente algo que no lo es. Revisa de dónde sale ese nombre.'],
  [/^Too many re-renders/, 'El componente se dibuja, cambia el estado, se vuelve a dibujar y no para. ¿Llamas a la función que cambia el estado mientras se dibuja? En un evento va sin llamarla: `onClick={() => ...}`.'],
  [/^Maximum update depth exceeded/, SIN_PARAR],
  [/^Rendered (more|fewer) hooks/, OTROS_HOOKS],
  [/^(Invalid hook call|Cannot read properties of null \(reading 'use[A-Z]\w*'\))/, FUERA],
  [/^The `style` prop expects/, '`style` recibe un objeto y no un texto: `style={{ color: \'green\' }}`.'],
  [/^(\S+) is a (?:self-closing|void) element tag|^`?(\w+)`? is a void element/, (una, otra) => `\`<${una ?? otra}>\` no lleva nada adentro: se escribe \`<${una ?? otra} />\`.`],
  [/^Cannot assign to read only property '(.+?)'|^Cannot add property (\w+), object is not extensible/, (una, otra) => `Las props son de quien las envía, y no se pueden cambiar: \`${una ?? otra}\` es de solo lectura. Si el dato cambia, va en el estado.`],
  [/^Expected `(.+?)` listener to be a function, instead got a value of `(.+?)`/, (evento) => `\`${evento}\` recibe una función, y aquí recibe otra cosa. Se escribe \`${evento}={() => ...}\`.`],
  [/^Cannot read properties of (?:null|undefined) \(reading '(map|filter|length)'\)/, (que) => `Aquí no hay ninguna lista: vale \`null\` o \`undefined\`, así que no tiene \`${que}\`. Si llega de afuera, empieza el estado con \`[]\` o revisa que ya haya llegado.`],
  [/\.(map|filter|find|some|every|reduce|toSorted) is not a function/, (que) => `Solo las listas tienen \`${que}\`, y este dato no es una lista.`],
  [/^Context can only be read|^Do not call Hooks/, FUERA],
  [/\.json is not a function/, '`json()` la tiene la respuesta que llega del servidor. ¿Falta un `await` antes de `fetch(...)`?'],
  [/is not valid JSON|Unexpected end of JSON input/, 'Ese texto no está escrito como JSON, así que no se puede convertir en datos. ¿Respondió otra cosa el servidor?'],
  [/^Failed to fetch|NetworkError|Load failed/, 'No se pudo llegar al servidor, y ningún `catch` atrapó el problema.'],
];

const reconocer = (tabla, texto) => {
  for (const [patron, respuesta] of tabla) {
    const m = texto.match(patron);
    if (m) return typeof respuesta === 'function' ? respuesta(...m.slice(1)) : respuesta;
  }
  return null;
};

const recibeDe = (nodos) => nodos.filter((n) => /Function/.test(n.type) && n.params[0]?.type === 'ObjectPattern')
  .flatMap((n) => n.params[0].properties.map((p) => p.key?.name).filter(Boolean));

/** `nodos` son los del archivo donde pasó; `archivos`, los nombres de todos; `linea`, dónde. */
export function deReact(detalle, linea, nodos, archivos) {
  const falta = detalle.match(/^(\S+) is not defined/)?.[1];
  if (falta) {
    if (falta === 'React') return 'Falta traer React. Lo más corto es traer solo lo que usas: `import { useState } from \'react\';`, y escribir `useState` sin `React.`';
    const suyo = DE_REACT.find((x) => x === falta) ?? (/^use|^create/.test(falta) ? parecido(falta, DE_REACT) : null);
    if (suyo) return `Falta traer \`${suyo}\` al comienzo del archivo: \`import { ${suyo} } from 'react';\`.`;
    const archivo = archivos.find((a) => a.replace(/\.jsx?$/, '') === falta);
    if (/^[A-Z]/.test(falta) && !archivo && nodos.some((n) => n.type === 'JSXIdentifier' && n.name === falta)) {
      const similar = parecido(falta, nombresCreados(nodos).filter((x) => /^[A-Z]/.test(x)));
      return `No existe el componente \`${falta}\`.${similar ? ` ¿Querías escribir \`${similar}\`?` : ' Créalo en este archivo, o tráelo con un `import`.'}`;
    }
    if (archivo) return `Falta traer \`${falta}\` al comienzo del archivo: \`import ${falta} from './${archivo}';\`.`;
  }
  if (/Assignment to constant variable/.test(detalle)) {
    const estado = nodos.filter((n) => n.type === 'VariableDeclarator' && n.id.type === 'ArrayPattern' && /^use(State|Reducer)$/.test(n.init?.callee?.name));
    const cambiada = nodos.find((n) => n.loc.start.line === linea && ['AssignmentExpression', 'UpdateExpression'].includes(n.type));
    const suya = estado.find((n) => n.id.elements[0]?.name === (cambiada?.left ?? cambiada?.argument)?.name);
    if (suya) return `El estado no se cambia con \`=\` ni con \`++\`: React no se enteraría. Usa su función, \`${suya.id.elements[1]?.name ?? 'set...'}(...)\`.`;
  }
  const llamada = detalle.match(/^(\w+) is not a function/)?.[1];
  if (llamada && recibeDe(nodos).includes(llamada)) return `\`${llamada}\` es una prop, y llegó sin ninguna función. Revisa que quien usa este componente se la pase, con el mismo nombre.`;
  return reconocer(ERRORES, detalle);
}

/** Si el mensaje lo escribió React y no el navegador. */
export const loDiceReact = (detalle) => /^(Objects are not valid|Element type|Too many re-renders|Maximum update|Rendered|Invalid hook|The `style`|Expected `on|\S+ is a (void|self))/.test(detalle);

// ------------------------------------------------------------------- avisos

// React sigue adelante, pero algo anda mal o puede fallar después.
const AVISOS = [
  [/^Each child in a list should have a unique "key"/, 'A cada elemento de esta lista le falta una `key` propia, como `key={x.id}`. Con ella React sabe cuál es cuál cuando la lista cambia.'],
  [/^Encountered two children with the same key, `(.+?)`/, (key) => `Dos elementos de la lista tienen la misma \`key\`: \`${key.replace(/^\.\$/, '')}\`. Cada uno necesita la suya.`],
  [/^You provided a `(\w+)` prop to a form field without an `onChange`/, (prop) => `Este campo tiene \`${prop}\` y no tiene \`onChange\`: nadie podrá cambiarlo.`],
  [/^A component is changing an uncontrolled input to be controlled/, 'El `value` de este campo empezó sin dato y después tuvo uno. Empieza el estado con un texto vacío: `\'\'`.'],
  [/^A component is changing a controlled input to be uncontrolled/, 'El `value` de este campo tenía un dato y pasó a `undefined`. ¿Se perdió una parte del estado al cambiarlo?'],
  [/^`value` prop on `(\w+)` should not be null/, 'Este campo recibe `null` en `value`. Para dejarlo vacío se usa un texto vacío: `\'\'`.'],
  [/^Invalid (?:DOM|event handler) property `(.+?)`\. Did you mean `(.+?)`/, (mal, bien) => `En JSX se escribe \`${bien}\`, no \`${mal}\`.`],
  [/^Unknown event handler property `(.+?)`/, (evento) => `Las etiquetas no tienen ningún evento llamado \`${evento}\`. Si es una prop de un componente tuyo, revisa que el componente no se la pase entera a la etiqueta.`],
  [/^React does not recognize the `(.+?)` prop on a DOM element/, (prop) => `\`${prop}\` no es un atributo de HTML, y se lo estás dando a una etiqueta. ¿Era para un componente?`],
  [/^Received `(.+?)` for a non-boolean attribute `(.+?)`/, (valor, atributo) => `\`${atributo}\` espera un texto y recibe \`${valor}\`.`],
  [/^<(.+?) \/> is using incorrect casing/, (nombre) => `Los componentes empiezan con mayúscula y las etiquetas van en minúscula: \`<${nombre}>\` no es ninguna de las dos.`],
  [/^The tag <(.+?)> is unrecognized/, (nombre) => `No existe la etiqueta \`<${nombre}>\`. Si es un componente, su nombre empieza con mayúscula.`],
  [/^`(.+?)` is an invalid value for the `(.+?)` css style property/, (valor, propiedad) => `El estilo \`${propiedad}\` recibe \`${valor}\`. Revisa la cuenta que lo calcula.`],
  [/^Unsupported (?:style property|vendor-prefixed style property) (.+?)\. Did you mean (.+?)\?/, (mal, bien) => `En \`style\`, los nombres con guion se escriben juntos y con mayúscula: \`${bien}\`, no \`${mal}\`.`],
  [/^In HTML, (<.+?>|text nodes?|whitespace text nodes?) cannot be a (?:child|descendant) of (<.+?>)/, (uno, otro) => `En HTML, ${uno.startsWith('<') ? `\`${uno}\`` : 'un texto suelto'} no puede ir dentro de \`${otro}\`.`],
  [/^Cannot update a component \(`(.+?)`\) while rendering a different component \(`(.+?)`\)/, (uno, otro) => `\`${otro}\` cambia el estado de \`${uno}\` mientras se dibuja. Eso va en un evento o en un efecto.`],
  [/^Functions are not valid as a React child/, 'Aquí se está mostrando una función. ¿Falta llamarla? Si es un componente, va como etiqueta: `<Nombre />`.'],
  [/^(\S+) must not return anything besides a function/, 'La función de un efecto solo puede devolver otra función, la que limpia. Por eso no puede ser `async`: crea una función `async` adentro y llámala.'],
  [/^React has detected a change in the order of Hooks/, OTROS_HOOKS],
  [/^Invalid hook call|^Do not call Hooks inside/, FUERA],
  [/^The final argument passed to (\S+) changed size/, (hook) => `La lista de dependencias de \`${hook}\` debe tener siempre los mismos elementos.`],
  [/^(\S+) received a final argument/, (hook) => `\`${hook}\` a veces tiene lista de dependencias y a veces no. Debe tenerla siempre, o nunca.`],
  [/^Use the `defaultValue` or `value` props on <select>/, 'En React, la opción elegida se dice en el `<select>`, con `value`, y no con `selected` en la opción.'],
  [/^Use the `defaultValue` or `value` props instead of setting children on <textarea>/, 'En React, el texto de un `<textarea>` va en `value`, y no entre las etiquetas.'],
  [/^<(.+?)> is an async Client Component|async Client Component/, 'Un componente no puede ser `async`. Pide los datos en un efecto y guárdalos en el estado.'],
  [/^A component was suspended by an uncached promise/, 'La promesa que espera este componente se crea de nuevo cada vez que se dibuja. Créala afuera y pásala como prop.'],
  [/^A props object containing a "key" prop is being spread/, 'La `key` se escribe aparte: no puede venir dentro de `{...datos}`.'],
  [/^An empty string \(""\) was passed to the (\w+) attribute/, (atributo) => `\`${atributo}\` recibe un texto vacío. Si todavía no hay dato, no muestres esa etiqueta.`],
  [/^Can't perform a React state update on a component that hasn't mounted/, 'Se cambia el estado mientras el componente se dibuja por primera vez. Eso va en un evento o en un efecto.'],
];

/** Un aviso de React: qué quiere decir y lo que dijo, sin las direcciones ni las instrucciones largas. */
export function explicarAviso(texto) {
  return {
    explicacion: reconocer(AVISOS, texto) ?? 'React encontró algo raro en esta página. Lee lo que dice: suele nombrar el dato que lo causa.',
    detalle: texto.split('\n')[0].replace(/\s*(?:See|Learn more|Visit|More info):? https?:\S+.*$/, '').trim(),
  };
}
