// Descuidos de React que no siempre dan error: la página se ve, pero no
// responde, se repite o se queda con datos viejos.
import { recorrer } from '../javascript/calificador.js';
import { descuido, nombresCreados } from '../javascript/errores.js';
import { deEspera } from '../paginas/descuidos.js';
import { esEtiqueta, nombreJsx } from './compilar.js';

const ATRIBUTOS = Object.fromEntries([
  'onClick', 'onChange', 'onSubmit', 'onInput', 'onKeyDown', 'onKeyUp', 'onFocus', 'onBlur', 'onMouseEnter', 'onMouseLeave', 'onDoubleClick',
  'tabIndex', 'maxLength', 'minLength', 'readOnly', 'autoFocus', 'autoComplete', 'colSpan', 'rowSpan', 'srcSet',
].map((bien) => [bien.toLowerCase(), bien]));
Object.assign(ATRIBUTOS, { class: 'className', for: 'htmlFor' });

const DE_GANCHO = /^use([A-Z]\w*)?$/;
const CAMBIAN_LA_LISTA = ['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill'];
const esFuncion = (n) => /Function/.test(n?.type);
const dentro = (n, otro) => n !== otro && n.start >= otro.start && n.end <= otro.end;
const raizDe = (n) => (n.type === 'MemberExpression' ? raizDe(n.object) : n);
const nodosDe = (n) => { const suyos = []; recorrer(n, (x) => suyos.push(x)); return suyos; };

/** Las funciones con nombre de un archivo: { nombre, funcion }. */
const funcionesDe = (nodos) => nodos.flatMap((n) => {
  if (n.type === 'FunctionDeclaration' && n.id) return [{ nombre: n.id.name, funcion: n }];
  if (n.type === 'VariableDeclarator' && esFuncion(n.init)) return [{ nombre: n.id.name, funcion: n.init }];
  return [];
});

/** Lo que crea cada useState o useReducer: { nombre, cambiar, hook, nodo }. */
const estadosDe = (nodos) => nodos.filter((n) => n.type === 'VariableDeclarator' && /^use(State|Reducer)$/.test(n.init?.callee?.name))
  .map((n) => ({ nodo: n, hook: n.init.callee.name, nombre: n.id.elements?.[0]?.name, cambiar: n.id.elements?.[1]?.name }));

/** El primer descuido de una página, o null. `programas` tiene cada archivo ya leído. */
export function descuidoDeReact(programas) {
  const varios = Object.keys(programas).length > 1;
  for (const [archivo, programa] of Object.entries(programas)) {
    const problema = deArchivo(programa);
    if (problema) return varios ? `\`${archivo}\`: ${problema[0].toLowerCase()}${problema.slice(1)}` : problema;
  }
  return null;
}

function deArchivo(programa) {
  const { nodos } = programa;
  const funciones = funcionesDe(nodos);
  const datos = { nodos, funciones, estados: estadosDe(nodos), componentes: funciones.filter((f) => /^[A-Z]/.test(f.nombre)) };
  return deEtiquetas(datos) ?? deEstado(datos) ?? deComponentes(datos) ?? deHooks(datos) ?? deListas(datos) ?? deEfectos(datos) ?? deEspera(datos) ?? descuido(programa);
}

const en = (n) => `En la línea ${n.loc.start.line}`;

// ----------------------------------------------------------------- etiquetas

