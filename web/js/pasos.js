// Sigue un programa línea por línea: qué hace cada una y cómo queda la memoria.
import { h, icono, codigoPintado, enLinea, salida } from './formato.js';
import { arbol, cadena, casillas, cuadricula, enTexto, esCuadricula, grafoEnMarcha, monton, pares } from './dibujos.js';
import { tarjetaError } from './mensajes.js';

/**
 * Cómo se dibuja cada variable, una instrucción por línea. Sin ella, las listas
 * son casillas y lo que señalan sus posiciones sale del programa.
 * - `barras datos`: el alto de cada dato es su valor. `monton datos`: se ve como árbol.
 * - `tramo datos izq der`: se atenúa lo que está fuera. `hechas datos < i`: ya están en su lugar.
 * - `titulos tabla uno otro`: las filas y columnas llevan las letras de esos textos.
 * - `oculta uno otro`: no se muestran.
 * - `grafo mapa actual=nodo hecho=vistos espera=cola dato=costo viene=anterior`, con el
 *   lugar de cada nodo (`A 0 0`) y `dirigido` si las uniones van en un solo sentido.
 */
export function leerVista(texto) {
  const vista = { barras: [], monton: [], oculta: [], tramo: {}, hechas: {}, titulos: {}, lugares: {} };
  for (const linea of (texto ?? '').split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [que, nombre, ...resto] = linea.split(/\s+/);
    if (/^-?[\d.]+ -?[\d.]+$/.test([nombre, ...resto].join(' '))) vista.lugares[que] = { x: Number(nombre), y: Number(resto[0]) };
    else if (que === 'grafo') Object.assign(vista, { grafo: nombre }, Object.fromEntries(resto.map((r) => r.split('='))));
    else if (que === 'dirigido') vista.dirigido = true;
    else if (Array.isArray(vista[que])) vista[que].push(nombre, ...resto);
    else if (que in vista) vista[que][nombre] = resto;
    else throw new Error(`No entiendo esta línea de la vista: ${linea}`);
  }
  return vista;
}

const tieneHijos = (v) => Boolean(v?.objeto) && ('izquierda' in v.datos || 'derecha' in v.datos);
const tieneSiguiente = (v) => Boolean(v?.objeto) && 'siguiente' in v.datos;
const enlazado = (v) => tieneHijos(v) || tieneSiguiente(v);

/** Un objeto propio se ve por dentro: `pila.datos`. Los que forman cadenas y árboles se dibujan enteros. */
const abrir = (variables) => Object.entries(variables).flatMap(([nombre, v]) =>
  (v?.objeto && !enlazado(v) ? abrir(v.datos).map(([dentro, x]) => [`${nombre}.${dentro}`, x]) : [[nombre, v]]));

/** Los objetos a los que se llega desde uno. */
function alcanza(v, ids = new Set()) {
  if (!v?.objeto || ids.has(v.id)) return ids;
  ids.add(v.id);
  for (const x of Object.values(v.datos)) alcanza(x, ids);
  return ids;
}

/** Las cadenas y los árboles, cada uno una sola vez aunque lo señalen varias variables. */
function dibujarEnlazados(marcos) {
  const todas = marcos.flatMap((m) => abrir(m.variables)).filter(([, v]) => enlazado(v)).map(([nombre, v]) => ({ nombre, v, ids: alcanza(v) }));
  const enUso = abrir(marcos.at(-1).variables).filter(([, v]) => enlazado(v));
  const vistos = new Set();
  return todas.sort((a, b) => b.ids.size - a.ids.size).flatMap(({ nombre, v, ids }) => {
    if (vistos.has(v.id)) return [];
    for (const id of ids) vistos.add(id);
    const quienes = new Map();
    for (const [quien, x] of enUso) if (ids.has(x.id)) quienes.set(x.id, [...(quienes.get(x.id) ?? []), quien]);
    return dato(tieneHijos(v) ? (enUso.map(([n]) => n).filter((n) => n !== nombre).join(', ') || nombre) : nombre, tieneHijos(v) ? arbol(v, new Set(quienes.keys())) : cadena(v, quienes));
  });
}

const dato = (nombre, ...cuerpo) => h('div.dato', null, h('p.dato-de', null, h('code', null, nombre)), ...cuerpo);

const COMPARA = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };

