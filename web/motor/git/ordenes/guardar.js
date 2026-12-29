// Las órdenes de todos los días: init, config, status, add, commit, restore, rm, mv y clean.
import { fechaLarga, porNombre } from '../objetos.js';
import { Fallo, Repo, corto } from '../repositorio.js';
import { cambiosEntre, resumenCorto } from '../mostrar.js';
import { SoloEnTuEquipo, filtroDe, leerOpciones, rutaDesde } from '../opciones.js';
import { seguimiento } from './ramas.js';

export function init({ mundo, args, decir }) {
  const o = leerOpciones(args, { rama: ['-b', '--initial-branch', true], bare: ['--bare'] });
  const donde = mundo.completar(o.sueltos[0] ?? '.');
  const existe = mundo.repos.has(donde);
  if (!existe) {
    mundo.crearCarpeta(donde);
    mundo.repos.set(donde, new Repo(mundo, donde, o.rama?.at(-1) ?? mundo.persona.config.get('init.defaultbranch') ?? 'main'));
  }
  decir(`${existe ? 'Reinitialized existing' : 'Initialized empty'} Git repository in ${donde}/.git/`);
}

const EN_CONFIG = { 'user.name': 'user.name', 'user.email': 'user.email', 'init.defaultbranch': 'init.defaultbranch' };

export function config({ mundo, repo, args, decir }) {
  const o = leerOpciones(args, { global: ['--global'], local: ['--local'], lista: ['-l', '--list'], quitar: ['--unset'], leer: ['--get'], origen: ['--show-origin'] });
  let [clave, ...resto] = o.sueltos;
  let accion = o.lista ? 'list' : o.quitar ? 'unset' : o.leer ? 'get' : null;
  if (!accion && ['list', 'get', 'set', 'unset'].includes(clave)) { accion = clave; [clave, ...resto] = resto; }
  accion ??= resto.length ? 'set' : 'get';
  const suya = mundo.persona.config;
  if (accion === 'list') {
    mundo.aparte = true;
    if (!o.local) for (const [k, v] of suya) decir(`${k}=${v}`);
    if (!o.global && repo) for (const [k, v] of configDelRepo(repo)) decir(`${k}=${v}`);
    return 0;
  }
  if (!clave) throw new Fallo('error: no action specified', 129);
  if (!clave.includes('.')) throw new Fallo(`error: key does not contain a section: ${clave}`, 1);
  const k = clave.toLowerCase();
  const donde = o.global ? suya : repo?.config;
  if (accion === 'get') {
    const valor = o.global ? suya.get(k) : (repo && configDelRepo(repo).get(k)) ?? suya.get(k);
    if (valor === undefined) return 1;
    decir(valor);
    return 0;
  }
  if (!donde) throw new Fallo('fatal: not in a git directory');
  if (accion === 'unset') return donde.delete(k) ? 0 : 5;
  donde.set(EN_CONFIG[k] ?? k, resto[0]);
  return 0;
}

function configDelRepo(repo) {
  const todo = new Map([['core.repositoryformatversion', '0'], ['core.filemode', 'false'], ['core.bare', 'false'], ['core.logallrefupdates', 'true']]);
  for (const [nombre, url] of repo.remotos) { todo.set(`remote.${nombre}.url`, url); todo.set(`remote.${nombre}.fetch`, `+refs/heads/*:refs/remotes/${nombre}/*`); }
  for (const [rama, s] of repo.sigue) { todo.set(`branch.${rama}.remote`, s.remoto); todo.set(`branch.${rama}.merge`, `refs/heads/${s.rama}`); }
  for (const [k, v] of repo.config) todo.set(k, v);
  return todo;
}

// ----------------------------------------------------------------- status

const LETRAS = { nuevo: 'A', borrado: 'D', cambiado: 'M', renombrado: 'R' };
const NOMBRES = { nuevo: 'new file:   ', borrado: 'deleted:    ', cambiado: 'modified:   ', renombrado: 'renamed:    ' };

const clase = ({ base, nuestro, suyo }) => (!base ? 'both added:      ' : !nuestro ? 'deleted by us:   ' : !suyo ? 'deleted by them: ' : 'both modified:   ');
const claseCorta = ({ base, nuestro, suyo }) => (!base ? 'AA' : !nuestro ? 'DU' : !suyo ? 'UD' : 'UU');

