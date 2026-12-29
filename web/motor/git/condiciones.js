// Las condiciones de los retos de Git. Cada una es una frase, como «hay 2 commits en menu».
// Todas miran cómo quedó el proyecto, y casi nunca qué órdenes se usaron: hay varios caminos.
import { titulo } from './objetos.js';
import { verPull } from './github.js';
import { seguimiento } from './ordenes/ramas.js';

const plural = (n, uno, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`;
const codigo = (t) => `\`${t}\``;
const lista = (cosas) => cosas.map(codigo).join(', ');
const entreComas = (t) => [...t.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
const enNombres = (t) => t.split(/,\s*|\s+y\s+/).filter(Boolean);
const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.\s]+$/, '').trim();

/** Una condición que no se cumple, con lo que pasa ahora. */
class Falta extends Error {}
const exigir = (si, ahora) => { if (!si) throw new Falta(ahora); };

const SIN_REPO = 'Todavía no hay un repositorio.';

/** El commit de una rama, o el actual si no se dice cuál. */
function commitDe(repo, rama) {
  exigir(repo, SIN_REPO);
  if (!rama) { exigir(repo.actual, 'Todavía no hay ningún commit.'); return repo.actual; }
  const hash = repo.resolver(rama);
  exigir(hash, `No existe la rama ${codigo(rama)}.`);
  return hash;
}

/** Los títulos de los commits, del más viejo al más nuevo. */
const titulos = (repo, rama) => (repo && !rama && !repo.actual ? [] : repo.historia([commitDe(repo, rama)]).reverse().map((h) => repo.tituloDe(h)));

const porTitulo = (repo, texto) => {
  exigir(repo, SIN_REPO);
  const hash = [...repo.almacen.objetos.values()].filter((o) => o.tipo === 'commit' && titulo(o) === texto).map((o) => o.hash);
  exigir(hash.length, `No hay ningún commit que diga «${texto}».`);
  return hash;
};

/** Los archivos que cambió un commit, comparado con el de antes. */
function cambiados(repo, hash) {
  const c = repo.commit(hash);
  const [antes, despues] = [c.padres[0] ? repo.enCommit(c.padres[0]) : new Map(), repo.enCommit(hash)];
  return [...new Set([...antes.keys(), ...despues.keys()])].filter((r) => antes.get(r) !== despues.get(r)).sort();
}

const DONDE = {
  preparado: ['está preparado', (e, r) => e.preparado.some((c) => c.ruta === r)],
  'sin preparar': ['tiene cambios sin preparar', (e, r) => e.sinPreparar.some((c) => c.ruta === r)],
  'en conflicto': ['está en conflicto', (e, r) => e.conflictos.includes(r)],
  ignorado: ['está ignorado', (e, r) => e.ignorados.includes(r)],
  nuevo: ['es nuevo: Git todavía no lo sigue', (e, r) => e.nuevos.includes(r)],
};

/** Dice en qué lugar está un archivo. */
function lugarDe(repo, ruta) {
  exigir(repo, SIN_REPO);
  const e = repo.estado();
  const suyos = Object.entries(DONDE).filter(([, [, esta]]) => esta(e, ruta)).map(([nombre, [dice]]) => [nombre, dice]);
  if (suyos.length) return suyos;
  return repo.indice.has(ruta) ? [['guardado', 'está guardado y sin cambios']] : [['ninguno', 'no está en la carpeta']];
}

const estaEn = (repo, ruta, lugar) => {
  const suyos = lugarDe(repo, ruta);
  exigir(suyos.some(([nombre]) => nombre === lugar), `Ahora ${codigo(ruta)} ${suyos.map(([, dice]) => dice).join(' y ')}.`);
};

function sinGuardar(repo) {
  exigir(repo, SIN_REPO);
  const e = repo.estado();
  const partes = [
    [e.conflictos, 'en conflicto'], [e.preparado.map((c) => c.ruta), 'preparado, sin commit'],
    [e.sinPreparar.map((c) => c.ruta), 'sin preparar'], [e.nuevos, 'nuevo para Git'],
  ].filter(([rutas]) => rutas.length).map(([rutas, dice]) => `${lista(rutas)} (${dice})`);
  return partes;
}

/** El texto de un archivo: el de la carpeta o, si se dice una rama, el del último commit de ella. */
function textoDe({ mundo, repo }, ruta, rama) {
  if (rama) { const hash = repo.enCommit(commitDe(repo, rama)).get(ruta); return hash && repo.almacen.texto(hash); }
  return mundo.archivos.get(rutaEn(mundo, repo, ruta));
}

