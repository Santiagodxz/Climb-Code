// Lo que pasa en GitHub: repositorios, issues, pull requests y forks. Cada acción
// se escribe como una frase, y es lo mismo que hacen los botones de la página.
import { Repo } from './repositorio.js';

/** `dueño/nombre` a partir de una dirección con https o con ssh, o null. */
export const leerDireccion = (url) => url.match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/[\w.-]+?)(?:\.git)?\/?$/)?.[1] ?? null;

/** Algo que no se puede hacer en GitHub. El mensaje es para la persona. */
export class NoSePuede extends Error {}

const GITHUB = { nombre: 'GitHub', correo: 'noreply@github.com' };
const CIERRA = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi;

export function crearSitio(mundo, completo) {
  const [dueno, nombre] = completo.split('/');
  const repo = new Repo(mundo, null);
  const sitio = {
    completo, dueno, nombre, repo, forkDe: null,
    asuntos: [], // issues y pull requests comparten los números
    colaboran: new Set(['club-ejemplo'].includes(dueno) ? ['alex-ejemplo', 'rosa-ejemplo', 'teo-ejemplo', 'nubia-ejemplo'] : [dueno]),
    puede: (persona) => sitio.colaboran.has(persona.cuenta),
    get url() { return `https://github.com/${completo}.git`; },
  };
  return sitio;
}

const buscar = (sitio, n, tipo) => {
  const asunto = sitio.asuntos.find((a) => a.numero === Number(n) && (!tipo || a.tipo === tipo));
  if (!asunto) throw new NoSePuede(`No hay ${tipo === 'pull' ? 'una pull request' : tipo === 'issue' ? 'un issue' : 'nada'} con el número ${n}.`);
  return asunto;
};

const exigirPermiso = (mundo, sitio, que) => {
  if (!sitio.puede(mundo.persona)) throw new NoSePuede(`Solo quien cuida \`${sitio.completo}\` puede ${que}.`);
};

/** El repositorio y la rama de donde sale una pull request: `menu` o, desde un fork, `alex-ejemplo:menu`. */
function origenDe(mundo, sitio, escrito) {
  const [cuenta, rama] = escrito.includes(':') ? escrito.split(':') : [null, escrito];
  const de = cuenta && cuenta !== sitio.dueno ? mundo.sitios.get(`${cuenta}/${sitio.nombre}`) : sitio;
  const hash = de?.repo.ramaEn(rama);
  if (!hash) throw new NoSePuede(`La rama \`${escrito}\` no está en GitHub. ¿Falta un \`git push\`?`);
  if (de !== sitio) for (const [h, o] of de.repo.almacen.objetos) sitio.repo.almacen.objetos.set(h, o);
  return { de, rama, hash };
}

/** Cómo va una pull request: qué commits lleva, si se puede unir y cómo quedaría. */
export function verPull(mundo, sitio, pull) {
  if (pull.estado !== 'abierta') return pull.final;
  const { repo } = sitio;
  const { hash } = origenDe(mundo, sitio, pull.desde);
  const base = repo.ramaEn(pull.hacia);
  const comun = repo.comun(base, hash);
  const commits = repo.historia([hash], [base]).reverse();
  const mezcla = repo.mezclar(comun, base, hash, { nuestra: pull.hacia, suya: pull.desde });
  return { hash, base, comun, commits, conflictos: [...mezcla.conflictos.keys()], queda: mezcla.queda };
}