/** Cómo se ve la memoria en un paso. */
function dibujarEstado(paso, previo, { vista, marcas }) {
  const marcos = paso.estado;
  const activo = marcos.at(-1);
  const antesDe = previo?.estado[marcos.length - 1]?.nombre === activo.nombre ? previo.estado[marcos.length - 1].variables : {};
  // Se busca desde la función que se ejecuta hacia las que la llamaron.
  const buscarEn = (estado) => (nombre) => [...(estado ?? [])].reverse().map((m) => Object.fromEntries(abrir(m.variables))[nombre]).find((v) => v !== undefined);
  const buscar = buscarEn(marcos);
  const numero = (escrito) => {
    const [, nombre, mas = '0'] = escrito.match(/^(.+?)([+-]\d+)?$/);
    return Number(buscar(nombre) ?? nombre) + Number(mas);
  };

  const VER = (nombre, v) => {
    const antes = Object.fromEntries(abrir(antesDe))[nombre] ?? undefined;
    const senala = Object.fromEntries(Object.entries(marcas[nombre] ?? {}).map(([quien, que]) => [quien, { que, vale: buscar(quien) }]).filter(([, s]) => /^-?\d+$/.test(s.vale)));
    if (esCuadricula(v)) {
      const lugar = (que) => Object.values(senala).find((s) => s.que === que)?.vale;
      const [filas, columnas] = (vista.titulos[nombre] ?? []).map((t) => {
        const letras = buscar(t) ?? '-';
        return letras === '-' ? null : typeof letras === 'string' ? ['', ...letras.slice(1, -1)] : ['', ...(letras.lista ?? []).map(enTexto)];
      });
      return cuadricula(v, { antes, fila: lugar('fila') ?? lugar('lugar'), columna: lugar('columna'), filas, columnas });
    }
    const suyas = Object.fromEntries(Object.entries(senala).map(([quien, s]) => [quien, s.vale]));
    if (vista.monton.includes(nombre)) return [monton(v, { antes, marcas: suyas }), casillas(v, { antes })];
    if (v.lista || v.cola || v.tupla) {
      const tramo = vista.tramo[nombre]?.map(numero);
      const [signo, tope] = vista.hechas[nombre] ?? [];
      return casillas(v, { antes, marcas: suyas, tramo: tramo?.every(Number.isFinite) ? tramo : undefined, listas: signo && ((i) => COMPARA[signo](i, numero(tope))), barras: vista.barras.includes(nombre) });
    }
    return pares(v, antes);
  };

  const quedan = (m) => abrir(m.variables).filter(([n, v]) => !vista.oculta.includes(n) && n !== vista.grafo && !enlazado(v));
  const sueltas = quedan(activo).filter(([, v]) => typeof v === 'string');
  const otras = quedan(activo).filter(([, v]) => typeof v !== 'string');
  const deGrafo = vista.grafo && buscar(vista.grafo);
  // Lo que se dibuja a propósito se ve siempre, aunque sea de otra función.
  const deAfuera = [...vista.barras, ...vista.monton, ...Object.keys(vista.titulos)].filter((n) => !otras.some(([o]) => o === n) && buscar(n) && typeof buscar(n) !== 'string');
  const esperan = marcos.slice(0, -1).map((m) => [m.nombre || 'Programa', quedan(m).filter(([n]) => !deAfuera.includes(n))]).filter(([nombre, v]) => nombre !== 'Programa' || v.length);
  return [
    esperan.length > 0 && h('ol.llamadas', { 'aria-label': 'Llamadas que esperan' }, esperan.map(([nombre, v]) =>
      h('li', null, h('strong', null, nombre), ' ', v.map(([n, x]) => h('span', null, `${n} = ${enTexto(x)}`))))),
    activo.nombre && h('p.llamada-activa', null, h('strong', null, activo.nombre)),
    sueltas.length > 0 && h('dl.valores', null, sueltas.map(([n, v]) => h('div', { clase: antesDe[n] !== v ? 'cambio' : '' }, h('dt', null, n), h('dd', null, v === 'inf' ? '∞' : v)))),
    deGrafo && grafoEnMarcha(deGrafo, vista, buscar),
    deAfuera.map((n) => dato(n, VER(n, buscar(n)))),
    otras.map(([n, v]) => dato(n, VER(n, v))),
    dibujarEnlazados(marcos),
  ];
}

const CONDICION = /^(if|elif|while|si|mientras|hasta\s+que)\b/i;
const CICLO = /^(for|para)\b/i;