/** `~/notas.txt` se cuenta desde la carpeta personal, y lo demás, desde el proyecto. */
const rutaEn = (mundo, repo, ruta) => (repo?.trabajo && !/^[~/]/.test(ruta) ? `${repo.trabajo}/${ruta}` : mundo.completar(ruta));

const pullDe = ({ mundo }, n) => {
  exigir(mundo.sitio, 'Todavía no hay ningún repositorio en GitHub.');
  const pull = mundo.sitio.asuntos.find((a) => a.tipo === 'pull' && a.numero === Number(n));
  exigir(pull, `Todavía no hay una pull request con el número ${n}.`);
  return pull;
};

const issueDe = ({ mundo }, n) => {
  const issue = mundo.sitio?.asuntos.find((a) => a.tipo === 'issue' && a.numero === Number(n));
  exigir(issue, `Todavía no hay un issue con el número ${n}.`);
  return issue;
};

const veredicto = (pull) => pull.charla.findLast((c) => c.veredicto)?.veredicto;
const EN_CURSO = { merge: 'una unión', rebase: 'un rebase', 'cherry-pick': 'un cherry-pick', revert: 'un revert' };
const deConfig = ({ mundo, repo }, clave) => repo?.config.get(clave.toLowerCase()) ?? mundo.persona.config.get(clave.toLowerCase());