function deEtiquetas({ nodos, funciones, estados }) {
  const suyas = new Map(funciones.map((f) => [f.nombre, f.funcion]));
  const dibujan = new Set(funciones.filter((f) => nodosDe(f.funcion).some((n) => n.type === 'JSXElement')).map((f) => f.nombre));
  const cambian = new Set(estados.map((e) => e.cambiar));
  const entregaFuncion = (f) => f && (esFuncion(f.body) || nodosDe(f).some((n) => n.type === 'ReturnStatement' && n.argument));
  for (const n of nodos) {
    if (n.type !== 'JSXOpeningElement') continue;
    const nombre = nombreJsx(n.name);
    if (dibujan.has(nombre) && esEtiqueta(nombre)) return `${en(n)}, \`<${nombre}>\` empieza con minúscula, así que React busca una etiqueta de HTML. Los componentes empiezan con mayúscula, aquí y donde los creas.`;
    for (const a of n.attributes) {
      if (a.type !== 'JSXAttribute') continue;
      const atributo = nombreJsx(a.name);
      const valor = a.value?.expression;
      if (esEtiqueta(nombre) && Object.hasOwn(ATRIBUTOS, atributo) && ATRIBUTOS[atributo] !== atributo) return `${en(a)}, en JSX se escribe \`${ATRIBUTOS[atributo]}\`, no \`${atributo}\`.`;
      if (esEtiqueta(nombre) && atributo === 'style' && a.value?.type === 'Literal') return `${en(a)}, \`style\` recibe un objeto y no un texto: \`style={{ color: 'green' }}\`.`;
      if (!/^on[A-Z]/.test(atributo)) continue;
      if (a.value?.type === 'Literal') return `${en(a)}, \`${atributo}\` recibe una función, no un texto. Va entre llaves y sin comillas.`;
      const llamada = valor?.type === 'CallExpression' && valor.callee.name;
      if (llamada && (cambian.has(llamada) || (suyas.has(llamada) && !entregaFuncion(suyas.get(llamada))))) {
        const conDatos = valor.arguments.length > 0;
        return `${en(a)}, \`${llamada}\` se llama al dibujar y no cuando ocurre el evento. ${conDatos ? `Escríbela dentro de otra función: \`${atributo}={() => ${llamada}(...)}\`` : `Pásala sin paréntesis: \`${atributo}={${llamada}}\``}.`;
      }
    }
  }
  for (const n of nodos) {
    if (n.type === 'JSXExpressionContainer' && n.expression.type === 'LogicalExpression' && n.expression.operator === '&&' && n.expression.left.property?.name === 'length') {
      return `${en(n)}, si la lista está vacía se verá un \`0\`. Pregunta con una comparación: \`.length > 0 &&\`.`;
    }
    if (n.type === 'JSXExpressionContainer' && n.expression.type === 'CallExpression' && /^[A-Z]/.test(n.expression.callee.name ?? '') && suyas.has(n.expression.callee.name)) {
      return `${en(n)}, un componente se usa como etiqueta, no como función: \`<${n.expression.callee.name} />\`.`;
    }
  }
  return null;
}

// -------------------------------------------------------------------- estado

function deEstado({ nodos, estados, funciones }) {
  for (const { nodo, hook } of estados) {
    if (nodo.id.type === 'ObjectPattern') return `${en(nodo)}, lo que entrega \`${hook}\` se recibe entre corchetes, no entre llaves: \`const [dato, setDato]\`.`;
    if (nodo.id.type === 'Identifier') return `${en(nodo)}, \`${hook}\` entrega dos cosas, el dato y la función que lo cambia: \`const [${nodo.id.name}, set${nodo.id.name[0].toUpperCase()}${nodo.id.name.slice(1)}] = ...\`.`;
  }
  // El estado también llega como primer dato a un reductor y a setLista((lista) => ...).
  const cambian = new Set(estados.map((e) => e.cambiar));
  const reductores = nodos.filter((n) => n.callee?.name === 'useReducer').map((n) => funciones.find((f) => f.nombre === n.arguments[0]?.name)?.funcion ?? n.arguments[0]);
  const actualizadoras = nodos.filter((n) => n.type === 'CallExpression' && cambian.has(n.callee.name)).map((n) => n.arguments[0]);
  const lugares = [
    ...estados.map((e) => ({ nombre: e.nombre, donde: null })),
    ...[...reductores, ...actualizadoras].filter((f) => esFuncion(f) && f.params[0]?.type === 'Identifier').map((f) => ({ nombre: f.params[0].name, donde: f })),
  ];
  for (const n of nodos) {
    const deCual = (x) => x?.type === 'MemberExpression' && lugares.find((l) => l.nombre === raizDe(x).name && (!l.donde || dentro(n, l.donde)));
    if (n.type === 'CallExpression' && CAMBIAN_LA_LISTA.includes(n.callee.property?.name)) {
      const suyo = lugares.find((l) => l.nombre && l.nombre === raizDe(n.callee.object).name && (!l.donde || dentro(n, l.donde)));
      if (suyo) return `${en(n)}, \`${n.callee.property.name}\` cambia la lista que React ya tiene, y React no se entera. Crea una lista nueva, con \`[...${suyo.nombre}]\`, \`filter\`, \`map\` o \`toSorted\`.`;
    }
    const tocado = (n.type === 'AssignmentExpression' && n.left) || (n.type === 'UpdateExpression' && n.argument) || (n.type === 'UnaryExpression' && n.operator === 'delete' && n.argument);
    const suyo = tocado && deCual(tocado);
    if (suyo) return `${en(n)} se cambia \`${suyo.nombre}\` por dentro, y React no se entera. Crea una copia con el cambio: \`{ ...${suyo.nombre}, dato: nuevo }\`.`;
  }
  return null;
}