const ACCIONES = [
  [/^crea el repositorio ([\w-]+\/[\w.-]+)( con un README)?$/, (mundo, _, completo, conReadme) => {
    if (mundo.sitios.has(completo)) throw new NoSePuede(`El repositorio \`${completo}\` ya existe.`);
    const sitio = mundo.nuevoSitio(completo);
    if (!conReadme) return;
    const { almacen } = sitio.repo;
    const arbol = almacen.guardarArbol(new Map([['README.md', almacen.guardarTexto(`# ${sitio.nombre}\n`)]]));
    avanzar(sitio, 'main', guardar(mundo, sitio, { arbol, padres: [], mensaje: 'Initial commit\n' }));
  }],
  [/^entra a ([\w-]+\/[\w.-]+)$/, (mundo, _, completo) => {
    if (!mundo.sitios.has(completo)) throw new NoSePuede(`No existe el repositorio \`${completo}\`.`);
    mundo.sitio = mundo.sitios.get(completo);
  }],
  [/^haz un fork de ([\w-]+\/[\w.-]+)$/, (mundo, _, completo) => {
    const original = mundo.sitios.get(completo);
    if (!original) throw new NoSePuede(`No existe el repositorio \`${completo}\`.`);
    const mio = `${mundo.persona.cuenta}/${original.nombre}`;
    if (mundo.sitios.has(mio)) throw new NoSePuede(`Ya tienes un fork: \`${mio}\`.`);
    const sitio = mundo.nuevoSitio(mio);
    sitio.forkDe = completo;
    igualar(original, sitio);
  }],
  [/^sincroniza el fork$/, (mundo, sitio) => {
    const original = mundo.sitios.get(sitio.forkDe);
    if (!original) throw new NoSePuede('Este repositorio no es un fork.');
    const rama = original.repo.cabeza.rama;
    igualar(original, sitio, [rama]);
  }],
  [/^abre una pull request de ([\w./:-]+) a ([\w./-]+) con el título "(.+?)"(?: y el texto "([\s\S]*)")?$/, (mundo, sitio, desde, hacia, titulo, texto = '') => {
    const { hash } = origenDe(mundo, sitio, desde);
    const base = sitio.repo.ramaEn(hacia);
    if (!base) throw new NoSePuede(`La rama \`${hacia}\` no está en GitHub.`);
    if (sitio.asuntos.some((a) => a.tipo === 'pull' && a.estado === 'abierta' && a.desde === desde && a.hacia === hacia)) throw new NoSePuede(`Ya hay una pull request abierta de \`${desde}\` a \`${hacia}\`.`);
    if (sitio.repo.esAncestro(hash, base)) throw new NoSePuede(`No hay nada que comparar: \`${hacia}\` ya tiene todos los commits de \`${desde}\`.`);
    abrir(mundo, sitio, { tipo: 'pull', desde, hacia, titulo, texto });
  }],
  [/^abre un issue con el título "(.+?)"(?: y el texto "([\s\S]*)")?$/, (mundo, sitio, titulo, texto = '') => abrir(mundo, sitio, { tipo: 'issue', titulo, texto })],
  [/^comenta en (?:la pull request|el issue) (\d+): "([\s\S]+)"$/, (mundo, sitio, n, texto) => buscar(sitio, n).charla.push({ de: mundo.persona.nombre, texto })],
  [/^aprueba la pull request (\d+)$/, (mundo, sitio, n) => {
    const pull = pedirAbierta(sitio, n);
    if (pull.autor === mundo.persona.nombre) throw new NoSePuede('Nadie puede aprobar su propia pull request.');
    pull.charla.push({ de: mundo.persona.nombre, veredicto: 'aprobada', texto: '' });
  }],
  [/^pide cambios en la pull request (\d+): "([\s\S]+)"$/, (mundo, sitio, n, texto) => pedirAbierta(sitio, n).charla.push({ de: mundo.persona.nombre, veredicto: 'cambios', texto })],
  [/^une la pull request (\d+)(?: con (squash|rebase))?$/, (mundo, sitio, n, como) => {
    exigirPermiso(mundo, sitio, 'unir una pull request');
    unirPull(mundo, sitio, pedirAbierta(sitio, n), como);
  }],
  [/^cierra la pull request (\d+)$/, (mundo, sitio, n) => {
    const pull = pedirAbierta(sitio, n);
    if (pull.autor !== mundo.persona.nombre) exigirPermiso(mundo, sitio, 'cerrar la pull request de otra persona');
    pull.final = verPull(mundo, sitio, pull);
    pull.estado = 'cerrada';
  }],
  [/^cierra el issue (\d+)$/, (mundo, sitio, n) => { buscar(sitio, n, 'issue').estado = 'cerrada'; }],
  [/^borra la rama ([\w./-]+)$/, (mundo, sitio, rama) => {
    exigirPermiso(mundo, sitio, 'borrar ramas');
    if (!sitio.repo.ramaEn(rama)) throw new NoSePuede(`La rama \`${rama}\` no está en GitHub.`);
    if (rama === sitio.repo.cabeza.rama) throw new NoSePuede('No se puede borrar la rama principal.');
    for (const p of sitio.asuntos) if (p.tipo === 'pull' && p.estado === 'abierta' && p.desde === rama) { p.final = verPull(mundo, sitio, p); p.estado = 'cerrada'; }
    sitio.repo.refs.delete(`refs/heads/${rama}`);
  }],
];