/** Lo que pasó en un paso, en una frase. */
function contar(pasos, i, lineas, texto) {
  const paso = pasos[i];
  const previo = pasos[i - 1];
  if (!previo) return 'Antes de empezar.';
  const frases = [];
  if ('vuelve' in paso) frases.push(paso.vuelve === null ? `\`${paso.de}\` termina.` : `\`${paso.de}\` devuelve \`${paso.vuelve}\`.`);
  const [marco, antes] = [paso.estado, previo.estado];
  const linea = lineas[paso.linea - 1].trim();
  const sigue = pasos[i + 1]?.linea;
  if (marco.length > antes.length) {
    const datos = Object.entries(marco.at(-1).variables).map(([n, v]) => `\`${n} = ${enTexto(v)}\``);
    frases.push(`Llama a \`${marco.at(-1).nombre}\`${datos.length ? ` con ${datos.join(' y ')}` : ''}.`);
  } else if (marco.length === antes.length) {
    const [ahora, tenia] = [marco.at(-1).variables, antes.at(-1).variables];
    for (const [n, v] of Object.entries(ahora)) {
      const [uno, otro] = [enTexto(v), tenia[n] === undefined ? null : enTexto(tenia[n])];
      if (uno === otro) continue;
      if (typeof v !== 'string' || uno.length > 30) frases.push(otro === null ? `Crea \`${n}\`.` : `Cambia \`${n}\`.`);
      else frases.push(otro === null ? `\`${n}\` vale \`${uno}\`.` : `\`${n}\` pasa de \`${otro}\` a \`${uno}\`.`);
    }
  }
  if (paso.salida > previo.salida && !/^(leer|\w+ = .*input)/i.test(linea)) frases.push(`Muestra «${texto.slice(previo.salida, paso.salida).trim()}».`);
  if (!frases.length && marco.length === antes.length && !('vuelve' in paso)) {
    const cuerpo = lineas.findIndex((l, n) => n >= paso.linea && l.trim() && !/^\s*(#|\/\/)/.test(l)) + 1;
    if (/^hasta/i.test(linea)) frases.push(sigue && sigue < paso.linea ? 'No se cumple: se repite.' : 'Se cumple: termina el ciclo.');
    else if (CONDICION.test(linea)) frases.push(sigue === cuerpo ? 'La condición se cumple.' : 'La condición no se cumple.');
    else if (CICLO.test(linea)) frases.push('Ya no queda nada por recorrer: termina el ciclo.');
  }
  return frases.join(' ') || 'Sigue con la próxima línea.';
}

/** El recorrido de un programa, con sus controles. `informe` es lo que anotó el motor. */
export function crearPasos({ pasos, salida: texto, error, cortado, marcas }, { codigo, lenguaje, vista, nombre }) {
  if (!pasos.length) return h('div', null, error && tarjetaError(error, nombre));
  const lineas = codigo.split('\n');
  const contexto = { vista: leerVista(vista), marcas };
  const ultimo = pasos.length - 1;
  let i = 0;

  const pintado = codigoPintado(codigo, lenguaje, { numerado: true });
  pintado.classList.add('paso-codigo');
  const frase = h('p.paso-frase', { 'aria-live': 'polite' });
  const memoria = h('div.paso-memoria');
  const cuenta = h('span.paso-cuenta');
  const atras = h('button.boton-icono', { type: 'button', 'aria-label': 'Paso anterior', onclick: () => ir(i - 1) }, icono('atras'));
  const siguiente = h('button.boton.paso-siguiente', { type: 'button', onclick: () => ir(i + 1) }, 'Siguiente');
  const barra = h('input.paso-barra', { type: 'range', min: '0', max: String(ultimo), value: '0', 'aria-label': 'Paso', oninput: () => ir(Number(barra.value)) });

  function ir(n) {
    i = Math.max(0, Math.min(ultimo, n));
    const paso = pasos[i];
    const enFoco = document.activeElement;
    barra.value = String(i);
    barra.style.setProperty('--avance', ultimo ? i / ultimo : 1);
    atras.disabled = i === 0;
    siguiente.disabled = i === ultimo;
    if (enFoco?.disabled) (enFoco === siguiente ? atras : siguiente).focus();
    cuenta.textContent = `${i} de ${ultimo}`;
    pintado.style.setProperty('--linea', String((paso.linea ?? 0) - 1));
    pintado.classList.toggle('sin-linea', !paso.linea);
    frase.replaceChildren(...enLinea(contar(pasos, i, lineas, texto)));
    memoria.replaceChildren(...[
      dibujarEstado(paso, pasos[i - 1], contexto),
      texto && salida(texto.slice(0, paso.salida).replace(/\n$/, ''), 'Pantalla'),
      i === ultimo && error && tarjetaError(error, nombre),
      i === ultimo && cortado && h('p.nota', null, `Aquí se detiene: son los primeros ${ultimo} pasos.`),
    ].flat(Infinity).filter(Boolean));
    // El alto solo crece, para que la página no salte de un paso a otro.
    memoria.style.minHeight = `${Math.max(parseFloat(memoria.style.minHeight) || 0, memoria.offsetHeight)}px`;
  }
  ir(0);

  return h('div.paso-a-paso', null, h('div.paso-cuerpo', null,
    pintado,
    h('div.paso-estado', null, h('div.paso-controles', null, atras, barra, cuenta, siguiente), frase, memoria)));
}