const EN = '(?: en ([\\w./-]+))?';
const RUTA = '([\\w./~-]+)';
const FRASES = [
  // ------------------------------------------------------------- repositorio y commits
  ['hay un repositorio en ([\\w./~-]+)', ({ mundo }, donde) => exigir(mundo.repos.has(mundo.completar(donde.startsWith('/') || donde.startsWith('~') ? donde : `~/${donde}`)), `La carpeta ${codigo(donde)} ${mundo.carpetas.has(mundo.completar(`~/${donde}`)) ? 'todavía no es un repositorio' : 'no existe'}.`)],
  [`hay (\\d+) commits?${EN}`, ({ repo }, n, rama) => { const hay = titulos(repo, rama).length; exigir(hay === Number(n), `Ahora hay ${plural(hay, 'commit')}.`); }],
  [`hay al menos (\\d+) commits?${EN}`, ({ repo }, n, rama) => { const hay = titulos(repo, rama).length; exigir(hay >= Number(n), `Ahora hay ${plural(hay, 'commit')}.`); }],
  [`los commits${EN} son (".+")`, ({ repo }, rama, textos) => {
    const hay = titulos(repo, rama);
    exigir(hay.join('\n') === entreComas(textos).join('\n'), hay.length ? `Del más viejo al más nuevo, ahora son: ${hay.map((t) => `«${t}»`).join(', ')}.` : 'Todavía no hay ningún commit.');
  }],
  [`el último commit${EN} dice "(.+)"`, ({ repo }, rama, texto) => { const hay = repo.tituloDe(commitDe(repo, rama)); exigir(hay === texto, `Ahora dice «${hay}».`); }],
  [`ningún commit${EN} tiene ${RUTA}`, ({ repo }, rama, ruta) => {
    const con = repo.historia([commitDe(repo, rama)]).find((h) => repo.enCommit(h).has(ruta));
    exigir(!con, `${codigo(ruta)} todavía está en el commit «${con && repo.tituloDe(con)}».`);
  }],
  [`algún commit${EN} dice "(.+)"`, ({ repo }, rama, texto) => exigir(titulos(repo, rama).includes(texto), `No hay ningún commit que diga «${texto}».`)],
  [`ningún commit${EN} dice "(.+)"`, ({ repo }, rama, texto) => exigir(!titulos(repo, rama).includes(texto), `Sigue habiendo un commit que dice «${texto}».`)],
  [`el último commit${EN} empieza por "(.+)"`, ({ repo }, rama, texto) => { const hay = repo.tituloDe(commitDe(repo, rama)); exigir(hay.startsWith(texto), `Ahora dice «${hay}».`); }],
  [`el último commit${EN} cambia (?:solo )?(.+)`, ({ repo }, rama, cuales) => {
    const hay = cambiados(repo, commitDe(repo, rama));
    exigir(hay.join() === enNombres(cuales).sort().join(), `Ahora cambia ${lista(hay) || 'ningún archivo'}.`);
  }],
  ['el commit "(.+)" cambia (?:solo )?(.+)', ({ repo }, texto, cuales) => {
    const hay = porTitulo(repo, texto).map((h) => cambiados(repo, h));
    exigir(hay.some((x) => x.join() === enNombres(cuales).sort().join()), `Ahora «${texto}» cambia ${lista(hay.at(-1)) || 'ningún archivo'}.`);
  }],
  [`el último commit${EN} es de (.+)`, ({ repo }, rama, quien) => { const { autor } = repo.commit(commitDe(repo, rama)); exigir([autor.nombre, autor.correo].includes(quien), `Ahora es de ${autor.nombre} (${autor.correo}).`); }],
  [`el último commit${EN} explica más`, ({ repo }, rama) => exigir(/\n\n\S/.test(repo.commit(commitDe(repo, rama)).mensaje), 'El mensaje solo tiene el título.')],
  [`el último commit${EN} une dos ramas`, ({ repo }, rama) => exigir(repo.commit(commitDe(repo, rama)).padres.length > 1, 'El último commit tiene un solo padre: no une nada.')],
  [`la historia es recta${EN}`, ({ repo }, rama) => exigir(repo.historia([commitDe(repo, rama)]).every((h) => repo.commit(h).padres.length < 2), 'En la historia hay un commit de unión.')],
  ['todo está guardado', ({ repo }) => { const faltan = sinGuardar(repo); exigir(!faltan.length, `Falta guardar ${faltan.join(' y ')}.`); }],

  // ------------------------------------------------------------- archivos
  [`${RUTA} está (preparado|sin preparar|en conflicto|ignorado|guardado)`, ({ repo }, ruta, lugar) => estaEn(repo, ruta, lugar)],
  [`${RUTA} no está preparado`, ({ repo }, ruta) => { exigir(repo, SIN_REPO); exigir(!repo.estado().preparado.some((c) => c.ruta === ruta), `${codigo(ruta)} sigue preparado.`); }],
  [`${RUTA} no tiene cambios`, ({ repo }, ruta) => estaEn(repo, ruta, 'guardado')],
  [`${RUTA} es nuevo para Git`, ({ repo }, ruta) => estaEn(repo, ruta, 'nuevo')],
  [`Git no sigue ${RUTA}`, ({ repo }, ruta) => { exigir(repo, SIN_REPO); exigir(!repo.indice.has(ruta), `Git todavía sigue ${codigo(ruta)}.`); }],
  [`(?:en ([\\w./-]+), )?${RUTA} (contiene|no contiene|dice) "(.+)"`, (c, rama, ruta, como, buscado) => {
    const texto = textoDe(c, ruta, rama);
    const donde = rama ? ` en ${codigo(rama)}` : '';
    exigir(texto !== undefined || como === 'no contiene', `No existe ${codigo(ruta)}${donde}.`);
    const esto = buscado.replaceAll('\\n', '\n');
    if (como === 'dice') return exigir(texto.trimEnd() === esto, `Ahora ${codigo(ruta)}${donde} dice otra cosa.`);
    return exigir((texto ?? '').includes(esto) === (como === 'contiene'), `En ${codigo(ruta)}${donde} ${como === 'contiene' ? 'no aparece' : 'sigue apareciendo'} «${esto.trim()}».`);
  }],
  [`${RUTA} tiene al menos (\\d+) renglones`, (c, ruta, cuantos) => {
    const texto = textoDe(c, ruta);
    exigir(texto !== undefined, `No existe ${codigo(ruta)}.`);
    exigir(texto.split('\n').filter((l) => l.trim()).length >= cuantos, `A ${codigo(ruta)} le falta texto.`);
  }],
  [`(?:en ([\\w./-]+), )?${RUTA} (existe|no existe)`, (c, rama, ruta, como) => {
    const hay = textoDe(c, ruta, rama) !== undefined || (!rama && c.mundo.carpetas.has(rutaEn(c.mundo, c.repo, ruta)));
    exigir(hay === (como === 'existe'), `${codigo(ruta)} ${hay ? 'sigue' : 'no está'}${rama ? ` en ${codigo(rama)}` : ' en la carpeta'}.`);
  }],
  ['estás en la carpeta ([\\w./~-]+)', ({ mundo }, donde) => exigir(mundo.carpeta === mundo.completar(donde.startsWith('~') ? donde : `~/${donde}`), `Ahora estás en ${codigo(mundo.carpeta.replace(mundo.persona.casa, '~'))}.`)],
  ['no quedan marcas de conflicto', ({ repo }) => {
    exigir(repo, SIN_REPO);
    const con = repo.enCarpeta().filter((r) => /^(<{7}|>{7}|={7}$)/m.test(repo.leer(r)));
    exigir(!con.length, `Quedan marcas de conflicto en ${lista(con)}.`);
  }],

  // ------------------------------------------------------------- ramas y etiquetas
  ['estás en la rama ([\\w./-]+)', ({ repo }, rama) => { exigir(repo, SIN_REPO); exigir(repo.rama === rama, repo.rama ? `Ahora estás en ${codigo(repo.rama)}.` : 'Ahora no estás en ninguna rama.'); }],
  ['no estás en ninguna rama', ({ repo }) => { exigir(repo, SIN_REPO); exigir(!repo.rama, `Ahora estás en ${codigo(repo.rama)}.`); }],
  ['estás en el commit "(.+)"', ({ repo }, texto) => { const hay = repo.tituloDe(commitDe(repo)); exigir(hay === texto, `Ahora estás en «${hay}».`); }],
  ['(existe|no existe) la rama ([\\w./-]+)', ({ repo }, como, rama) => { exigir(repo, SIN_REPO); const hay = Boolean(repo.ramaEn(rama) ?? repo.refs.get(`refs/remotes/${rama}`)); exigir(hay === (como === 'existe'), hay ? `La rama ${codigo(rama)} todavía existe.` : `No existe la rama ${codigo(rama)}.`); }],
  ['queda solo la rama ([\\w./-]+)', ({ repo }, rama) => { exigir(repo, SIN_REPO); exigir(repo.ramas().join() === rama, `Ahora están las ramas ${lista(repo.ramas())}.`); }],
  ['([\\w./-]+) (está|no está) unida a ([\\w./-]+)', ({ repo }, una, como, otra) => { const hay = repo.esAncestro(commitDe(repo, una), commitDe(repo, otra)); exigir(hay === (como === 'está'), hay ? `${codigo(una)} ya está unida a ${codigo(otra)}.` : `A ${codigo(otra)} le faltan commits de ${codigo(una)}.`); }],
  ['([\\w./-]+) y ([\\w./-]+) están en el mismo commit', ({ repo }, una, otra) => { const [a, b] = [commitDe(repo, una), commitDe(repo, otra)]; exigir(a === b, `${codigo(una)} está en «${repo.tituloDe(a)}» y ${codigo(otra)}, en «${repo.tituloDe(b)}»${repo.tituloDe(a) === repo.tituloDe(b) ? ', que es otro commit con el mismo mensaje' : ''}.`); }],
  ['([\\w./-]+) está en el commit "(.+)"', ({ repo }, rama, texto) => { const hay = repo.tituloDe(commitDe(repo, rama)); exigir(hay === texto, `${codigo(rama)} está en «${hay}».`); }],
  ['([\\w./-]+) sigue a ([\\w.-]+)/([\\w./-]+)', ({ repo }, rama, remoto, otra) => { exigir(repo, SIN_REPO); const s = repo.sigue.get(rama); exigir(s?.remoto === remoto && s.rama === otra, s ? `${codigo(rama)} sigue a ${codigo(`${s.remoto}/${s.rama}`)}.` : `${codigo(rama)} todavía no sigue a ninguna rama de GitHub.`); }],
  ['([\\w./-]+) está al día', ({ repo }, rama) => {
    commitDe(repo, rama);
    const s = seguimiento(repo, rama);
    exigir(s, `${codigo(rama)} todavía no sigue a ninguna rama de GitHub.`);
    exigir(!s.falta, `En GitHub no está la rama ${codigo(s.nombre)}.`);
    exigir(!s.mas && !s.menos, `${codigo(rama)} tiene ${plural(s.mas, 'commit')} por subir y ${plural(s.menos, 'commit')} por traer.`);
  }],
  ['(existe|no existe) la etiqueta ([\\w./-]+)', ({ repo }, como, nombre) => { exigir(repo, SIN_REPO); const hay = repo.etiquetas().includes(nombre); exigir(hay === (como === 'existe'), hay ? `La etiqueta ${codigo(nombre)} todavía existe.` : `No existe la etiqueta ${codigo(nombre)}.`); }],
  ['la etiqueta ([\\w./-]+) está en el commit "(.+)"', ({ repo }, nombre, texto) => { exigir(repo?.etiquetas().includes(nombre), `No existe la etiqueta ${codigo(nombre)}.`); const hay = repo.tituloDe(repo.resolver(`refs/tags/${nombre}`)); exigir(hay === texto, `${codigo(nombre)} está en «${hay}».`); }],
  ['la etiqueta ([\\w./-]+) tiene mensaje', ({ repo }, nombre) => { exigir(repo?.etiquetas().includes(nombre), `No existe la etiqueta ${codigo(nombre)}.`); exigir(repo.almacen.leer(repo.refs.get(`refs/tags/${nombre}`)).tipo === 'tag', `${codigo(nombre)} no tiene mensaje.`); }],

  // ------------------------------------------------------------- lo que está a medias
  ['no hay nada en curso', ({ repo }) => { exigir(repo, SIN_REPO); exigir(!repo.enCurso, `Hay ${EN_CURSO[repo.enCurso?.tipo] ?? 'algo'} sin terminar.`); }],
  ['hay (\\d+) cambios? en el stash', ({ repo }, n) => { exigir(repo, SIN_REPO); exigir(repo.guardados.length === Number(n), `Ahora hay ${repo.guardados.length} en el stash.`); }],
  ['([\\w.-]+\\.[\\w.-]+) vale "(.+)"', (c, clave, valor) => { const hay = deConfig(c, clave); exigir(hay === valor, hay === undefined ? `${codigo(clave)} no tiene ningún valor.` : `Ahora ${codigo(clave)} vale «${hay}».`); }],
  ['([\\w.-]+) lleva a ([\\w-]+/[\\w.-]+)', ({ mundo, repo }, remoto, sitio) => { exigir(repo, SIN_REPO); const url = repo.remotos.get(remoto); exigir(url && mundo.buscarSitio(url)?.completo === sitio, url ? `Ahora ${codigo(remoto)} lleva a ${codigo(url)}.` : `Todavía no hay un remoto llamado ${codigo(remoto)}.`); }],

  // ------------------------------------------------------------- lo que hizo la persona
  ['se usó "(.+)"', ({ mundo }, orden) => exigir(mundo.usadas.some((u) => u === orden || u.startsWith(`${orden} `)), `Falta usar ${codigo(orden)}.`)],
  ['no se usó "(.+)"', ({ mundo }, orden) => exigir(!mundo.usadas.some((u) => u === orden || u.startsWith(`${orden} `)), `Usaste ${codigo(orden)}. Empieza de nuevo y busca otro camino.`)],
  ['respondiste "(.+)"', ({ mundo }, texto) => { exigir(mundo.respuesta, 'Todavía no hay una respuesta. Escríbela con `responde`.'); exigir(simple(mundo.respuesta) === simple(texto), `Respondiste «${mundo.respuesta}».`); }],
  ['respondiste el commit "(.+)"', ({ mundo, repo }, texto) => {
    const { respuesta } = mundo;
    exigir(respuesta, 'Todavía no hay una respuesta. Escríbela con `responde`.');
    exigir(/^[0-9a-f]{4,40}$/.test(respuesta) && porTitulo(repo, texto).some((h) => h.startsWith(respuesta)), `Respondiste «${respuesta}», y no es el código de ese commit.`);
  }],

  // ------------------------------------------------------------- GitHub
  ['existe el repositorio ([\\w-]+/[\\w.-]+)', ({ mundo }, nombre) => exigir(mundo.sitios.has(nombre), `Todavía no existe ${codigo(nombre)} en GitHub.`)],
  ['hay (\\d+) pull requests?', ({ mundo }, n) => { const hay = (mundo.sitio?.asuntos ?? []).filter((a) => a.tipo === 'pull').length; exigir(hay === Number(n), `Ahora hay ${plural(hay, 'pull request')}.`); }],
  ['la pull request (\\d+) está (abierta|unida|cerrada)', (c, n, como) => { const { estado } = pullDe(c, n); exigir(estado === como, `La pull request ${n} está ${estado}.`); }],
  ['la pull request (\\d+) está aprobada', (c, n) => { const v = veredicto(pullDe(c, n)); exigir(v === 'aprobada', v ? `En la pull request ${n} pidieron cambios.` : `Nadie ha aprobado la pull request ${n}.`); }],
  ['en la pull request (\\d+) pidieron cambios que dicen "(.+)"', (c, n, texto) => { const pedidos = pullDe(c, n).charla.filter((m) => m.veredicto === 'cambios'); exigir(pedidos.some((m) => simple(m.texto).includes(simple(texto))), pedidos.length ? `Ningún pedido menciona «${texto}».` : `Nadie ha pedido cambios en la pull request ${n}.`); }],
  ['la pull request (\\d+) se puede unir', (c, n) => { const va = verPull(c.mundo, c.mundo.sitio, pullDe(c, n)); exigir(!va.conflictos.length, `La pull request ${n} tiene conflictos en ${lista(va.conflictos)}.`); }],
  ['la pull request (\\d+) va de ([\\w./:-]+) a ([\\w./-]+)', (c, n, desde, hacia) => { const p = pullDe(c, n); exigir(p.desde === desde && p.hacia === hacia, `La pull request ${n} va de ${codigo(p.desde)} a ${codigo(p.hacia)}.`); }],
  ['la pull request (\\d+) sale de una rama que empieza por (\\S+)', (c, n, inicio) => { const p = pullDe(c, n); exigir(p.desde.startsWith(inicio), `La pull request ${n} sale de ${codigo(p.desde)}.`); }],
  ['la pull request (\\d+) trae (\\S+) con "(.+)"', (c, n, ruta, texto) => { const { repo } = c.mundo.sitio; const hash = repo.enCommit(verPull(c.mundo, c.mundo.sitio, pullDe(c, n)).hash).get(ruta); exigir(hash && repo.almacen.texto(hash).includes(texto), `En ${codigo(ruta)} no aparece «${texto}».`); }],
  ['la pull request (\\d+) (lleva|llevó) (\\d+) commits?', (c, n, _, cuantos) => { const { commits } = verPull(c.mundo, c.mundo.sitio, pullDe(c, n)); exigir(commits.length === Number(cuantos), `La pull request ${n} lleva ${plural(commits.length, 'commit')}.`); }],
  ['la pull request (\\d+) menciona "(.+)"', (c, n, texto) => { const p = pullDe(c, n); exigir(`${p.titulo}\n${p.texto}`.includes(texto), `Ni el título ni el texto de la pull request ${n} dicen «${texto}».`); }],
  ['el issue (\\d+) está (abierto|cerrado)', (c, n, como) => { const hay = issueDe(c, n).estado === 'abierta' ? 'abierto' : 'cerrado'; exigir(hay === como, `El issue ${n} está ${hay}.`); }],
  ['hay un issue que dice "(.+)"', ({ mundo }, texto) => { const hay = (mundo.sitio?.asuntos ?? []).filter((a) => a.tipo === 'issue'); exigir(hay.some((a) => simple(`${a.titulo}\n${a.texto}`).includes(simple(texto))), hay.length ? `Ningún issue menciona «${texto}».` : 'Todavía no hay ningún issue.'); }],
].map(([forma, revisar]) => [new RegExp(`^${forma}$`), revisar]);

