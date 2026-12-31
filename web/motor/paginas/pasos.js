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
  [/^pantalla de (\d+) px$/, (n) => ({ tipo: 'pantalla', ancho: Number(n) })],
  [/^pasa el mouse por (.+)$/, (selector) => ({ tipo: 'mouse', selector })],
  [/^mantén pulsado (.+)$/, (selector) => ({ tipo: 'manten', selector })],
  [/^enfoca (.+)$/, (selector) => ({ tipo: 'enfoca', selector })],
  [/^sale de (.+)$/, (selector) => ({ tipo: 'sale', selector })],
  [/^baja (\d+) px$/, (n) => ({ tipo: 'baja', cuanto: Number(n) })],
  [/^modo oscuro$/, () => ({ tipo: 'prefiere', que: 'oscuro' })],
  [/^menos movimiento$/, () => ({ tipo: 'prefiere', que: 'calma' })],
  // Lo que se revisa.
  [/^la consola dice "(.*)"$/, (texto) => ({ tipo: 'consola', texto })],
  [/^la pestaña dice "(.*)"$/, (texto) => ({ tipo: 'pestana', texto })],
  [/^se pidió "(.+)" (\d+) ve(?:z|ces)$/, (ruta, n) => ({ tipo: 'pedido', ruta, veces: Number(n) })],
  [/^React no avisa nada$/, () => ({ tipo: 'noavisa' })],
  [/^React avisa "(.+)"$/, (texto) => ({ tipo: 'avisa', texto })],
  [/^no se envía nada$/, () => ({ tipo: 'seenvia', datos: null })],
  [/^se envía "(.*)"$/, (datos) => ({ tipo: 'seenvia', datos })],
  [/^nada se sale por los lados$/, () => ({ tipo: 'cabe' })],
  [/^los (.+) van de a (\d+)$/, (selector, n) => ({ tipo: 'vande', selector, cuantos: Number(n) })],
  [/^los (.+) miden lo mismo de (ancho|alto)$/, (selector, lado) => ({ tipo: 'iguales', selector, lado })],
  [/^entre los (.+) hay ([\d.]+) px$/, (selector, n) => ({ tipo: 'separados', selector, cuanto: Number(n) })],
  [/^todos los (.+) tienen el estilo ([\w-]+) "(.*)"$/, (selector, propiedad, texto) => ({ tipo: 'estilo', selector, propiedad, texto, todos: true })],
  [/^no hay (.+)$/, (selector) => ({ tipo: 'hay', cuantos: 0, selector })],
  [/^hay (\d+) (.+)$/, (n, selector) => ({ tipo: 'hay', cuantos: Number(n), selector })],
  [/^no se ve (.+)$/, (selector) => ({ tipo: 'seve', si: false, selector })],
  [/^se ve (.+)$/, (selector) => ({ tipo: 'seve', si: true, selector })],
  [/^(.+?) no tiene la clase (\S+)$/, (selector, clase) => ({ tipo: 'clase', si: false, selector, clase })],
  [/^(.+?) tiene la clase (\S+)$/, (selector, clase) => ({ tipo: 'clase', si: true, selector, clase })],
  [/^(.+?) no tiene el estilo ([\w-]+) "(.*)"$/, (selector, propiedad, texto) => ({ tipo: 'estilo', selector, propiedad, texto, si: false })],
  [/^(.+?) tiene el estilo ([\w-]+) "(.*)"$/, (selector, propiedad, texto) => ({ tipo: 'estilo', selector, propiedad, texto })],
  [/^(.+?) mide ([\d.]+) px de (ancho|alto)$/, (selector, n, lado) => ({ tipo: 'mide', selector, cuanto: Number(n), lado })],
  [/^(.+?) es tan (ancho|alto) como (.+)$/, (selector, lado, otro) => ({ tipo: 'comootro', selector, lado, otro })],
  [/^(.+?) está (debajo|arriba|a la derecha|a la izquierda) de (.+)$/, (selector, donde, otro) => ({ tipo: 'lugar', selector, donde, otro })],
  [/^(.+?) está pegado (arriba|abajo|a la derecha|a la izquierda) en (.+)$/, (selector, donde, otro) => ({ tipo: 'pegado', selector, donde, otro })],
  [/^el texto de (.+?) está centrado (del todo )?en (.+)$/, (selector, deltodo, otro) => ({ tipo: 'centrado', texto: true, selector, deltodo: Boolean(deltodo), otro })],
  [/^(.+?) está centrado (del todo )?en (.+)$/, (selector, deltodo, otro) => ({ tipo: 'centrado', selector, deltodo: Boolean(deltodo), otro })],
  [/^(.+?) no está a la vista$/, (selector) => ({ tipo: 'alavista', si: false, selector })],
  [/^(.+?) está a la vista$/, (selector) => ({ tipo: 'alavista', si: true, selector })],
  [/^(.+?) tapa a (.+)$/, (selector, otro) => ({ tipo: 'tapa', selector, otro })],
  [/^(.+?) (acepta|rechaza) "(.*)"$/, (selector, como, texto) => ({ tipo: 'valida', selector, si: como === 'acepta', texto })],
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
  pantalla: (p) => `En una pantalla de ${p.ancho} px de ancho`,
  mouse: (p) => `Pasa el mouse por \`${p.selector}\``,
  manten: (p) => `Mantén pulsado \`${p.selector}\``,
  enfoca: (p) => `Llega con el teclado a \`${p.selector}\``,
  sale: (p) => `Sale de \`${p.selector}\``,
  baja: (p) => `Baja ${p.cuanto} px por la página`,
  prefiere: (p) => ({ oscuro: 'Con el equipo en modo oscuro', calma: 'En un equipo que pide menos movimiento' })[p.que],
  seenvia: (p) => (p.datos === null ? 'El formulario no se envía' : `El formulario envía ${cita(p.datos)}`),
  cabe: () => 'Nada se sale por los lados',
  vande: (p) => (p.cuantos === 1 ? `Los \`${p.selector}\` van uno debajo del otro` : `Los \`${p.selector}\` van de a ${p.cuantos} por fila`),
  iguales: (p) => `Los \`${p.selector}\` tienen el mismo ${p.lado}`,
  separados: (p) => (p.cuanto ? `Entre los \`${p.selector}\` hay ${p.cuanto} px` : `Los \`${p.selector}\` van pegados`),
  mide: (p) => `\`${p.selector}\` mide ${p.cuanto} px de ${p.lado}`,
  comootro: (p) => `\`${p.selector}\` es tan ${p.lado} como \`${p.otro}\``,
  lugar: (p) => `\`${p.selector}\` está ${p.donde} de \`${p.otro}\``,
  pegado: (p) => `\`${p.selector}\` está ${p.donde} en \`${p.otro}\`, contra la orilla`,
  centrado: (p) => `${p.texto ? 'El texto de ' : ''}\`${p.selector}\` está centrado${p.deltodo ? ', a lo ancho y a lo alto,' : ''} en \`${p.otro}\``,
  alavista: (p) => `\`${p.selector}\` ${p.si ? 'está' : 'no está'} a la vista`,
  tapa: (p) => `\`${p.selector}\` tapa a \`${p.otro}\``,
  valida: (p) => `\`${p.selector}\` ${p.si ? 'acepta' : 'rechaza'} ${p.texto === '' ? 'quedar vacío' : cita(p.texto)}`,
  pestana: (p) => `La pestaña del navegador dice ${cita(p.texto)}`,
  pedido: (p) => `Se pidió \`${p.ruta}\` ${p.veces === 1 ? 'una sola vez' : `${p.veces} veces`}`,
  avisa: (p) => `React avisa ${cita(p.texto)}`,
  noavisa: () => 'React no avisa nada',
  consola: (p) => `La consola muestra ${cita(p.texto)}`,
  hay: (p) => (p.cuantos ? `Hay ${p.cuantos} \`${p.selector}\`` : `No hay ningún \`${p.selector}\``),
  seve: (p) => `\`${p.selector}\` ${p.si ? 'se ve' : 'está oculto'}`,
  clase: (p) => `\`${p.selector}\` ${p.si ? 'tiene' : 'no tiene'} la clase \`${p.clase}\``,
  estilo: (p) => (p.todos ? `Todos los \`${p.selector}\` tienen` : `\`${p.selector}\` ${p.si === false ? 'no tiene' : 'tiene'}`) + ` \`${p.propiedad}: ${p.texto}\``,
  atributo: (p) => (p.texto === null ? `\`${p.selector}\` no tiene \`${p.atributo}\`` : `\`${p.selector}\` tiene \`${p.atributo}="${p.texto}"\``),
  esta: (p) => `\`${p.selector}\` está ${p.como}`,
  contiene: (p) => `\`${p.selector}\` ${p.si ? 'contiene' : 'no contiene'} ${cita(p.texto)}`,
  dicen: (p) => (p.textos.length === 1 ? `Solo hay un \`${p.selector}\`, y dice ${cita(p.textos[0])}` : `Los \`${p.selector}\` dicen ${p.textos.map(cita).join(', ')}`),
  dice: (p) => `\`${p.selector}\` ${p.texto === '' ? 'está vacío' : `dice ${cita(p.texto)}`}`,
};

/** El paso contado para quien aprende. */
export const describirPaso = (paso) => EN_PALABRAS[paso.tipo](paso);