// --------------------------------------------------------------- componentes

function deComponentes({ nodos, componentes, estados }) {
  const cambian = new Set(estados.map((e) => e.cambiar));
  for (const { nombre, funcion } of componentes) {
    if (funcion.body.type !== 'BlockStatement') continue;
    const cuerpo = funcion.body.body;
    const suelto = cuerpo.find((x) => x.type === 'ReturnStatement' && !x.argument);
    const despues = suelto && cuerpo[cuerpo.indexOf(suelto) + 1];
    if (despues?.expression && /^JSX/.test(despues.expression.type)) return `${en(suelto)}, después de \`return\` hay un salto de línea y React no ve lo que sigue. Abre un paréntesis en el mismo renglón: \`return (\`.`;
    const suyos = nodosDe(funcion);
    if (!suyos.some((n) => n.type === 'ReturnStatement') && suyos.some((n) => n.type === 'JSXElement')) return `${en(funcion)}, a \`${nombre}\` le falta el \`return\`: crea etiquetas, pero no devuelve ninguna.`;
    const llamada = cuerpo.find((x) => x.type === 'ExpressionStatement' && x.expression.type === 'CallExpression' && cambian.has(x.expression.callee.name));
    if (llamada) return `${en(llamada)}, \`${llamada.expression.callee.name}\` cambia el estado mientras el componente se dibuja, y eso lo dibuja otra vez. Va dentro de un evento o de un efecto.`;
  }
  return null;
}

const ENCIERRAN = ['IfStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement', 'WhileStatement', 'ConditionalExpression', 'LogicalExpression'];

function deHooks({ nodos, funciones }) {
  const duenas = funciones.filter((f) => /^[A-Z]/.test(f.nombre) || DE_GANCHO.test(f.nombre));
  const hooks = nodos.filter((n) => n.type === 'CallExpression' && DE_GANCHO.test(n.callee.name ?? '') && n.callee.name !== 'use');
  for (const hook of hooks) {
    const { name } = hook.callee;
    const duena = duenas.filter((f) => dentro(hook, f.funcion)).at(-1)?.funcion;
    if (!duena) return `${en(hook)}, \`${name}\` está fuera de un componente. Los hooks van adentro, al comienzo.`;
    const encierra = nodos.find((n) => dentro(n, duena) && dentro(hook, n) && (ENCIERRAN.includes(n.type) || esFuncion(n)));
    if (encierra) return `${en(hook)}, \`${name}\` está dentro de ${esFuncion(encierra) ? 'otra función' : /^(For|While)/.test(encierra.type) ? 'un bucle' : 'una condición'}. Los hooks van al comienzo del componente, para que siempre se usen todos y en el mismo orden.`;
    const antes = nodos.find((n) => n.type === 'IfStatement' && dentro(n, duena) && n.end < hook.start && duena.body.body?.includes(n) && nodosDe(n).some((x) => x.type === 'ReturnStatement'));
    if (antes) return `${en(hook)}, hay un \`return\` antes de \`${name}\`. Si el componente termina ahí, ese hook no se usa, y React necesita que siempre se usen todos. Súbelo.`;
  }
  return null;
}

