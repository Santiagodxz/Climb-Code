// Lee lo que se escribe después de una orden de Git: opciones, valores y rutas.
import { Fallo } from './repositorio.js';
import { comoExpresion } from './ignorar.js';

/** Git existe y puede hacerlo, pero esta terminal de práctica no. El mensaje es para la persona. */
export class SoloEnTuEquipo extends Error {}

/**
 * `conocidas` dice qué opciones hay: { corto: ['-s', '--short'], mensaje: ['-m', '--message', true] }.
 * Con `true` al final, la opción lleva un valor. Responde { corto: true, mensaje: ['...'], sueltos, tras }.
 */
export function leerOpciones(args, conocidas) {
  const deCada = new Map();
  for (const [nombre, formas] of Object.entries(conocidas)) for (const f of formas) if (f !== true) deCada.set(f, { nombre, conValor: formas.includes(true) });
  const lee = { sueltos: [], tras: null };
  const anotar = ({ nombre, conValor }, valor) => { lee[nombre] = conValor ? [...(lee[nombre] ?? []), valor] : true; };
  const cola = [...args];
  while (cola.length) {
    const a = cola.shift();
    if (a === '--') { lee.tras = cola.splice(0); break; }
    if (a === '-' || !a.startsWith('-')) { lee.sueltos.push(a); continue; }
    const [forma, ...resto] = a.startsWith('--') ? a.split('=') : [a];
    const conIgual = resto.length ? resto.join('=') : null;
    const esta = deCada.get(forma);
    if (esta) {
      if (esta.conValor && conIgual === null && !cola.length) throw new Fallo(`error: ${a.startsWith('--') ? `option \`${a.slice(2)}'` : `switch \`${a.slice(1)}'`} requires a value`, 129);
      anotar(esta, esta.conValor ? conIgual ?? cola.shift() : true);
      continue;
    }
    // Varias letras juntas: -am "mensaje".
    const letra = !a.startsWith('--') && deCada.get(a.slice(0, 2));
    if (!letra) {
      throw new Fallo(a.startsWith('--') ? `error: unknown option \`${forma.slice(2)}'` : `error: unknown switch \`${a[1]}'`, 129);
    }
    if (letra.conValor) anotar(letra, a.slice(2));
    else { anotar(letra, true); cola.unshift(`-${a.slice(2)}`); }
  }
  return lee;
}

/** Las rutas que escribe la persona, contadas desde la carpeta del proyecto. */
export function rutaDesde(repo, ruta) {
  const { mundo, trabajo } = repo;
  const completa = mundo.completar(ruta);
  if (completa === trabajo) return '';
  if (!completa.startsWith(`${trabajo}/`)) throw new Fallo(`fatal: ${ruta}: '${ruta}' is outside repository at '${trabajo}'`);
  return completa.slice(trabajo.length + 1);
}

/** Una función que dice si una ruta está entre las escritas: un archivo, una carpeta o un patrón con `*`. */
export function filtroDe(repo, escritas) {
  const filtros = escritas.map((escrita) => {
    const ruta = rutaDesde(repo, escrita);
    if (/[*?[]/.test(ruta)) { const forma = comoExpresion(ruta.replace(/\*+/g, '**')); return (r) => forma.test(r); }
    return (r) => !ruta || r === ruta || r.startsWith(`${ruta}/`);
  });
  const alguna = (r) => filtros.some((f) => f(r));
  alguna.sinPareja = (rutas) => escritas.find((_, i) => !rutas.some(filtros[i]));
  return alguna;
}