export function status({ repo, args, decir }) {
  const o = leerOpciones(args, { corto: ['-s', '--short', '--porcelain'], rama: ['-b', '--branch'], ignorados: ['--ignored'], sueltos: ['-u', '--untracked-files'], largo: ['--long'] });
  if (o.corto) return estadoCorto(repo, decir, o);
  for (const l of estadoLargo(repo, { conIgnorados: o.ignorados })) decir(l);
  return 0;
}

function estadoCorto(repo, decir, { rama: conRama, ignorados }) {
  const e = repo.estado();
  if (conRama) {
    const s = seguimiento(repo, repo.rama);
    const cuentas = s?.falta ? ' [gone]' : s && (s.mas || s.menos) ? ` [${[s.mas && `ahead ${s.mas}`, s.menos && `behind ${s.menos}`].filter(Boolean).join(', ')}]` : '';
    decir(repo.rama ? `## ${repo.actual ? '' : 'No commits yet on '}${repo.rama}${s ? `...${s.nombre}${cuentas}` : ''}` : '## HEAD (no branch)');
  }
  const filas = new Map();
  const fila = (ruta) => { if (!filas.has(ruta)) filas.set(ruta, [' ', ' ', ruta]); return filas.get(ruta); };
  for (const c of preparados(repo)) { const f = fila(c.ruta); f[0] = LETRAS[c.tipo]; if (c.desde) f[2] = `${c.desde} -> ${c.ruta}`; }
  for (const c of e.sinPreparar) fila(c.ruta)[1] = LETRAS[c.tipo];
  for (const ruta of e.conflictos) [...claseCorta(repo.conflictos.get(ruta))].forEach((l, i) => { fila(ruta)[i] = l; });
  for (const [, f] of [...filas].sort(([a], [b]) => porNombre(a, b))) decir(`${f[0]}${f[1]} ${f[2]}`);
  for (const ruta of repo.agrupar(e.nuevos)) decir(`?? ${ruta}`);
  if (ignorados) for (const ruta of repo.agrupar(e.ignorados, e.nuevos)) decir(`!! ${ruta}`);
  return 0;
}

/** Lo preparado, con los cambios de nombre ya reconocidos. */
const preparados = (repo) => cambiosEntre(repo, repo.enCommit(), repo.indice).filter((c) => !repo.conflictos.has(c.ruta));

export function estadoLargo(repo, { conIgnorados = false, alGuardar = false } = {}) {
  const e = repo.estado();
  const listos = preparados(repo);
  const lineas = [];
  const enRebase = repo.enCurso?.tipo === 'rebase';
  if (enRebase) lineas.push(...lineasDeRebase(repo));
  else {
    lineas.push(repo.rama ? `On branch ${repo.rama}` : `HEAD detached ${repo.separada?.commit === repo.actual ? 'at' : 'from'} ${repo.separada?.nombre ?? corto(repo.actual)}`);
    const s = repo.rama && repo.actual && seguimiento(repo, repo.rama);
    if (s) lineas.push(...lineasDeSeguimiento(s, { conConsejo: !alGuardar }), '');
    if (repo.enCurso) lineas.push(...lineasEnCurso(repo, e.conflictos.length), '');
  }
  if (!repo.actual) lineas.push('', alGuardar ? 'Initial commit' : 'No commits yet', '');
  const seccion = (titulo, ayudas, filas) => { if (filas.length) lineas.push(titulo, ...ayudas.map((a) => `  (${a})`), ...filas.map((f) => `\t${f}`), ''); };
  const enUnion = ['merge', 'cherry-pick'].includes(repo.enCurso?.tipo);
  const deshacer = repo.actual ? 'use "git restore --staged <file>..." to unstage' : 'use "git rm --cached <file>..." to unstage';
  seccion('Changes to be committed:', enUnion ? [] : [deshacer], listos.map((c) => NOMBRES[c.tipo] + (c.desde ? `${c.desde} -> ${c.ruta}` : c.ruta)));
  const algunoFalta = e.conflictos.some((r) => { const c = repo.conflictos.get(r); return !c.nuestro || !c.suyo; });
  seccion('Unmerged paths:', [...(enUnion ? [] : [deshacer]), algunoFalta ? 'use "git add/rm <file>..." as appropriate to mark resolution' : 'use "git add <file>..." to mark resolution'],
    e.conflictos.map((r) => clase(repo.conflictos.get(r)) + r));
  const borrados = e.sinPreparar.some((c) => c.tipo === 'borrado');
  seccion('Changes not staged for commit:', [`use "git add${borrados ? '/rm' : ''} <file>..." to update what will be committed`, 'use "git restore <file>..." to discard changes in working directory'],
    e.sinPreparar.map((c) => NOMBRES[c.tipo] + c.ruta));
  seccion('Untracked files:', ['use "git add <file>..." to include in what will be committed'], repo.agrupar(e.nuevos));
  if (conIgnorados) seccion('Ignored files:', ['use "git add -f <file>..." to include in what will be committed'], repo.agrupar(e.ignorados, e.nuevos));
  if (!listos.length) {
    if (e.sinPreparar.length || e.conflictos.length) lineas.push('no changes added to commit (use "git add" and/or "git commit -a")');
    else if (e.nuevos.length) lineas.push('nothing added to commit but untracked files present (use "git add" to track)');
    else if (repo.enCurso?.tipo !== 'merge') lineas.push(repo.actual ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)');
    else if (lineas.at(-1) === '') lineas.pop();
  } else if (lineas.at(-1) === '') lineas.pop();
  if (listos.length) lineas.push('');
  return lineas;
}

