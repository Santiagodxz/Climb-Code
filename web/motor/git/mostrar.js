// Cómo se ven en la terminal los cambios, los resúmenes y los commits.
import { contar, parecidos, trozos } from './diferencias.js';
import { fechaLarga, porNombre, titulo } from './objetos.js';
import { compararMapas, corto } from './repositorio.js';

/**
 * Los cambios entre dos conjuntos de archivos. Un archivo borrado y otro nuevo
 * que se parecen al menos a la mitad cuentan como un cambio de nombre.
 */
export function cambiosEntre(repo, antes, despues, { rutas = null } = {}) {
  let lista = compararMapas(antes, despues).filter((c) => !rutas || rutas(c.ruta));
  const texto = (h) => repo.almacen.texto(h);
  const nuevos = lista.filter((c) => c.tipo === 'nuevo');
  const parejas = lista.filter((c) => c.tipo === 'borrado').flatMap((b) => nuevos.map((n) => ({ b, n, igual: parecidos(texto(b.antes), texto(n.despues)) })))
    .filter((p) => p.igual >= 50 && texto(p.b.antes)).sort((x, y) => y.igual - x.igual);
  const usados = new Set();
  for (const { b, n, igual } of parejas) {
    if (usados.has(b) || usados.has(n)) continue;
    usados.add(b).add(n);
    lista.push({ ruta: n.ruta, desde: b.ruta, tipo: 'renombrado', antes: b.antes, despues: n.despues, igual });
  }
  lista = lista.filter((c) => !usados.has(c));
  return lista.sort((a, b) => porNombre(a.ruta, b.ruta));
}

const NADA = '0000000';

/** Un cambio completo, como lo muestra `git diff`. */
export function parche(repo, c) {
  const [antes, despues] = [c.antes, c.despues].map((h) => repo.almacen.texto(h));
  const [a, b] = [c.desde ?? c.ruta, c.ruta];
  const lineas = [`diff --git a/${a} b/${b}`];
  if (c.tipo === 'nuevo') lineas.push('new file mode 100644');
  if (c.tipo === 'borrado') lineas.push('deleted file mode 100644');
  if (c.desde) lineas.push(`similarity index ${c.igual}%`, `rename from ${a}`, `rename to ${b}`);
  if (antes !== despues || !c.antes || !c.despues) {
    lineas.push(`index ${c.antes ? corto(c.antes) : NADA}..${c.despues ? corto(c.despues) : NADA}${c.antes && c.despues ? ' 100644' : ''}`);
  }
  const partes = trozos(antes, despues);
  if (partes.length) lineas.push(`--- ${c.antes ? `a/${a}` : '/dev/null'}`, `+++ ${c.despues ? `b/${b}` : '/dev/null'}`, ...partes.flat());
  return lineas;
}

/** `carpeta/{viejo => nuevo}`: lo que no cambia de un nombre se escribe una sola vez. */
export function cambioDeNombre(a, b) {
  let inicio = 0;
  for (let i = 0; i < Math.min(a.length, b.length) && a[i] === b[i]; i++) if (a[i] === '/') inicio = i + 1;
  let fin = 0;
  for (let i = 1; i <= Math.min(a.length, b.length) - Math.max(0, inicio - 1) && a.at(-i) === b.at(-i); i++) if (a.at(-i) === '/') fin = i;
  if (!inicio && !fin) return `${a} => ${b}`;
  const medio = (t) => t.slice(inicio, Math.max(inicio, t.length - fin));
  return `${a.slice(0, inicio)}{${medio(a)} => ${medio(b)}}${fin ? a.slice(a.length - fin) : ''}`;
}

const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export function totales(cambios, mas, menos) {
  const partes = [` ${cuantos(cambios, 'file changed', 'files changed')}`];
  if (mas || !menos) partes.push(cuantos(mas, 'insertion(+)', 'insertions(+)'));
  if (menos || !mas) partes.push(cuantos(menos, 'deletion(-)', 'deletions(-)'));
  return partes.join(', ');
}

