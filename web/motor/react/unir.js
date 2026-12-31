// Junta los archivos de una página de React en uno solo, para abrirlo fuera de ClimbCode.
import { nombresCreados } from '../javascript/errores.js';
import { aplicar } from '../javascript/calificador.js';
import { PRINCIPAL, esPrograma, nombresQueEntrega, resolver } from './compilar.js';

const LOS_DE_REACT = 'https://esm.sh/react@V';

const deImport = (programa) => programa.arbol.body.filter((n) => n.type === 'ImportDeclaration');
const nombreSuelto = (archivo) => archivo.replace(/\.jsx?$/, '');

/** Los archivos en el orden en que se necesitan: antes de cada uno, los que él trae. */
function enOrden(programas) {
  const nombres = Object.keys(programas);
  const orden = [];
  const visitar = (archivo, camino = []) => {
    if (orden.includes(archivo) || camino.includes(archivo)) return;
    for (const n of programas[archivo].nodos) {
      const cual = /^Import(Declaration|Expression)$/.test(n.type) && n.source.type === 'Literal' && resolver(n.source.value, nombres);
      if (cual) visitar(cual, [...camino, archivo]);
    }
    orden.push(archivo);
  };
  visitar(PRINCIPAL);
  return orden;
}

/** Cómo se llama en su archivo lo que otro trae con `import`. */
function nombreInterno(programa, archivo, pedido) {
  for (const n of programa.arbol.body) {
    if (n.type === 'ExportDefaultDeclaration' && pedido === 'default') return n.declaration.id?.name ?? (n.declaration.type === 'Identifier' ? n.declaration.name : nombreSuelto(archivo));
    if (n.type === 'ExportNamedDeclaration') {
      const suyo = n.specifiers.find((s) => s.exported.name === pedido);
      if (suyo) return suyo.local.name;
    }
  }
  return pedido;
}

/** Lo que entrega un archivo guardado en su caja: 'Tarjeta.jsx' queda en `deTarjeta`. */
const cajaDe = (archivo) => `de${nombreSuelto(archivo).replace(/^./, (l) => l.toUpperCase()).replace(/\W/g, '_')}`;

/**
 * El archivo sin sus `import` ni sus `export`, y con un nombre propio para lo que trae con otro.
 * Con `enCajas`, cada archivo va dentro de una función: así dos pueden usar el mismo nombre.
 */
function suelto(archivo, programas, enCajas) {
  const { codigo, arbol, nodos } = programas[archivo];
  const nombres = Object.keys(programas);
  const cambios = [];
  const traer = (cual, n) => {
    const pares = n.specifiers.map((s) => [s.local.name, s.imported?.name ?? 'default']);
    if (enCajas) return pares.length ? `const { ${pares.map(([aqui, alla]) => (aqui === alla ? aqui : `${alla}: ${aqui}`)).join(', ')} } = ${cajaDe(cual)};` : '';
    return pares.map(([aqui, alla]) => [aqui, nombreInterno(programas[cual], cual, alla)]).filter(([aqui, alla]) => aqui !== alla).map(([aqui, alla]) => `const ${aqui} = ${alla};`).join(' ');
  };
  for (const n of arbol.body) {
    if (n.type === 'ImportDeclaration') {
      const cual = resolver(n.source.value, nombres);
      const nuevo = cual && esPrograma(cual) ? traer(cual, n) : '';
      cambios.push([n.start, codigo[n.end] === '\n' && !nuevo ? n.end + 1 : n.end, nuevo]);
    } else if (n.type === 'ExportDefaultDeclaration') {
      const { declaration: d } = n;
      if (d.id) cambios.push([n.start, d.start, '']);
      else if (d.type === 'Identifier') cambios.push([n.start, n.end, '']);
      else cambios.push([n.start, d.start, `const ${nombreSuelto(archivo)} = `]);
    } else if (n.type === 'ExportNamedDeclaration') cambios.push([n.start, n.declaration?.start ?? n.end, '']);
  }
  for (const n of nodos) {
    const cual = n.type === 'ImportExpression' && resolver(n.source.value, nombres);
    if (cual) cambios.push([n.start, n.end, `Promise.resolve(${enCajas ? cajaDe(cual) : `{ default: ${nombreInterno(programas[cual], cual, 'default')} }`})`]);
  }
  const texto = aplicar(codigo, cambios).trim();
  if (!enCajas || archivo === PRINCIPAL) return texto;
  const entrega = nombresQueEntrega(programas[archivo]).map((x) => [x, nombreInterno(programas[archivo], archivo, x)]).map(([fuera, dentro]) => (fuera === dentro ? fuera : `${fuera}: ${dentro}`));
  return `const ${cajaDe(archivo)} = (() => {\n${`${texto}\n\nreturn { ${entrega.join(', ')} };`.replace(/^(?=.)/gm, '  ')}\n})();`;
}

/** Lo que se trae de React entre todos los archivos, en una sola línea. */
function traidoDeReact(programas) {
  const nombres = new Map();
  for (const n of Object.values(programas).flatMap(deImport)) {
    if (n.source.value !== 'react') continue;
    for (const s of n.specifiers) if (s.type === 'ImportSpecifier') nombres.set(s.local.name, s.imported.name === s.local.name ? s.local.name : `${s.imported.name} as ${s.local.name}`);
  }
  return `import React${nombres.size ? `, { ${[...nombres.values()].join(', ')} }` : ''} from 'react';\nimport { createRoot } from 'react-dom/client';`;
}

/** Los nombres que crea un archivo fuera de sus funciones. */
const suyos = (archivo, { arbol }) => arbol.body.filter((n) => n.type !== 'ImportDeclaration').flatMap((n) => {
  if (n.type === 'ExportDefaultDeclaration' && !n.declaration.id) return n.declaration.type === 'Identifier' ? [] : [nombreSuelto(archivo)];
  const d = n.declaration ?? n;
  return d.id ? [d.id.name] : d.declarations ? nombresCreados(d.declarations) : [];
});

/** El programa entero. */
export function unir(programas, version) {
  const orden = enOrden(programas).filter(esPrograma);
  const todos = orden.flatMap((a) => suyos(a, programas[a]));
  const enCajas = new Set(todos).size < todos.length;
  const direccion = LOS_DE_REACT.replace('V', version);
  const App = nombreInterno(programas[PRINCIPAL], PRINCIPAL, 'default');
  return {
    cabeza: `<script type="importmap">
{ "imports": { "react": "${direccion}", "react-dom/client": "${direccion.replace('react@', 'react-dom@')}/client" } }
</script>
<script src="https://cdn.jsdelivr.net/npm/@babel/standalone@7/babel.min.js"></script>`,
    programa: [traidoDeReact(programas), ...orden.map((a) => (orden.length > 1 ? `// ${a}\n` : '') + suelto(a, programas, enCajas)),
      `createRoot(document.getElementById('root')).render(<${App} />);`].join('\n\n'),
  };
}
