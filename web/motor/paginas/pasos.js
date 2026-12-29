// Los pasos de una prueba: lo que haría una persona en la página y lo que
// debería ver. Se escriben uno por línea, en español: «pulsa #sumar».

const segundos = (n, unidad) => Number(n) * (unidad.startsWith('mili') ? 1 : 1000);
const textos = (lista) => [...lista.matchAll(/"([^"]*)"/g)].map((m) => m[1]);

// De arriba hacia abajo: la primera forma que coincide es la que vale.
const FORMAS = [
  // Lo que se hace.
  [/^pulsa (.+)$/, (selector) => ({ tipo: 'pulsa', selector })],
  [/^escribe "(.*)" en (.+)$/, (texto, selector) => ({ tipo: 'escribe', texto, selector })],
  [/^elige "(.*)" en (.+)$/, (texto, selector) => ({ tipo: 'elige', texto, selector })],
  [/^tecla (\S+)(?: en (.+))?$/, (tecla, selector) => ({ tipo: 'tecla', tecla, selector })],
  [/^envía (.+)$/, (selector) => ({ tipo: 'envia', selector })],
  [/^pasan? ([\d.]+) (segundos?|milisegundos?)$/, (n, unidad) => ({ tipo: 'pasa', ms: segundos(n, unidad), cuanto: `${n} ${unidad}` })],
  [/^recarga$/, () => ({ tipo: 'recarga' })],
  [/^sin conexión$/, () => ({ tipo: 'desconecta' })],
  // Lo que se revisa.
  [/^la consola dice "(.*)"$/, (texto) => ({ tipo: 'consola', texto })],
  [/^no hay (.+)$/, (selector) => ({ tipo: 'hay', cuantos: 0, selector })],
  [/^hay (\d+) (.+)$/, (n, selector) => ({ tipo: 'hay', cuantos: Number(n), selector })],
  [/^no se ve (.+)$/, (selector) => ({ tipo: 'seve', si: false, selector })],
  [/^se ve (.+)$/, (selector) => ({ tipo: 'seve', si: true, selector })],
  [/^(.+?) no tiene la clase (\S+)$/, (selector, clase) => ({ tipo: 'clase', si: false, selector, clase })],
  [/^(.+?) tiene la clase (\S+)$/, (selector, clase) => ({ tipo: 'clase', si: true, selector, clase })],
  [/^(.+?) tiene el estilo ([\w-]+) "(.*)"$/, (selector, propiedad, texto) => ({ tipo: 'estilo', selector, propiedad, texto })],
  [/^(.+?) no tiene ([\w-]+)$/, (selector, atributo) => ({ tipo: 'atributo', selector, atributo, texto: null })],
  [/^(.+?) tiene ([\w-]+) "(.*)"$/, (selector, atributo, texto) => ({ tipo: 'atributo', selector, atributo, texto })],
  [/^(.+?) está (desactivado|activo|marcado|sin marcar|enfocado)$/, (selector, como) => ({ tipo: 'esta', selector, como })],
  [/^(.+?) no contiene "(.*)"$/, (selector, texto) => ({ tipo: 'contiene', si: false, selector, texto })],
  [/^(.+?) contiene "(.*)"$/, (selector, texto) => ({ tipo: 'contiene', si: true, selector, texto })],
  [/^(.+?) dicen (".*")$/, (selector, lista) => ({ tipo: 'dicen', selector, textos: textos(lista) })],
  [/^(.+?) dice "(.*)"$/, (selector, texto) => ({ tipo: 'dice', selector, texto })],
];

/** Convierte las líneas en pasos. Falla si alguna no se entiende: es un error de la lección. */
export function leerPasos(texto) {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean).map((linea) => {
    for (const [forma, armar] of FORMAS) {
      const m = linea.match(forma);
      if (m) return armar(...m.slice(1));
    }
    throw new Error(`No entiendo el paso «${linea}»`);
  });
}

const cita = (texto) => (texto === '' ? 'vacío' : `«${texto}»`);

const EN_PALABRAS = {
  pulsa: (p) => `Pulsa \`${p.selector}\``,
  escribe: (p) => (p.texto === '' ? `Borra lo que hay en \`${p.selector}\`` : `Escribe ${cita(p.texto)} en \`${p.selector}\``),
  elige: (p) => `Elige ${cita(p.texto)} en \`${p.selector}\``,
  tecla: (p) => `Pulsa la tecla ${p.tecla}${p.selector ? ` en \`${p.selector}\`` : ''}`,
  envia: (p) => `Envía el formulario \`${p.selector}\``,
  pasa: (p) => `Espera ${p.cuanto}`,
  recarga: () => 'Vuelve a abrir la página',
  desconecta: () => 'Corta la conexión a internet',
  consola: (p) => `La consola muestra ${cita(p.texto)}`,
  hay: (p) => (p.cuantos ? `Hay ${p.cuantos} \`${p.selector}\`` : `No hay ningún \`${p.selector}\``),
  seve: (p) => `\`${p.selector}\` ${p.si ? 'se ve' : 'está oculto'}`,
  clase: (p) => `\`${p.selector}\` ${p.si ? 'tiene' : 'no tiene'} la clase \`${p.clase}\``,
  estilo: (p) => `\`${p.selector}\` tiene \`${p.propiedad}: ${p.texto}\``,
  atributo: (p) => (p.texto === null ? `\`${p.selector}\` no tiene \`${p.atributo}\`` : `\`${p.selector}\` tiene \`${p.atributo}="${p.texto}"\``),
  esta: (p) => `\`${p.selector}\` está ${p.como}`,
  contiene: (p) => `\`${p.selector}\` ${p.si ? 'contiene' : 'no contiene'} ${cita(p.texto)}`,
  dicen: (p) => (p.textos.length === 1 ? `Solo hay un \`${p.selector}\`, y dice ${cita(p.textos[0])}` : `Los \`${p.selector}\` dicen ${p.textos.map(cita).join(', ')}`),
  dice: (p) => `\`${p.selector}\` ${p.texto === '' ? 'está vacío' : `dice ${cita(p.texto)}`}`,
};

/** El paso contado para quien aprende. */
export const describirPaso = (paso) => EN_PALABRAS[paso.tipo](paso);