/** Dónde se mira: el repositorio de la carpeta donde está la persona o, si salió de él, el que tenga en su casa. */
function lugar(mundo) {
  const suyos = [...mundo.repos].filter(([ruta]) => ruta.startsWith(`${mundo.persona.casa}/`));
  return { mundo, repo: mundo.repoActual() ?? suyos.at(-1)?.[1] ?? null };
}

/** Revisa una condición: { ok } o { ok: false, ahora } con lo que pasa. Una frase que no existe es un error de la lección. */
export function revisar(mundo, frase) {
  let c = lugar(mundo);
  let dice = frase;
  const enGitHub = frase.match(/^en GitHub(?: \(([\w-]+\/[\w.-]+)\))?: (.+)$/);
  if (enGitHub) {
    dice = enGitHub[2];
    const sitio = enGitHub[1] ? mundo.sitios.get(enGitHub[1]) : mundo.sitio;
    if (!sitio) return { ok: false, ahora: enGitHub[1] ? `Todavía no existe \`${enGitHub[1]}\` en GitHub.` : 'Todavía no hay ningún repositorio en GitHub.' };
    c = { mundo, repo: sitio.repo };
  }
  for (const [forma, hacer] of FRASES) {
    const m = dice.match(forma);
    if (!m) continue;
    try { hacer(c, ...m.slice(1)); return { ok: true }; } catch (e) {
      if (!(e instanceof Falta)) throw e;
      return { ok: false, ahora: e.message };
    }
  }
  throw new Error(`No entiendo la condición «${frase}»`);
}

export const enFrases = (texto) => texto.split('\n').map((l) => l.trim()).filter(Boolean);

/** Revisa varias, una por línea, y se queda con la primera que falle. */
export function revisarTodas(mundo, texto) {
  for (const frase of enFrases(texto)) {
    const r = revisar(mundo, frase);
    if (!r.ok) return r;
  }
  return { ok: true };
}