function deListas({ nodos }) {
  for (const n of nodos) {
    if (n.type !== 'CallExpression' || n.callee.property?.name !== 'map' || !esFuncion(n.arguments[0])) continue;
    const f = n.arguments[0];
    const devuelve = f.body.type === 'BlockStatement' ? f.body.body.findLast((x) => x.type === 'ReturnStatement')?.argument : f.body;
    if (devuelve?.type === 'JSXFragment') return `${en(devuelve)}, \`map\` crea un fragmento por elemento, y \`<>\` no acepta \`key\`. Usa \`<Fragment key={...}>\`, o una etiqueta.`;
    if (devuelve?.type !== 'JSXElement') continue;
    const atributos = devuelve.openingElement.attributes;
    const key = atributos.find((a) => a.type === 'JSXAttribute' && a.name.name === 'key');
    if (!key && !atributos.some((a) => a.type === 'JSXSpreadAttribute')) return `${en(devuelve)}, a lo que crea \`map\` le falta una \`key\`, como \`key={x.id}\`: así React sabe cuál es cuál.`;
    if (key && nodosDe(key).some((x) => /^(random|randomUUID|now)$/.test(x.callee?.property?.name))) return `${en(key)}, esa \`key\` cambia en cada dibujo, así que React cree que todo es nuevo. Usa un dato que no cambie, como el \`id\`.`;
  }
  return null;
}

// ------------------------------------------------------------------- efectos

const CON_LISTA = ['useEffect', 'useMemo', 'useCallback', 'useLayoutEffect'];

/** Los nombres que usa una función y que no crea ella misma. */
function usados(funcion) {
  const suyos = nodosDe(funcion);
  const noCuentan = new Set(suyos.flatMap((n) => {
    if (n.type === 'MemberExpression' && !n.computed) return [n.property];
    if (n.type === 'Property' && !n.computed && n.key !== n.value) return [n.key];
    return n.type === 'JSXAttribute' ? [n.name] : [];
  }));
  const creados = new Set(nombresCreados(suyos));
  return new Set(suyos.filter((n) => /^(JSX)?Identifier$/.test(n.type) && !noCuentan.has(n) && !creados.has(n.name)).map((n) => n.name));
}

function deEfectos({ nodos, funciones, estados }) {
  const cambian = new Set(estados.map((e) => e.cambiar));
  const duenas = funciones.filter((f) => /^[A-Z]/.test(f.nombre) || DE_GANCHO.test(f.nombre));
  for (const n of nodos) {
    if (n.type !== 'CallExpression' || !CON_LISTA.includes(n.callee.name)) continue;
    const [funcion, lista] = n.arguments;
    const { name } = n.callee;
    if (!esFuncion(funcion)) continue;
    if (funcion.async && name !== 'useCallback') return `${en(n)}, la función de \`${name}\` no puede ser \`async\`. Crea una función \`async\` adentro y llámala.`;
    const usa = usados(funcion);
    if (!lista) {
      const cambia = [...usa].find((x) => cambian.has(x));
      if (cambia) return `${en(n)}, a \`${name}\` le falta la lista de dependencias: se ejecuta en cada dibujo, y como cambia el estado, no para. Si es una sola vez, la lista es \`[]\`.`;
      continue;
    }
    if (lista.type !== 'ArrayExpression') return `${en(n)}, lo que va después de la función es una lista, entre corchetes: \`[]\`.`;
    const duena = duenas.filter((f) => dentro(n, f.funcion)).at(-1)?.funcion;
    if (!duena?.body.body) continue;
    const estan = new Set(lista.elements.map((e) => raizDe(e).name));
    const falta = queCambian(duena, cambian).find((x) => usa.has(x) && !estan.has(x));
    if (falta) return `${en(n)}, la función usa \`${falta}\`, que no está en la lista de dependencias. Cuando \`${falta}\` cambie, seguirá usando el valor viejo.`;
  }
  return null;
}

/** Los nombres de un componente que pueden ser otros en el próximo dibujo: props, estado y lo que sale de ellos. */
function queCambian(duena, cambian) {
  const fijos = /^use(Ref|Id|EffectEvent)$/;
  const deCuerpo = duena.body.body.flatMap((x) => {
    if (x.type === 'FunctionDeclaration') return [x.id.name];
    if (x.type !== 'VariableDeclaration') return [];
    return x.declarations.filter((d) => d.init && d.init.type !== 'Literal' && !fijos.test(d.init.callee?.name)).flatMap((d) => nombresCreados([d]));
  });
  const deProps = duena.params.flatMap((p) => nombresCreados([{ type: 'Function', params: [p] }]));
  return [...deProps, ...deCuerpo].filter((x) => !cambian.has(x));
}
