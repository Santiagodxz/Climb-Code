// Un guion: varias acciones seguidas, como las que preparan un reto o muestran un ejemplo.
import { correr } from './consola.js';
import { enGitHub } from './github.js';
import { Mundo, PASO } from './mundo.js';

const UNIDADES = { minuto: 60, hora: 3600, dia: 86400, semana: 604800 };
const sinTilde = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const EDITA = /^edita (\S+) <<(\w+)\n([\s\S]*)$/;
const EN_GITHUB = /^En GitHub(?:, (\S+))?: ([\s\S]+)$/;

/**
 * Separa un guion en acciones. Una acción ocupa varias líneas si tiene un `<<FIN` o unas comillas
 * abiertas. `edita notas.txt <<FIN` es un archivo que se guarda en el editor, { archivo, texto }, y
 * `En GitHub: …` o `En GitHub, Rosa: …`, algo que se hace en esa página: { github, quien }.
 */
export function enAcciones(texto) {
  const lineas = texto.split('\n');
  const acciones = [];
  while (lineas.length) {
    let accion = lineas.shift();
    if (!accion.trim() || accion.startsWith('#')) continue;
    const marca = accion.match(/<<-?\s*['"]?(\w+)/)?.[1];
    if (marca) while (lineas.length && lineas[0] !== marca) accion += `\n${lineas.shift()}`;
    if (marca && lineas.length) accion += `\n${lineas.shift()}`;
    if (!marca) while (lineas.length && comillaAbierta(accion)) accion += `\n${lineas.shift()}`;
    const edita = accion.match(EDITA);
    const github = accion.match(EN_GITHUB);
    if (edita) acciones.push({ archivo: edita[1], texto: edita[3].replace(new RegExp(`^${edita[2]}$`, 'm'), '') });
    else if (github) acciones.push({ github: github[2], ...(github[1] && { quien: sinTilde(github[1]) }) });
    else acciones.push(accion);
  }
  return acciones;
}

function comillaAbierta(texto) {
  let abierta = null;
  for (let i = 0; i < texto.length; i++) {
    if (texto[i] === '\\' && abierta !== "'") i++;
    else if (abierta ? texto[i] === abierta : texto[i] === '"' || texto[i] === "'") abierta = abierta ? null : texto[i];
  }
  return Boolean(abierta);
}

/** Lo que no es una orden de la terminal: quién está y cuánto tiempo pasa. */
function deLaEscena(accion) {
  const quien = accion.match(/^soy (\S+)$/);
  if (quien) return (mundo) => mundo.ser(sinTilde(quien[1]));
  const tiempo = accion.match(/^pasan? (\d+|una?) (\S+?)s?$/);
  if (tiempo) return (mundo) => { mundo.ahora += (Number(tiempo[1]) || 1) * UNIDADES[sinTilde(tiempo[2])]; };
  return null;
}

/** Hace una acción: una orden, algo de la escena, un archivo que se guardó en el editor o algo en GitHub. */
export function hacer(mundo, accion) {
  Object.assign(mundo, { aparte: false, abrir: null, limpiar: false });
  if (accion.archivo) {
    mundo.escribir(mundo.completar(accion.archivo), accion.texto);
    return { partes: [], codigo: 0 };
  }
  mundo.ahora += PASO;
  if (accion.github) {
    const yo = mundo.persona;
    if (accion.quien) mundo.persona = mundo.personas[accion.quien];
    try { enGitHub(mundo, accion.github); } finally { mundo.persona = yo; }
    return { partes: [], codigo: 0, escena: true };
  }
  const escena = deLaEscena(accion);
  if (escena) { escena(mundo); return { partes: [], codigo: 0, escena: true }; }
  return correr(mundo, accion);
}

/** Un equipo recién preparado con las acciones de un guion. Un error en el guion es un error de la lección. */
export function preparado(guion = '') {
  const mundo = new Mundo();
  for (const accion of enAcciones(guion)) {
    const r = hacer(mundo, accion);
    if (r.nota) throw new Error(`«${accion}»: ${r.nota}`);
  }
  mundo.usadas = [];
  mundo.respuesta = null;
  return mundo;
}

export const enTexto = (partes) => partes.map((p) => p.texto).join('');