export function lineasDeSeguimiento({ nombre, mas, menos, falta }, { conConsejo = true } = {}) {
  if (falta) return [`Your branch is based on '${nombre}', but the upstream is gone.`, '  (use "git branch --unset-upstream" to fixup)'];
  if (!mas && !menos) return [`Your branch is up to date with '${nombre}'.`];
  const commits = (n) => `${n} commit${n === 1 ? '' : 's'}`;
  if (!menos) return [`Your branch is ahead of '${nombre}' by ${commits(mas)}.`, '  (use "git push" to publish your local commits)'];
  if (!mas) return [`Your branch is behind '${nombre}' by ${commits(menos)}, and can be fast-forwarded.`, '  (use "git pull" to update your local branch)'];
  return [`Your branch and '${nombre}' have diverged,`, `and have ${mas} and ${menos} different commits each, respectively.`, ...(conConsejo ? ['  (use "git pull" if you want to integrate the remote branch with yours)'] : [])];
}

function lineasEnCurso(repo, conflictos) {
  const { tipo, de } = repo.enCurso;
  if (tipo === 'merge') {
    return conflictos
      ? ['You have unmerged paths.', '  (fix conflicts and run "git commit")', '  (use "git merge --abort" to abort the merge)']
      : ['All conflicts fixed but you are still merging.', '  (use "git commit" to conclude merge)'];
  }
  return [
    `You are currently ${tipo === 'revert' ? 'reverting' : 'cherry-picking'} commit ${corto(de)}.`,
    conflictos ? `  (fix conflicts and run "git ${tipo} --continue")` : `  (all conflicts fixed: run "git ${tipo} --continue")`,
    `  (use "git ${tipo} --skip" to skip this patch)`,
    `  (use "git ${tipo} --abort" to cancel the ${tipo} operation)`,
  ];
}

function lineasDeRebase(repo) {
  const { hechos, faltan, sobre, rama } = repo.enCurso;
  const decir = (h) => `   pick ${corto(h)} # ${repo.tituloDe(h)}`;
  const comandos = (n) => `${n} command${n === 1 ? '' : 's'}`;
  const conflictos = repo.conflictos.size;
  return [
    `interactive rebase in progress; onto ${corto(sobre)}`,
    `Last command${hechos.length === 1 ? '' : 's'} done (${comandos(hechos.length)} done):`, ...hechos.slice(-2).map(decir),
    ...(hechos.length > 2 ? ['  (see more in file .git/rebase-merge/done)'] : []),
    ...(faltan.length ? [`Next command${faltan.length === 1 ? '' : 's'} to do (${comandos(faltan.length).replace('command', 'remaining command')}):`, ...faltan.slice(0, 2).map(decir), '  (use "git rebase --edit-todo" to view and edit)'] : ['No commands remaining.']),
    ...(!conflictos && !repo.enCurso.esperando
      ? [`You are currently editing a commit while rebasing branch '${rama}' on '${corto(sobre)}'.`, '  (use "git commit --amend" to amend the current commit)', '  (use "git rebase --continue" once you are satisfied with your changes)']
      : [`You are currently rebasing branch '${rama}' on '${corto(sobre)}'.`, conflictos ? '  (fix conflicts and then run "git rebase --continue")' : '  (all conflicts fixed: run "git rebase --continue")']),
    ...(conflictos ? ['  (use "git rebase --skip" to skip this patch)', '  (use "git rebase --abort" to check out the original branch)'] : []),
    '',
  ];
}