function pedirAbierta(sitio, n) {
  const pull = buscar(sitio, n, 'pull');
  if (pull.estado !== 'abierta') throw new NoSePuede(`La pull request ${n} ya está ${pull.estado}.`);
  return pull;
}

const abrir = (mundo, sitio, datos) => sitio.asuntos.push({ numero: sitio.asuntos.length + 1, estado: 'abierta', autor: mundo.persona.nombre, cuenta: mundo.persona.cuenta, charla: [], ...datos });

const guardar = (mundo, sitio, datos) => sitio.repo.almacen.guardarCommit({ autor: mundo.firma(), quien: { ...GITHUB, fecha: mundo.ahora }, ...datos });

function avanzar(sitio, rama, hash) {
  sitio.repo.refs.set(`refs/heads/${rama}`, hash);
}

function igualar(de, a, ramas = de.repo.ramas()) {
  for (const [h, o] of de.repo.almacen.objetos) a.repo.almacen.objetos.set(h, o);
  for (const r of ramas) avanzar(a, r, de.repo.ramaEn(r));
}

function unirPull(mundo, sitio, pull, como) {
  const va = verPull(mundo, sitio, pull);
  const { repo } = sitio;
  if (va.conflictos.length) throw new NoSePuede(`No se puede unir: hay conflictos en ${va.conflictos.map((r) => `\`${r}\``).join(', ')}. Resuélvelos en tu rama y súbela otra vez.`);
  const primero = repo.commit(va.commits[0]);
  const arbol = repo.almacen.guardarArbol(new Map([...va.queda].sort(([a], [b]) => (a < b ? -1 : 1))));
  if (como === 'squash') {
    const cuerpo = va.commits.length > 1 ? `\n${va.commits.map((h) => `* ${repo.commit(h).mensaje}`).join('\n')}` : '';
    avanzar(sitio, pull.hacia, guardar(mundo, sitio, { arbol, padres: [va.base], autor: { ...primero.autor, fecha: mundo.ahora }, mensaje: `${pull.titulo} (#${pull.numero})\n${cuerpo}` }));
  } else if (como === 'rebase') {
    let base = va.base;
    for (const h of va.commits.filter((x) => repo.commit(x).padres.length < 2)) {
      const c = repo.commit(h);
      const { queda } = repo.mezclar(c.padres[0], base, h, { nuestra: '', suya: '' });
      base = guardar(mundo, sitio, { arbol: repo.almacen.guardarArbol(queda), padres: [base], autor: c.autor, mensaje: c.mensaje });
    }
    avanzar(sitio, pull.hacia, base);
  } else {
    const desde = pull.desde.includes(':') ? pull.desde.replace(':', '/') : `${sitio.dueno}/${pull.desde}`;
    avanzar(sitio, pull.hacia, guardar(mundo, sitio, { arbol, padres: [va.base, va.hash], mensaje: `Merge pull request #${pull.numero} from ${desde}\n\n${pull.titulo}\n` }));
  }
  pull.final = va;
  pull.estado = 'unida';
  // «Closes #2» en el texto o en un commit cierra ese issue.
  if (pull.hacia === repo.cabeza.rama) for (const t of [pull.texto, ...va.commits.map((h) => repo.commit(h).mensaje)]) for (const [, n] of t.matchAll(CIERRA)) { const x = sitio.asuntos.find((a) => a.numero === Number(n)); if (x?.tipo === 'issue') x.estado = 'cerrada'; }
}

/** Hace lo que dice una frase, como «une la pull request 1». */
export function enGitHub(mundo, frase) {
  for (const [forma, hacer] of ACCIONES) {
    const m = frase.match(forma);
    if (!m) continue;
    if (!mundo.sitio && !/^(crea|entra|haz)/.test(frase)) throw new NoSePuede('Todavía no hay ningún repositorio en GitHub.');
    hacer(mundo, mundo.sitio, ...m.slice(1));
    return;
  }
  throw new Error(`No entiendo la acción «${frase}»`);
}
