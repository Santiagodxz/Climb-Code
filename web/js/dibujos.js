// Dibuja lo que un algoritmo tiene en la memoria: listas, tablas, árboles, cadenas y grafos.
import { h, enLinea } from './formato.js';

const dibujo = (clase, ancho, alto, dicho, contenido) => {
  const plantilla = document.createElement('template');
  plantilla.innerHTML = `<svg class="${clase}" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}" role="img">${contenido}</svg>`;
  const svg = plantilla.content.firstChild;
  svg.setAttribute('aria-label', dicho);
  return h('div.dibujo', null, svg);
};
const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Un nombre sin las comillas con que se escribe. */
const suelto = (texto) => String(texto).replace(/^(['"])(.*)\1$/s, '$2');

/** Un dato en una sola línea: `[1, 2]`, `{'a': 1}`. */
export function enTexto(v) {
  if (typeof v === 'string') return v;
  const lista = v.lista ?? v.cola;
  if (lista) return `[${lista.map(enTexto).join(', ')}]`;
  if (v.tupla) return `(${v.tupla.map(enTexto).join(', ')}${v.tupla.length === 1 ? ',' : ''})`;
  if (v.conjunto) return v.conjunto.length ? `{${v.conjunto.join(', ')}}` : 'vacío';
  if (v.pares) return `{${v.pares.map(([k, x]) => `${k}: ${enTexto(x)}`).join(', ')}}`;
  return `${v.objeto}(${Object.entries(v.datos).filter(([, x]) => typeof x === 'string').map(([, x]) => x).join(', ')})`;
}

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const datosDe = (v) => v?.lista ?? v?.cola ?? v?.tupla ?? null;

/** Una lista de listas iguales de largas. */
export function esCuadricula(v) {
  const filas = v?.lista?.map(datosDe);
  return Boolean(filas?.length && filas[0]?.length) && filas.every((f) => f?.length === filas[0].length);
}

/** Un diccionario: cada clave con su valor. */
export function pares(v, antes) {
  if (v.conjunto) return v.conjunto.length ? h('ol.casillas', null, v.conjunto.map((x) => h('li', { clase: antes?.conjunto && !antes.conjunto.includes(x) ? 'cambio' : '' }, h('span.casilla', null, x)))) : h('p.casillas-vacia', null, 'Vacío');
  if (!v.pares) return h('p', null, enTexto(v));
  if (!v.pares.length) return h('p.casillas-vacia', null, 'Vacío');
  const tenia = new Map(antes?.pares ?? []);
  return h('dl.pares', null, v.pares.map(([k, x]) => h('div', { clase: antes?.pares && !igual(tenia.get(k), x) ? 'cambio' : '' }, h('dt', null, k), h('dd', null, enTexto(x) === 'inf' ? '∞' : enTexto(x)))));
}

// ------------------------------------------------------------------ listas

/**
 * Una lista, casilla por casilla. `marcas` son las variables que señalan una
 * posición: { i: '2' }. `tramo` dice en qué parte se está trabajando y `listas`,
 * qué posiciones ya están en su lugar. Con `barras`, el alto es el valor.
 */
export function casillas(valor, { antes, marcas = {}, tramo, listas, barras } = {}) {
  const datos = datosDe(valor);
  const previos = datosDe(antes);
  if (!datos.length) return h('p.casillas-vacia', null, 'Vacía');
  const numeros = barras && datos.map(Number);
  const mayor = barras && Math.max(1, ...numeros.map(Math.abs));
  return h('ol.casillas', { clase: barras ? 'barras' : '' }, datos.map((x, i) => {
    const quienes = Object.entries(marcas).filter(([, lugar]) => Number(lugar) === i || Number(lugar) + datos.length === i).map(([nombre]) => nombre);
    return h('li', {
      clase: [
        previos && previos.length === datos.length && !igual(previos[i], x) && 'cambio',
        previos && previos.length < datos.length && i >= previos.length && 'cambio',
        quienes.length && 'senalada',
        tramo && !(i >= tramo[0] && i <= tramo[1]) && 'fuera',
        listas?.(i) && 'lista',
      ].filter(Boolean).join(' '),
    },
    barras && h('span.barra-valor', { estilo: { '--alto': Math.abs(numeros[i]) / mayor }, 'aria-hidden': 'true' }),
    h('span.casilla', null, enTexto(x)),
    h('span.casilla-lugar', { 'aria-hidden': 'true' }, i),
    quienes.length > 0 && h('span.casilla-marca', null, quienes.join(', ')));
  }));
}

/** Una lista de listas. `fila` y `columna` son las posiciones señaladas; los títulos pueden salir de un texto. */
export function cuadricula(valor, { antes, fila, columna, filas, columnas } = {}) {
  const renglones = datosDe(valor).map((f) => datosDe(f) ?? [f]);
  const previos = datosDe(antes)?.map((f) => datosDe(f) ?? [f]);
  const titulo = (de, i) => (de ? de[i] ?? '' : i);
  return h('div.cuadricula-marco', { tabindex: '0', 'aria-label': 'Tabla' }, h('table.cuadricula', null,
    h('thead', null, h('tr', null, h('td'), renglones[0]?.map((_, j) => h('th', { scope: 'col', clase: Number(columna) === j ? 'senalada' : '' }, titulo(columnas, j))))),
    h('tbody', null, renglones.map((datos, i) => h('tr', null,
      h('th', { scope: 'row', clase: Number(fila) === i ? 'senalada' : '' }, titulo(filas, i)),
      datos.map((x, j) => h('td', {
        clase: [Number(fila) === i && Number(columna) === j && 'senalada', previos && !igual(previos[i]?.[j], x) && 'cambio'].filter(Boolean).join(' '),
      }, enTexto(x) === 'inf' ? '∞' : enTexto(x))))))));
}

// ------------------------------------------------------------------ grafos

const PASO = { x: 82, y: 70 };
const RADIO = 18;

/** `A 0 0` pone un nodo; `A-B 4` los une, con un peso si hace falta, y `A>B` es de una sola vía. */
export function leerGrafo(texto) {
  const lugares = {};
  const uniones = [];
  const marcas = {}; // `aqui A`, `hecho B C`, `espera D`, `dato A=0 B=4` y `camino A-B B-C`
  let dirigido = false;
  for (const linea of texto.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const marca = linea.match(/^(aqui|hecho|espera|dato|camino) (.+)$/);
    if (marca) { marcas[marca[1]] = marca[2].split(' '); continue; }
    const nodo = linea.match(/^(\S+) (-?[\d.]+) (-?[\d.]+)$/);
    const union = linea.match(/^([^\s>-]+)([->])([^\s>-]+)(?: (\S+))?$/);
    if (nodo && !union) lugares[nodo[1]] = { x: Number(nodo[2]), y: Number(nodo[3]) };
    else if (union) {
      uniones.push({ de: union[1], a: union[3], peso: union[4] });
      dirigido ||= union[2] === '>';
    } else throw new Error(`No entiendo esta línea del grafo: ${linea}`);
  }
  const perdido = uniones.flatMap((u) => [u.de, u.a]).find((n) => !(n in lugares));
  if (perdido) throw new Error(`Falta el lugar de ${perdido}`);
  return { lugares, uniones, dirigido, marcas };
}

/** Un grafo escrito en una lección. */
export function grafoFijo(texto) {
  const grafo = leerGrafo(texto);
  const { marcas } = grafo;
  const datos = marcas.dato && Object.fromEntries(marcas.dato.map((d) => d.split('=')));
  return dibujarGrafo(grafo, {
    clase: (n) => ['aqui', 'hecho', 'espera'].find((c) => marcas[c]?.includes(n)) ?? '',
    dato: (n) => (datos ? datos[n] ?? '' : null),
    resaltada: (u) => Boolean(marcas.camino?.some((c) => c === `${u.de}-${u.a}` || c === `${u.a}-${u.de}`)),
  });
}

/** Las uniones de un grafo guardado en un diccionario: nodo → vecinos, con sus pesos o sin ellos. */
function unionesDe(valor, dirigido) {
  const uniones = new Map();
  for (const [k, vecinos] of valor?.pares ?? []) {
    const de = suelto(k);
    const suyos = vecinos.pares ? vecinos.pares.map(([n, peso]) => [n, enTexto(peso)])
      : (vecinos.conjunto ?? datosDe(vecinos) ?? []).map((v) => { const par = typeof v === 'string' && v.match(/^\((.+), (.+)\)$/); return par ? [par[1], par[2]] : [enTexto(v)]; });
    for (const [n, peso] of suyos) {
      const a = suelto(n);
      const clave = dirigido ? `${de}>${a}` : [de, a].sort().join('-');
      if (!uniones.has(clave)) uniones.set(clave, { de, a, peso });
    }
  }
  return [...uniones.values()];
}

let cuantos = 0;

/** `clase(nodo)` dice cómo va cada uno: aqui, hecho o espera. `dato(nodo)` es lo que se escribe debajo. `camino` son las uniones que se resaltan. */
export function dibujarGrafo({ lugares, uniones, dirigido }, { clase = () => '', dato = () => null, resaltada = () => false } = {}) {
  const nodos = Object.entries(lugares);
  const [xs, ys] = [nodos.map(([, l]) => l.x), nodos.map(([, l]) => l.y)];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const conDatos = nodos.some(([n]) => dato(n) !== null);
  const pasoY = conDatos ? PASO.y + 26 : PASO.y; // lo escrito debajo de un nodo necesita su lugar
  const punto = (n) => [(lugares[n].x - x0) * PASO.x + 30, (lugares[n].y - y0) * pasoY + 26];
  const punta = `punta-grafo-${++cuantos}`;
  const lineas = uniones.map((u) => {
    const [[x1, y1], [x2, y2]] = [punto(u.de), punto(u.a)];
    const lejos = Math.hypot(x2 - x1, y2 - y1);
    const [dx, dy] = [(x2 - x1) / lejos, (y2 - y1) / lejos];
    // En una unión vertical, el peso va a un lado: debajo del nodo puede haber un dato.
    const [mx, my] = [(x1 + x2) / 2 + (conDatos && Math.abs(dx) < 0.3 ? 14 : 0), (y1 + y2) / 2];
    return `<path class="union${resaltada(u) ? ' resaltada' : ''}" d="M${x1 + dx * RADIO} ${y1 + dy * RADIO}L${x2 - dx * (RADIO + 3)} ${y2 - dy * (RADIO + 3)}"${dirigido ? ` marker-end="url(#${punta})"` : ''}/>${
      u.peso === undefined ? '' : `<text class="peso" x="${mx}" y="${my}">${escapar(u.peso)}</text>`}`;
  }).join('');
  const circulos = nodos.map(([n]) => {
    const [x, y] = punto(n);
    const abajo = dato(n);
    return `<g class="nodo-grafo ${clase(n)}"><circle cx="${x}" cy="${y}" r="${RADIO}"/><text x="${x}" y="${y}">${escapar(n)}</text>${abajo === null ? '' : `<text class="nodo-dato" x="${x}" y="${y + RADIO + 13}">${escapar(abajo)}</text>`}</g>`;
  }).join('');
  const ancho = (Math.max(...xs) - x0) * PASO.x + 60;
  const alto = (Math.max(...ys) - y0) * pasoY + (conDatos ? 70 : 52);
  const dicho = `Grafo. ${uniones.map((u) => `${u.de} ${dirigido ? 'lleva a' : 'con'} ${u.a}${u.peso === undefined ? '' : ` (${u.peso})`}`).join(', ')}`;
  return dibujo('grafo', ancho, alto, dicho, `<defs><marker id="${punta}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0.500L7.500 4L0 7.500Z"/></marker></defs>${lineas}${circulos}`);
}

/** El grafo como va el algoritmo: dónde está, lo que ya terminó y lo que espera. */
export function grafoEnMarcha(valor, vista, buscar) {
  const nombra = (v, n) => {
    if (v === undefined) return false;
    if (typeof v === 'string') return suelto(v) === n;
    const textos = v.conjunto ?? v.pares?.map(([k]) => k) ?? datosDe(v)?.map(enTexto) ?? [];
    return textos.some((t) => suelto(t) === n || t.includes(`'${n}'`) || new RegExp(`[(, ]${n.replace(/[^\p{L}\d]/gu, '\\$&')}[,)]`, 'u').test(t));
  };
  const datos = new Map((buscar(vista.dato)?.pares ?? []).map(([k, x]) => [suelto(k), enTexto(x)]));
  const anterior = new Map((buscar(vista.viene)?.pares ?? []).map(([k, x]) => [suelto(k), suelto(enTexto(x))]));
  return dibujarGrafo({ lugares: vista.lugares, uniones: unionesDe(valor, vista.dirigido), dirigido: vista.dirigido }, {
    clase: (n) => (nombra(buscar(vista.actual), n) ? 'aqui' : nombra(buscar(vista.hecho), n) && !nombra(buscar(vista.espera), n) ? 'hecho' : nombra(buscar(vista.espera), n) ? 'espera' : ''),
    dato: (n) => (vista.dato ? (datos.get(n) === 'inf' ? '∞' : datos.get(n) ?? '') : null),
    resaltada: (u) => anterior.get(u.a) === u.de || (!vista.dirigido && anterior.get(u.de) === u.a),
  });
}

// ----------------------------------------------------------------- árboles

function dibujarArbol(raiz, dicho) {
  let columna = 0;
  const [nodos, lineas] = [[], []];
  // Con textos largos, cada nodo es una píldora y las columnas se separan.
  const mitad = (n) => Math.max(RADIO, n.texto.length * 4.3 + 9);
  const mayor = (n) => (n ? Math.max(mitad(n), ...n.hijos.map(mayor)) : 0);
  const [borde, ancho] = [mayor(raiz) + 6, Math.max(40, mayor(raiz) * 1.25)];
  const poner = (n, piso) => {
    if (!n) return null;
    const izq = poner(n.hijos[0], piso + 1);
    const yo = { ...n, x: columna++ * ancho + borde, y: piso * 58 + 24 };
    const der = poner(n.hijos[1], piso + 1);
    // Un único hijo queda a su lado, para que se vea de qué lado está.
    for (const hijo of [izq, der].filter(Boolean)) lineas.push(`<path class="union" d="M${yo.x} ${yo.y}L${hijo.x} ${hijo.y}"/>`);
    nodos.push(yo);
    return yo;
  };
  poner(raiz, 0);
  const piso = Math.max(...nodos.map((n) => n.y));
  return dibujo('grafo', (columna - 1) * ancho + borde * 2, piso + 24, dicho, lineas.join('') + nodos.map((n) =>
    `<g class="nodo-grafo ${n.clase}"><rect x="${n.x - mitad(n)}" y="${n.y - RADIO}" width="${mitad(n) * 2}" height="${RADIO * 2}" rx="${RADIO}"/><text x="${n.x}" y="${n.y}">${escapar(n.texto)}</text></g>`).join(''));
}

/** Un montículo es una lista que se lee como árbol: los hijos de `i` están en `2i + 1` y `2i + 2`. */
export function monton(valor, { antes, marcas = {} } = {}) {
  const datos = datosDe(valor);
  const previos = datosDe(antes);
  const armar = (i) => (i < datos.length ? {
    texto: enTexto(datos[i]),
    clase: Object.values(marcas).some((m) => Number(m) === i) ? 'aqui' : previos && !igual(previos[i], datos[i]) ? 'espera' : '',
    hijos: [armar(2 * i + 1), armar(2 * i + 2)],
  } : null);
  return datos.length ? dibujarArbol(armar(0), `Montículo: ${enTexto(valor)}`) : h('p.casillas-vacia', null, 'Vacío');
}

const primerDato = (o) => Object.values(o.datos).find((x) => typeof x === 'string') ?? '';

/** Un árbol hecho con objetos que tienen `izquierda` y `derecha`. */
export function arbol(valor, senalados) {
  const armar = (o) => (o?.objeto ? { texto: suelto(primerDato(o)), clase: senalados.has(o.id) ? 'aqui' : '', hijos: [armar(o.datos.izquierda), armar(o.datos.derecha)] } : null);
  return valor?.objeto ? dibujarArbol(armar(valor), 'Árbol') : h('p.casillas-vacia', null, 'Vacío');
}

/** Una cadena de objetos, cada uno con su `siguiente`. `nombres` dice qué variables señalan a cada uno. */
export function cadena(valor, nombres) {
  const eslabones = [];
  for (let o = valor; o?.objeto; o = o.datos.siguiente) eslabones.push(o);
  return h('ol.cadena', null, eslabones.map((o) => h('li', { clase: nombres.has(o.id) ? 'senalada' : '' },
    h('span.casilla', null, primerDato(o)), nombres.has(o.id) && h('span.casilla-marca', null, nombres.get(o.id).join(', ')))), h('li.cadena-fin', null, h('span.casilla', null, 'None')));
}

// -------------------------------------------------- escritos en una lección

/** Las listas de una lección, una por línea: `Vuelta 1: 3 8 12 | i=0 j=2 | tramo 0 1 | hechas 2 2`. Un `*` resalta una casilla. */
export function casillasFijas(texto) {
  return h('div.casillas-fijas', null, texto.trim().split('\n').map((linea) => {
    const [, titulo, resto] = linea.match(/^(?:(.+?): )?(.*)$/);
    const [datos, ...notas] = resto.split('|').map((p) => p.trim());
    const marcas = {};
    const zonas = {};
    for (const nota of notas) {
      const zona = nota.match(/^(tramo|hechas) (\d+) (\d+)$/);
      if (zona) zonas[zona[1]] = [Number(zona[2]), Number(zona[3])];
      else for (const m of nota.split(' ')) { const [n, lugar] = m.split('='); if (!/^\d+$/.test(lugar)) throw new Error(`No entiendo esta marca: ${m}`); marcas[n] = lugar; }
    }
    const valores = datos.split(/\s+/).filter(Boolean);
    const lista = casillas({ lista: valores.map((d) => d.replace(/\*$/, '')) }, { marcas, tramo: zonas.tramo, listas: zonas.hechas && ((i) => i >= zonas.hechas[0] && i <= zonas.hechas[1]) });
    valores.forEach((d, i) => { if (d.endsWith('*')) lista.children[i].classList.add('senalada'); });
    return h('div', null, titulo && h('p.casillas-titulo', null, enLinea(titulo)), lista);
  }));
}

/** Un árbol escrito por pisos, como un montículo: `8 3 10 1 6 - 14`. El guion es un hueco y `*` resalta. */
export function arbolFijo(texto) {
  const datos = texto.trim().split(/\s+/);
  const armar = (i) => (i < datos.length && datos[i] !== '-' ? { texto: datos[i].replace(/\*$/, ''), clase: datos[i].endsWith('*') ? 'aqui' : '', hijos: [armar(2 * i + 1), armar(2 * i + 2)] } : null);
  return dibujarArbol(armar(0), `Árbol por pisos: ${datos.join(' ').replace(/\*/g, '')}`);
}

/** Una prueba de escritorio: las variables que cambian en cada línea. Las casillas con `?` son para completar. */
export function leerRastro(texto) {
  const [columnas, ...filas] = texto.trim().split('\n').map((l) => l.split('|').map((c) => c.trim()));
  return { columnas, filas: filas.map((f) => f.map((c) => ({ valor: c.replace(/^\?/, ''), falta: c.startsWith('?') }))) };
}

/** `casilla(celda, i, j)` puede poner otra cosa en vez del valor. */
export function tablaRastro({ columnas, filas }, casilla = (c) => c.valor) {
  return h('div.cuadricula-marco.rastro', { tabindex: '0', role: 'group', 'aria-label': 'Prueba de escritorio' }, h('table', null,
    h('thead', null, h('tr', null, columnas.map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', null, filas.map((f, i) => h('tr', null, f.map((c, j) => h(j ? 'td' : 'th', j ? null : { scope: 'row' }, casilla(c, i, j))))))));
}

// ------------------------------------------------------------- crecimiento

const CURVAS = {
  1: () => 1, 'log n': (n) => Math.log2(n), n: (n) => n, 'n log n': (n) => n * Math.log2(n), 'n²': (n) => n * n, '2ⁿ': (n) => 2 ** n,
};

/** Cómo crecen los pasos con los datos. Una línea por curva; la que lleva `*` se resalta. */
export function crecimiento(texto) {
  const lineas = texto.trim().split('\n').map((l) => l.trim());
  const [datos, pasos] = lineas.find((l) => l.startsWith('hasta ')).match(/\d+/g).map(Number);
  const curvas = lineas.filter((l) => !l.startsWith('hasta ')).map((l) => ({ nombre: l.replace(/^\* /, ''), fuerte: l.startsWith('* ') }));
  const [ancho, alto, izq, abajo, der] = [560, 300, 46, 262, 82];
  const x = (n) => izq + ((n - 1) / (datos - 1)) * (ancho - izq - der);
  const y = (p) => abajo - (p / pasos) * (abajo - 16);
  const nombres = []; // la altura de los que ya se escribieron, para que no se pisen
  const trazos = curvas.map(({ nombre, fuerte }) => {
    const f = CURVAS[nombre];
    if (!f) throw new Error(`No conozco la curva ${nombre}`);
    const puntos = [];
    for (let k = 0; k <= 200; k++) {
      const n = 1 + ((datos - 1) * k) / 200;
      if (f(n) > pasos) break;
      puntos.push([x(n), y(f(n))]);
    }
    const [fx, fy] = puntos.at(-1);
    let altura = fy + (f(datos) > pasos ? 2 : 0);
    while (nombres.some(([nx, ny]) => Math.abs(nx - fx) < 50 && Math.abs(ny - altura) < 16)) altura -= 2;
    nombres.push([fx, altura]);
    return `<path class="curva${fuerte ? ' fuerte' : ''}" d="M${puntos.map((p) => p.map((c) => c.toFixed(1)).join(' ')).join('L')}"/><text class="curva-nombre${fuerte ? ' fuerte' : ''}" x="${(fx + 8).toFixed(1)}" y="${altura.toFixed(1)}">${nombre}</text>`;
  }).join('');
  const marcas = [0, 0.5, 1].map((p) => `<path class="guia" d="M${izq} ${y(pasos * p)}H${ancho - der}"/><text class="eje" x="${izq - 8}" y="${y(pasos * p)}" text-anchor="end">${Math.round(pasos * p)}</text>`).join('');
  return dibujo('crecimiento', ancho, alto, `Pasos según la cantidad de datos, para ${curvas.map((c) => c.nombre).join(', ')}`,
    `${marcas}<text class="eje" x="${x(1)}" y="${abajo + 18}">1</text><text class="eje" x="${x(datos)}" y="${abajo + 18}" text-anchor="end">${datos} datos</text><text class="eje" x="${izq}" y="9">Pasos</text>${trazos}`);
}