// -------------------------------------------------------------- add y compañía

export function add({ repo, args, decir }) {
  const o = leerOpciones(args, { todo: ['-A', '--all'], conocidos: ['-u', '--update'], forzar: ['-f', '--force'], partes: ['-p', '--patch', '-i'], hablar: ['-v', '--verbose'], ensayo: ['-n', '--dry-run'] });
  if (o.partes) throw new SoloEnTuEquipo('`git add -p` pregunta cambio por cambio si lo preparas. Esta terminal no sabe hacer esas preguntas: pruébalo en tu equipo.');
  const escritas = [...o.sueltos, ...(o.tras ?? [])];
  if (!escritas.length && !o.todo && !o.conocidos) {
    decir('Nothing specified, nothing added.');
    decir("hint: Maybe you wanted to say 'git add .'?");
    decir('hint: Disable this message with "git config set advice.addEmptyPathspec false"');
    return 0;
  }
  const filtro = filtroDe(repo, escritas.length ? escritas : [repo.trabajo]);
  const reglas = repo.reglas();
  const enCarpeta = repo.enCarpeta();
  const conocidos = [...repo.indice.keys(), ...repo.conflictos.keys()];
  const sueltos = enCarpeta.filter((r) => !conocidos.includes(r) && filtro(r));
  const ignorados = sueltos.filter((r) => repo.estaIgnorado(r, reglas));
  const falta = escritas.length && filtro.sinPareja([...conocidos, ...enCarpeta]);
  if (falta && rutaDesde(repo, falta) && !repo.mundo.carpetas.has(repo.mundo.completar(falta))) throw new Fallo(`fatal: pathspec '${falta}' did not match any files`);
  // Se queja solo si la persona nombró lo ignorado, no si escribió un punto.
  const nombrados = o.forzar ? [] : escritas.filter((e) => ignorados.some((r) => r === rutaDesde(repo, e) || r.startsWith(`${rutaDesde(repo, e)}/`)) && repo.estaIgnorado(rutaDesde(repo, e) || '.', reglas));
  const agregar = new Set([...conocidos.filter(filtro), ...(o.conocidos ? [] : sueltos.filter((r) => o.forzar || !ignorados.includes(r)))]);
  for (const ruta of [...agregar].sort(porNombre)) {
    const texto = repo.leer(ruta);
    if (o.ensayo) { if (texto === undefined || repo.indice.get(ruta) !== repo.almacen.guardarTexto(texto)) decir(`${texto === undefined ? 'remove' : 'add'} '${ruta}'`); continue; }
    preparar(repo, ruta, texto);
  }
  repo.ordenarIndice();
  if (!nombrados.length) return 0;
  decir('The following paths are ignored by one of your .gitignore files:');
  for (const r of nombrados) decir(rutaDesde(repo, r).replace(/\/$/, ''));
  decir('hint: Use -f if you really want to add them.');
  decir('hint: Disable this message with "git config set advice.addIgnoredFile false"');
  return 1;
}

function preparar(repo, ruta, texto) {
  repo.conflictos.delete(ruta);
  if (texto === undefined) repo.indice.delete(ruta);
  else repo.indice.set(ruta, repo.almacen.guardarTexto(texto));
}

const SIN_PERSONA = `Author identity unknown

*** Please tell me who you are.

Run

  git config --global user.email "you@example.com"
  git config --global user.name "Your Name"

to set your account's default identity.
Omit --global to set the identity only in this repository.

fatal: unable to auto-detect email address (got 'alex@equipo.(none)')`;

/** Quien hace el commit, según su configuración. */
export function pedirFirma(repo) {
  const firma = repo.mundo.firma(repo);
  if (!firma.nombre || !firma.correo) throw new Fallo(SIN_PERSONA);
  return firma;
}