/** La lista de archivos con sus barras de más y menos. */
export function estadistica(repo, cambios) {
  if (!cambios.length) return [];
  const filas = cambios.map((c) => ({
    nombre: c.desde ? cambioDeNombre(c.desde, c.ruta) : c.ruta,
    ...contar(repo.almacen.texto(c.antes), repo.almacen.texto(c.despues)),
  }));
  const mayor = Math.max(...filas.map((f) => f.mas + f.menos));
  const nombre = Math.max(...filas.map((f) => f.nombre.length));
  const numero = String(mayor).length;
  const barras = Math.min(mayor, 80 - nombre - numero - 6);
  const medir = (n) => (mayor <= barras || !n ? n : 1 + Math.floor((n * (barras - 1)) / mayor));
  const dibujar = ({ mas, menos }) => {
    if (mayor <= barras) return '+'.repeat(mas) + '-'.repeat(menos);
    let total = medir(mas + menos);
    if (total < 2 && mas && menos) total = 2;
    const [una, otra] = mas < menos ? [medir(mas), total - medir(mas)] : [total - medir(menos), medir(menos)];
    return '+'.repeat(una) + '-'.repeat(otra);
  };
  return [
    ...filas.map((f) => ` ${f.nombre.padEnd(nombre)} | ${String(f.mas + f.menos).padStart(numero)} ${dibujar(f)}`.trimEnd()),
    totales(filas.length, filas.reduce((n, f) => n + f.mas, 0), filas.reduce((n, f) => n + f.menos, 0)),
  ];
}

/** Lo que aparece, desaparece o cambia de nombre. */
export const resumenDeArchivos = (cambios) => cambios.flatMap((c) => ({
  nuevo: [` create mode 100644 ${c.ruta}`],
  borrado: [` delete mode 100644 ${c.ruta}`],
  renombrado: [` rename ${cambioDeNombre(c.desde ?? '', c.ruta)} (${c.igual}%)`],
}[c.tipo] ?? []));

/** Solo la última línea de la estadística, como después de un commit. */
export function resumenCorto(repo, cambios) {
  if (!cambios.length) return [];
  const suma = cambios.map((c) => contar(repo.almacen.texto(c.antes), repo.almacen.texto(c.despues)));
  return [totales(cambios.length, suma.reduce((n, s) => n + s.mas, 0), suma.reduce((n, s) => n + s.menos, 0)), ...resumenDeArchivos(cambios)];
}

/** Los nombres que apuntan a cada commit: `HEAD -> main, tag: v1.0, origin/main`. */
export function adornos(repo) {
  const de = new Map();
  const agregar = (hash, nombre) => {
    if (!hash) return;
    const commit = repo.commit(hash).hash;
    de.set(commit, [...(de.get(commit) ?? []), nombre]);
  };
  agregar(repo.actual, repo.rama ? `HEAD -> ${repo.rama}` : 'HEAD');
  for (const t of repo.etiquetas().reverse()) agregar(repo.refs.get(`refs/tags/${t}`), `tag: ${t}`);
  if (repo.guardados.length) agregar(repo.guardados[0].hash, 'refs/stash');
  for (const r of repo.remotas().reverse()) agregar(repo.refs.get(`refs/remotes/${r}`), r);
  for (const r of repo.ramas().reverse()) if (r !== repo.rama) agregar(repo.ramaEn(r), r);
  return de;
}

export const entreParentesis = (nombres) => (nombres?.length ? ` (${nombres.join(', ')})` : '');

/** La cabecera y el mensaje de un commit, como en `git log`. */
export function encabezado(repo, hash, nombres) {
  const c = repo.commit(hash);
  return [
    `commit ${hash}${entreParentesis(nombres)}`,
    ...(c.padres.length > 1 ? [`Merge: ${c.padres.map(corto).join(' ')}`] : []),
    `Author: ${c.autor.nombre} <${c.autor.correo}>`,
    `Date:   ${fechaLarga(c.autor.fecha)}`,
    '',
    ...mensajeConSangria(c.mensaje),
  ];
}

/** Un tabulador llega hasta la siguiente columna que sea múltiplo de 8. */
const sinTabuladores = (linea) => linea.replace(/([^\t]*)\t/g, (_, antes) => antes + ' '.repeat(8 - ([...antes].length % 8)));

export const mensajeConSangria = (mensaje) => mensaje.replace(/\n+$/, '').split('\n').map((l) => `    ${sinTabuladores(l)}`);

/** Lo que cambió un commit frente a su primer padre. */
export const cambiosDe = (repo, hash, opciones) => cambiosEntre(repo, repo.enCommit(repo.commit(hash).padres[0] ?? null), repo.enCommit(hash), opciones);

export const rotulo = (repo, hash) => `${corto(hash)} ${titulo(repo.commit(hash))}`;