export const mensajeLimpio = (texto) => {
  const limpio = texto.split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return limpio && `${limpio}\n`;
};

export function commit({ repo, args, decir }) {
  const o = leerOpciones(args, {
    mensaje: ['-m', '--message', true], todo: ['-a', '--all'], corregir: ['--amend'], igual: ['--no-edit'], vacio: ['--allow-empty'], callado: ['-q', '--quiet'],
    partes: ['-p', '--patch'], hablar: ['-v', '--verbose'],
  });
  if (o.partes) throw new SoloEnTuEquipo('`git commit -p` pregunta cambio por cambio. Esta terminal no sabe hacer esas preguntas: pruébalo en tu equipo.');
  const escritas = [...o.sueltos, ...(o.tras ?? [])];
  // Terminar a mano una unión, o un commit que se estaba repitiendo o deshaciendo.
  const enCurso = repo.enCurso?.tipo === 'merge' ? repo.enCurso : null;
  const repetido = !enCurso && repo.enCurso?.mensaje && repo.enCurso.esperando !== false ? repo.enCurso : null;
  if (o.todo) for (const ruta of [...repo.indice.keys(), ...repo.conflictos.keys()]) preparar(repo, ruta, repo.leer(ruta));
  if (repo.conflictos.size) {
    for (const ruta of repo.conflictos.keys()) decir(`U\t${ruta}`);
    throw new Fallo('error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add/rm <file>\'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.');
  }
  if (o.corregir && !repo.actual) throw new Fallo('fatal: You have nothing to amend.');
  if (o.corregir && enCurso) throw new Fallo('fatal: You are in the middle of a merge -- cannot amend.');
  if (escritas.length) {
    const filtro = filtroDe(repo, escritas);
    const conocidos = [...repo.indice.keys()];
    const falta = filtro.sinPareja([...conocidos, ...repo.enCommit().keys()]);
    if (falta) throw new Fallo(`error: pathspec '${falta}' did not match any file(s) known to git`, 1);
    for (const ruta of conocidos.filter(filtro)) preparar(repo, ruta, repo.leer(ruta));
  }
  const viejo = o.corregir ? repo.commit(repo.actual) : null;
  const padres = viejo ? viejo.padres : [...(repo.actual ? [repo.actual] : []), ...(enCurso ? [enCurso.otro] : [])];
  // Con archivos escritos, el commit solo lleva esos: lo demás sigue preparado.
  const indice = escritas.length ? soloEstos(repo, escritas) : repo.indice;
  const arbol = repo.almacen.guardarArbol(indice);
  const sinCambios = !enCurso && !o.vacio && arbol === repo.almacen.guardarArbol(repo.enCommit(padres[0] ?? null));
  if (sinCambios && !viejo) {
    for (const l of estadoLargo(repo, { alGuardar: true })) decir(l);
    return 1;
  }
  if (!o.mensaje && !viejo && !enCurso && !repetido) throw new SoloEnTuEquipo('Sin `-m`, Git abre un editor para que escribas el mensaje. En esta terminal, escríbelo así: `git commit -m "Tu mensaje"`.');
  if (!o.mensaje && viejo && !o.igual) throw new SoloEnTuEquipo('Sin `-m`, Git abre un editor con el mensaje anterior. En esta terminal, escribe el nuevo con `-m "..."` o deja el mismo con `--no-edit`.');
  const quien = pedirFirma(repo);
  const mensaje = o.mensaje ? mensajeLimpio(o.mensaje.join('\n\n')) : viejo ? viejo.mensaje : (enCurso ?? repetido).mensaje + (o.igual ? (enCurso ?? repetido).chocaron ?? '' : '');
  if (!mensaje) throw new Fallo('Aborting commit due to empty commit message.', 1);
  if (sinCambios && viejo && padres.length) {
    for (const l of estadoLargo(repo, { alGuardar: true })) decir(l);
    decir('No changes');
    return 1;
  }
  const hash = repo.nuevoCommit({ arbol, padres, quien, autor: viejo?.autor ?? (repetido?.tipo === 'cherry-pick' ? repetido.autor : undefined), mensaje });
  const esElPrimero = !padres.length;
  repo.mover(hash, `commit${viejo ? ' (amend)' : enCurso ? ' (merge)' : repetido && repetido.tipo !== 'revert' ? ` (${repetido.tipo})` : esElPrimero ? ' (initial)' : ''}: ${repo.tituloDe(hash)}`);
  if (repetido?.tipo === 'rebase') repetido.esperando = false;
  else if (enCurso || repetido) repo.enCurso = null;
  if (!o.callado) for (const l of anuncio(repo, hash, { corregido: Boolean(viejo), conFecha: Boolean(viejo) || repetido?.tipo === 'cherry-pick' })) decir(l);
  return 0;
}

function soloEstos(repo, escritas) {
  const filtro = filtroDe(repo, escritas);
  const indice = new Map(repo.enCommit());
  for (const ruta of new Set([...indice.keys(), ...repo.indice.keys()])) {
    if (!filtro(ruta)) continue;
    if (repo.indice.has(ruta)) indice.set(ruta, repo.indice.get(ruta));
    else indice.delete(ruta);
  }
  return indice;
}

/** Lo que dice Git al hacer un commit: `[main a1b2c3d] Mensaje` y el resumen. */
export function anuncio(repo, hash, { conFecha = false, corregido = false } = {}) {
  const c = repo.commit(hash);
  const donde = repo.rama ?? 'detached HEAD';
  return [
    `[${donde}${c.padres.length || corregido ? '' : ' (root-commit)'} ${corto(hash)}] ${repo.tituloDe(hash)}`,
    ...(c.autor.correo !== c.quien.correo || c.autor.nombre !== c.quien.nombre ? [` Author: ${c.autor.nombre} <${c.autor.correo}>`] : []),
    ...(conFecha ? [` Date: ${fechaLarga(c.autor.fecha)}`] : []),
    ...(c.padres.length > 1 ? [] : resumenCorto(repo, cambiosEntre(repo, repo.enCommit(c.padres[0] ?? null), repo.enCommit(hash)))),
  ];
}

// ------------------------------------------------------------- deshacer y mover

export function restore({ repo, args }) {
  const o = leerOpciones(args, { preparado: ['-S', '--staged'], carpeta: ['-W', '--worktree'], desde: ['-s', '--source', true], partes: ['-p', '--patch'] });
  if (o.partes) throw new SoloEnTuEquipo('`git restore -p` pregunta cambio por cambio. Esta terminal no sabe hacer esas preguntas: pruébalo en tu equipo.');
  const escritas = [...o.sueltos, ...(o.tras ?? [])];
  if (!escritas.length) throw new Fallo('fatal: you must specify path(s) to restore');
  let origen;
  if (o.desde) {
    const hash = repo.resolver(o.desde.at(-1));
    if (!hash) throw new Fallo(`fatal: could not resolve ${o.desde.at(-1)}`);
    origen = repo.enCommit(hash);
  } else if (o.preparado) {
    if (!repo.actual) throw new Fallo('fatal: could not resolve HEAD');
    origen = repo.enCommit();
  } else origen = repo.indice;
  const filtro = filtroDe(repo, escritas);
  const falta = filtro.sinPareja([...new Set([...repo.indice.keys(), ...repo.conflictos.keys(), ...origen.keys()])]);
  if (falta) throw new Fallo(`error: pathspec '${falta}' did not match any file(s) known to git`, 1);
  const enCarpeta = o.carpeta || !o.preparado;
  for (const ruta of new Set([...origen.keys(), ...repo.indice.keys(), ...repo.conflictos.keys()])) {
    if (!filtro(ruta)) continue;
    const hash = origen.get(ruta);
    if (enCarpeta && !o.desde && repo.conflictos.has(ruta)) throw new Fallo(`error: path '${ruta}' is unmerged`, 1);
    if (o.preparado) {
      repo.conflictos.delete(ruta);
      if (hash) repo.indice.set(ruta, hash);
      else repo.indice.delete(ruta);
    }
    if (enCarpeta) { if (hash) repo.escribir(ruta, repo.almacen.texto(hash)); else repo.borrar(ruta); }
  }
  repo.ordenarIndice();
}

export function rm({ repo, args, decir }) {
  const o = leerOpciones(args, { soloGit: ['--cached'], carpetas: ['-r'], forzar: ['-f', '--force'], callado: ['-q', '--quiet'] });
  const escritas = [...o.sueltos, ...(o.tras ?? [])];
  if (!escritas.length) throw new Fallo('fatal: No pathspec was given. Which files should I remove?');
  const filtro = filtroDe(repo, escritas);
  const conocidos = [...repo.indice.keys(), ...repo.conflictos.keys()].sort(porNombre);
  const falta = filtro.sinPareja(conocidos);
  if (falta) throw new Fallo(`fatal: pathspec '${falta}' did not match any files`);
  if (!o.carpetas) {
    const carpeta = escritas.find((e) => !/[*?[]/.test(e) && !conocidos.includes(rutaDesde(repo, e)));
    if (carpeta) throw new Fallo(`fatal: not removing '${carpeta.replace(/\/$/, '')}' recursively without -r`);
  }
  const elegidos = conocidos.filter(filtro);
  if (!o.forzar) {
    const e = repo.estado();
    const enIndice = elegidos.filter((r) => e.preparado.some((c) => c.ruta === r));
    const enCarpeta = elegidos.filter((r) => e.sinPreparar.some((c) => c.ruta === r && c.tipo !== 'borrado'));
    const ambos = enIndice.filter((r) => enCarpeta.includes(r));
    const quejarse = (rutas, que, ayuda) => {
      if (rutas.length) throw new Fallo(`error: the following file${rutas.length > 1 ? 's have' : ' has'} ${que}:\n${rutas.map((r) => `    ${r}`).join('\n')}\n(${ayuda})`, 1);
    };
    quejarse(ambos, 'staged content different from both the\nfile and the HEAD', 'use -f to force removal');
    if (!o.soloGit) {
      quejarse(enIndice, 'changes staged in the index', 'use --cached to keep the file, or -f to force removal');
      quejarse(enCarpeta, 'local modifications', 'use --cached to keep the file, or -f to force removal');
    }
  }
  for (const ruta of elegidos) {
    repo.indice.delete(ruta);
    repo.conflictos.delete(ruta);
    if (!o.soloGit) repo.borrar(ruta);
    if (!o.callado) decir(`rm '${ruta}'`);
  }
}

export function mv({ mundo, repo, args }) {
  const o = leerOpciones(args, { forzar: ['-f', '--force'] });
  if (o.sueltos.length < 2) throw new Fallo('usage: git mv [-v] [-f] [-n] [-k] <source> <destination>', 129);
  const destino = o.sueltos.pop();
  const aCarpeta = mundo.carpetas.has(mundo.completar(destino));
  for (const escrita of o.sueltos) {
    const vieja = rutaDesde(repo, escrita).replace(/\/$/, '');
    let nueva = rutaDesde(repo, destino).replace(/\/$/, '');
    if (aCarpeta) nueva = [nueva, vieja.split('/').at(-1)].filter(Boolean).join('/');
    const mueve = [...repo.indice.keys()].filter((r) => r === vieja || r.startsWith(`${vieja}/`));
    const queja = (que) => new Fallo(`fatal: ${que}, source=${vieja}, destination=${nueva}`);
    if (!mueve.length) throw queja(repo.leer(vieja) === undefined ? 'bad source' : 'not under version control');
    if (!o.forzar && repo.leer(nueva) !== undefined) throw queja('destination exists');
    for (const ruta of mueve) {
      const suya = nueva + ruta.slice(vieja.length);
      repo.escribir(suya, repo.leer(ruta));
      repo.borrar(ruta);
      repo.indice.set(suya, repo.indice.get(ruta));
      repo.indice.delete(ruta);
    }
  }
  repo.ordenarIndice();
}

export function clean({ repo, args, decir }) {
  const o = leerOpciones(args, { ensayo: ['-n', '--dry-run'], forzar: ['-f', '--force'], carpetas: ['-d'], todos: ['-x'] });
  if (!o.ensayo && !o.forzar) throw new Fallo('fatal: clean.requireForce is true and -f not given: refusing to clean');
  const { nuevos, ignorados } = repo.estado();
  for (const ruta of repo.agrupar([...nuevos, ...(o.todos ? ignorados : [])])) {
    if (ruta.endsWith('/') && !o.carpetas) continue;
    decir(`${o.ensayo ? 'Would remove' : 'Removing'} ${ruta}`);
    if (!o.ensayo) for (const r of nuevos.concat(ignorados).filter((x) => x === ruta || (ruta.endsWith('/') && x.startsWith(ruta)))) repo.borrar(r);
  }
}
