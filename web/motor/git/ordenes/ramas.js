// Las órdenes que cambian de lugar o ponen nombres: branch, switch, checkout, reset, tag y stash.
import { porNombre } from '../objetos.js';
import { Fallo, compararMapas, corto } from '../repositorio.js';
import { cambiosEntre, estadistica, parche, rotulo } from '../mostrar.js';
import { SoloEnTuEquipo, filtroDe, leerOpciones, rutaDesde } from '../opciones.js';
import { estadoLargo, lineasDeSeguimiento, mensajeLimpio, pedirFirma, restore } from './guardar.js';

/** Cuánto le lleva una rama a la de GitHub que sigue, y al revés. */
export function seguimiento(repo, rama) {
  const s = repo.sigue.get(rama);
  if (!s) return null;
  const nombre = `${s.remoto}/${s.rama}`;
  const [mia, suya] = [repo.ramaEn(rama), repo.refs.get(`refs/remotes/${nombre}`)];
  if (!suya) return { nombre, falta: true };
  const [a, b] = [repo.ancestros(mia), repo.ancestros(suya)];
  return { nombre, mas: [...a].filter((h) => !b.has(h)).length, menos: [...b].filter((h) => !a.has(h)).length };
}

export const nombreValido = (n) => !/^[-.]|\.\.|[\s~^:?*[\\]|\.lock$|\/$|\/\/|@\{|^@$|\.$/.test(n);

function pedirNombre(nombre) {
  if (!nombreValido(nombre)) throw new Fallo(`fatal: '${nombre}' is not a valid branch name\nhint: See 'git help check-ref-format'\nhint: Disable this message with "git config set advice.refSyntax false"`);
}

// ----------------------------------------------------------------- branch

export function branch({ repo, args, decir }) {
  const o = leerOpciones(args, {
    borrar: ['-d', '--delete'], borrarYa: ['-D'], nombrar: ['-m', '--move'], nombrarYa: ['-M'], todas: ['-a', '--all'], remotas: ['-r', '--remotes'], hablar: ['-v', '--verbose'],
    actual: ['--show-current'], unidas: ['--merged'], sinUnir: ['--no-merged'], seguir: ['-u', '--set-upstream-to', true], dejar: ['--unset-upstream'], forzar: ['-f', '--force'], lista: ['-l', '--list'],
  });
  const [nombre, otro] = o.sueltos;
  if (o.actual) { if (repo.rama) decir(repo.rama); return 0; }
  if (o.borrar || o.borrarYa) return borrarRamas(repo, o, decir);
  if (o.nombrar || o.nombrarYa) return renombrar(repo, otro ? nombre : repo.rama, otro ?? nombre, o.nombrarYa);
  if (o.seguir) return seguirA(repo, nombre ?? repo.rama, o.seguir.at(-1), decir);
  if (o.dejar) { repo.sigue.delete(nombre ?? repo.rama); return 0; }
  if (nombre && !o.unidas && !o.sinUnir && !o.lista) {
    crearRama(repo, nombre, otro, { forzar: o.forzar });
    const s = otro && ramaRemota(repo, otro);
    if (s) { repo.sigue.set(nombre, s); decir(`branch '${nombre}' set up to track '${otro}'.`); }
    return 0;
  }
  listar(repo, o, args.filter((a) => /^-v+$/.test(a)).join('').replace(/-/g, '').length, decir);
  return 0;
}

const ramaRemota = (repo, nombre) => {
  const [remoto, ...resto] = nombre.split('/');
  return repo.remotos.has(remoto) && repo.refs.has(`refs/remotes/${nombre}`) ? { remoto, rama: resto.join('/') } : null;
};

export function crearRama(repo, nombre, desde = 'HEAD', { forzar = false } = {}) {
  pedirNombre(nombre);
  if (repo.ramaEn(nombre) && !forzar) throw new Fallo(`fatal: a branch named '${nombre}' already exists`);
  const hash = repo.resolver(desde);
  if (!hash) throw new Fallo(`fatal: not a valid object name: '${desde === 'HEAD' ? repo.rama : desde}'`);
  repo.ponerRef(`refs/heads/${nombre}`, hash, `branch: Created from ${desde}`);
  return hash;
}

function listar(repo, o, detalle, decir) {
  const filtro = o.unidas || o.sinUnir ? repo.resolver(o.sueltos[0] ?? 'HEAD') : null;
  const pasa = (h) => !filtro || repo.esAncestro(repo.commit(h).hash, filtro) === Boolean(o.unidas);
  const filas = [];
  if (!repo.rama && !o.remotas) {
    const nombre = repo.enCurso?.tipo === 'rebase' ? `(no branch, rebasing ${repo.enCurso.rama})` : `(HEAD detached ${repo.separada?.commit === repo.actual ? 'at' : 'from'} ${repo.separada?.nombre ?? corto(repo.actual)})`;
    filas.push(['*', nombre, repo.actual]);
  }
  if (!o.remotas) for (const r of repo.ramas()) if (pasa(repo.ramaEn(r))) filas.push([r === repo.rama ? '*' : ' ', r, repo.ramaEn(r)]);
  if (o.todas || o.remotas) {
    for (const r of repo.remotas()) {
      const hash = repo.refs.get(`refs/remotes/${r}`);
      if (!pasa(hash)) continue;
      const [remoto, ...resto] = r.split('/');
      const esCabeza = resto.join('/') === 'HEAD';
      filas.push([' ', `${o.todas ? 'remotes/' : ''}${r}`, hash, esCabeza ? `${remoto}/${repo.cabezaDe?.get(remoto)}` : null]);
    }
  }
  const largo = Math.max(...filas.map((f) => f[1].length));
  for (const [marca, nombre, hash, apunta] of filas) {
    if (apunta) { decir(`${marca} ${detalle ? nombre.padEnd(largo) : nombre} -> ${apunta}`); continue; }
    if (!detalle) { decir(`${marca} ${nombre}`); continue; }
    const s = repo.sigue.has(nombre) ? seguimiento(repo, nombre) : null;
    const cuentas = s?.falta ? 'gone' : s ? [s.mas && `ahead ${s.mas}`, s.menos && `behind ${s.menos}`].filter(Boolean).join(', ') : '';
    const entre = s && detalle > 1 ? `[${s.nombre}${cuentas && `: ${cuentas}`}] ` : cuentas ? `[${cuentas}] ` : '';
    decir(`${marca} ${nombre.padEnd(largo)} ${corto(hash)} ${entre}${repo.tituloDe(hash)}`);
  }
}

function borrarRamas(repo, o, decir) {
  if (!o.sueltos.length) throw new Fallo('fatal: branch name required');
  let codigo = 0;
  for (const nombre of o.sueltos) {
    const ref = o.remotas ? `refs/remotes/${nombre}` : `refs/heads/${nombre}`;
    const hash = repo.refs.get(ref);
    if (!hash) { decir(`error: ${o.remotas ? 'remote-tracking branch' : 'branch'} '${nombre}' not found`); codigo = 1; continue; }
    if (nombre === repo.rama && !o.remotas) { decir(`error: cannot delete branch '${nombre}' used by worktree at '${repo.trabajo}'`); codigo = 1; continue; }
    const s = repo.sigue.get(nombre);
    const suya = s && repo.refs.get(`refs/remotes/${s.remoto}/${s.rama}`);
    if (!o.borrarYa && !o.remotas) {
      if (!repo.esAncestro(hash, suya ?? repo.actual)) {
        decir(`error: the branch '${nombre}' is not fully merged`);
        decir(`hint: If you are sure you want to delete it, run 'git branch -D ${nombre}'`);
        decir('hint: Disable this message with "git config set advice.forceDeleteBranch false"');
        codigo = 1;
        continue;
      }
      if (suya && !repo.esAncestro(hash, repo.actual)) {
        decir(`warning: deleting branch '${nombre}' that has been merged to`);
        decir(`         'refs/remotes/${s.remoto}/${s.rama}', but not yet merged to HEAD`);
      }
    }
    repo.ponerRef(ref, null);
    if (!o.remotas) repo.sigue.delete(nombre);
    decir(`Deleted ${o.remotas ? 'remote-tracking branch' : 'branch'} ${nombre} (was ${corto(hash)}).`);
  }
  return codigo;
}

function renombrar(repo, vieja, nueva, forzar) {
  if (!nueva) throw new Fallo('fatal: branch name required');
  pedirNombre(nueva);
  const [ref, otra] = [`refs/heads/${vieja}`, `refs/heads/${nueva}`];
  const hash = repo.refs.get(ref);
  if (!hash && vieja !== repo.rama) throw new Fallo(`fatal: no branch named '${vieja}'`);
  if (repo.refs.has(otra) && !forzar && otra !== ref) throw new Fallo(`fatal: a branch named '${nueva}' already exists`);
  if (hash) {
    const registro = repo.registros.get(ref) ?? [];
    repo.ponerRef(ref, null);
    repo.refs.set(otra, hash);
    repo.registros.set(otra, registro);
    const texto = `Branch: renamed ${ref} to ${otra}`;
    repo.anotar(otra, hash, hash, texto);
    // En la historia de HEAD, la rama desaparece un momento: ese paso cuenta, pero no se ve.
    if (repo.rama === vieja) { repo.anotar('HEAD', hash, null, texto); repo.anotar('HEAD', null, hash, texto); }
  }
  if (repo.sigue.has(vieja)) { repo.sigue.set(nueva, repo.sigue.get(vieja)); if (vieja !== nueva) repo.sigue.delete(vieja); }
  if (repo.rama === vieja) repo.cabeza = { rama: nueva };
  return 0;
}

function seguirA(repo, rama, remota, decir) {
  const s = ramaRemota(repo, remota);
  if (!s) throw new Fallo(`fatal: the requested upstream branch '${remota}' does not exist\nhint:\nhint: If you are planning on basing your work on an upstream\nhint: branch that already exists at the remote, you may need to\nhint: run "git fetch" to retrieve it.\nhint:\nhint: If you are planning to push out a new local branch that\nhint: will track its remote counterpart, you may want to use\nhint: "git push -u" to set the upstream config as you push.\nhint: Disable this message with "git config set advice.setUpstreamFailure false"`);
  repo.sigue.set(rama, s);
  decir(`branch '${rama}' set up to track '${remota}'.`);
  return 0;
}

// --------------------------------------------------------- switch y checkout

export function cambiarA(orden) {
  const { repo, args, decir } = orden;
  const o = leerOpciones(args, { crear: ['-c', '--create', true], crearYa: ['-C', '--force-create', true], separar: ['-d', '--detach'], descartar: ['-f', '--force', '--discard-changes'] });
  const nueva = o.crear?.at(-1) ?? o.crearYa?.at(-1);
  if (nueva) noEnCurso(repo, 'switch branch');
  if (nueva) return estrenar(repo, nueva, o.sueltos[0], decir, Boolean(o.crearYa));
  let [destino] = o.sueltos;
  if (!destino) throw new Fallo('fatal: missing branch or commit argument');
  if (destino === '-') destino = anterior(repo);
  if (o.separar || repo.ramaEn(destino) || enRemotas(repo, destino)) noEnCurso(repo, 'switch branch');
  if (o.separar) return separarse(repo, destino, decir, { aviso: false });
  if (repo.ramaEn(destino) || (destino === repo.rama && !repo.actual)) return irA(repo, destino, decir, o.descartar);
  const remota = enRemotas(repo, destino);
  if (remota) return estrenar(repo, destino, remota, decir);
  if (repo.resolver(destino)) {
    const que = repo.refs.has(`refs/tags/${destino}`) ? 'tag' : repo.refs.has(`refs/remotes/${destino}`) ? 'remote branch' : 'commit';
    throw new Fallo(`fatal: a branch is expected, got ${que} '${destino}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`);
  }
  throw new Fallo(`fatal: invalid reference: ${destino}`);
}

function noEnCurso(repo, que) {
  if (!repo.enCurso && !repo.conflictos.size) return;
  const { tipo } = repo.enCurso ?? {};
  if (repo.conflictos.size && !tipo) throw new Fallo(`error: you need to resolve your current index first\n${[...repo.conflictos.keys()].map((r) => `${r}: needs merge`).join('\n')}`, 1);
  const NOMBRE = { merge: 'merging', rebase: 'rebasing', 'cherry-pick': 'cherry-picking', revert: 'reverting' };
  const SALIDA = tipo === 'merge' ? '"git merge --quit"' : `"git ${tipo} --quit"`;
  throw new Fallo(`fatal: cannot ${que} while ${NOMBRE[tipo]}\nConsider ${SALIDA} or "git worktree add".`);
}

const enRemotas = (repo, nombre) => {
  const de = [...repo.remotos.keys()].filter((r) => repo.refs.has(`refs/remotes/${r}/${nombre}`));
  return de.length === 1 ? `${de[0]}/${nombre}` : null;
};

/** La rama donde se estaba antes, para `git switch -`. */
function anterior(repo) {
  const de = (repo.registros.get('HEAD') ?? []).map((r) => r.texto.match(/^checkout: moving from (.+) to /)?.[1]).find(Boolean);
  if (!de) throw new Fallo('fatal: invalid reference: @{-1}');
  return de;
}

const QUEJAS = {
  checkout: ['checkout', 'before you switch branches', '\nAborting'],
  merge: ['merge', 'before you merge', '\nAborting'],
};

/** Los cambios sin guardar que se perderían. Git prefiere no hacer nada. */
export function quejaDe({ estorban, pisados }, que) {
  const [orden, cuando, final] = QUEJAS[que];
  const lista = (rutas) => rutas.map((r) => `\t${r}`).join('\n');
  return [
    estorban.length && `error: Your local changes to the following files would be overwritten by ${orden}:\n${lista(estorban)}\nPlease commit your changes or stash them ${cuando}.`,
    pisados.length && `error: The following untracked working tree files would be overwritten by ${orden}:\n${lista(pisados)}\nPlease move or remove them ${cuando}.`,
  ].filter(Boolean).join('\n') + final;
}

const dondeEsta = (repo) => repo.rama ?? repo.actual;

function estrenar(repo, nueva, desde, decir, forzar) {
  if (!repo.actual && !desde) {
    pedirNombre(nueva);
    repo.cabeza = { rama: nueva };
    decir(`Switched to a new branch '${nueva}'`);
    return 0;
  }
  pedirNombre(nueva);
  if (repo.ramaEn(nueva) && !forzar) throw new Fallo(`fatal: a branch named '${nueva}' already exists`);
  const hash = repo.resolver(desde ?? 'HEAD');
  if (!hash) throw new Fallo(`fatal: invalid reference: ${desde}`);
  if (desde) mudarse(repo, hash);
  const de = dondeEsta(repo);
  const antes = repo.actual;
  crearRama(repo, nueva, desde ?? 'HEAD', { forzar });
  repo.cabeza = { rama: nueva };
  repo.anotar('HEAD', antes, hash, `checkout: moving from ${de} to ${nueva}`);
  const s = desde && ramaRemota(repo, desde);
  if (s) repo.sigue.set(nueva, s);
  llevados(repo, desde ? decir : () => {});
  if (s) decir(`branch '${nueva}' set up to track '${desde}'.`);
  decir(`Switched to a new branch '${nueva}'`);
  return 0;
}

function mudarse(repo, hash) {
  const problema = repo.pasarA(hash);
  if (problema) throw new Fallo(quejaDe(problema, 'checkout'), 1);
}

/** Los cambios sin guardar que vienen con la persona al cambiar de rama. */
function llevados(repo, decir) {
  const letras = { nuevo: 'A', borrado: 'D', cambiado: 'M' };
  for (const c of compararMapas(repo.enCommit(), new Map([...repo.indice.keys()].map((r) => [r, repo.leer(r) === undefined ? undefined : repo.almacen.guardarTexto(repo.leer(r))]).filter(([, h]) => h)))) decir(`${letras[c.tipo]}\t${c.ruta}`);
}

function irA(repo, rama, decir, descartar) {
  if (rama === repo.rama) {
    if (descartar) repo.forzar(repo.actual);
    if (repo.actual) { repo.anotar('HEAD', repo.actual, repo.actual, `checkout: moving from ${rama} to ${rama}`); llevados(repo, decir); }
    decir(`Already on '${rama}'`);
    const suyo = seguimiento(repo, rama);
    if (suyo) lineasDeSeguimiento(suyo).forEach((l) => decir(l));
    return 0;
  }
  const hash = repo.ramaEn(rama);
  if (descartar) repo.forzar(hash);
  else mudarse(repo, hash);
  const [de, antes, separado] = [dondeEsta(repo), repo.actual, !repo.rama];
  repo.cabeza = { rama };
  repo.anotar('HEAD', antes, hash, `checkout: moving from ${de} to ${rama}`);
  llevados(repo, decir);
  if (separado) alDejar(repo, antes, hash, decir);
  decir(`Switched to branch '${rama}'`);
  const s = seguimiento(repo, rama);
  if (s) lineasDeSeguimiento(s).forEach((l) => decir(l));
  return 0;
}

/** Al salir de un commit suelto, avisa si queda algo que ninguna rama guarda. */
function alDejar(repo, antes, destino, decir) {
  if (antes === destino) return;
  const nombrados = repo.ancestros([...repo.refs.values()].map((h) => repo.commit(h).hash));
  const sueltos = repo.historia([antes]).filter((h) => !nombrados.has(h));
  if (!sueltos.length) { decir(`Previous HEAD position was ${rotulo(repo, antes)}`); return; }
  const varios = sueltos.length > 1;
  decir(`Warning: you are leaving ${sueltos.length} commit${varios ? 's' : ''} behind, not connected to\nany of your branches:\n`);
  sueltos.slice(0, 4).forEach((h) => decir(`  ${rotulo(repo, h)}`));
  if (sueltos.length > 4) decir(` ... and ${sueltos.length - 4} more.`);
  decir(`\nIf you want to keep ${varios ? 'them' : 'it'} by creating a new branch, this may be a good time\nto do so with:\n\n git branch <new-branch-name> ${corto(antes)}\n`);
}

const CONSEJO_SEPARADO = (nombre) => `Note: switching to '${nombre}'.

You are in 'detached HEAD' state. You can look around, make experimental
changes and commit them, and you can discard any commits you make in this
state without impacting any branches by switching back to a branch.

If you want to create a new branch to retain commits you create, you may
do so (now or later) by using -c with the switch command. Example:

  git switch -c <new-branch-name>

Or undo this operation with:

  git switch -

Turn off this advice by setting config variable advice.detachedHead to false
`;

function separarse(repo, destino, decir, { aviso }) {
  const hash = repo.resolver(destino);
  if (!hash) throw new Fallo(`fatal: invalid reference: ${destino}`);
  mudarse(repo, hash);
  const [de, antes, separado] = [dondeEsta(repo), repo.actual, !repo.rama];
  repo.cabeza = { commit: hash };
  repo.separada = { commit: hash, nombre: repo.refDe(destino) && destino !== 'HEAD' ? destino : corto(hash) };
  repo.anotar('HEAD', antes, hash, `checkout: moving from ${de} to ${destino}`);
  llevados(repo, decir);
  if (separado) alDejar(repo, antes, hash, decir);
  else if (aviso) decir(CONSEJO_SEPARADO(destino));
  decir(`HEAD is now at ${rotulo(repo, hash)}`);
  return 0;
}

export function checkout(orden) {
  const { repo, args, decir } = orden;
  const o = leerOpciones(args, { crear: ['-b', true], crearYa: ['-B', true], descartar: ['-f', '--force'], separar: ['--detach'], nuestro: ['--ours'], suyo: ['--theirs'], partes: ['-p', '--patch'] });
  if (o.partes) throw new SoloEnTuEquipo('`git checkout -p` pregunta cambio por cambio. Esta terminal no sabe hacer esas preguntas: pruébalo en tu equipo.');
  if (o.nuestro || o.suyo) return escogerLado(repo, [...o.sueltos, ...(o.tras ?? [])], o.nuestro ? 'nuestro' : 'suyo', decir);
  if (o.crear || o.crearYa) { noEnCurso(repo, 'switch branch'); return estrenar(repo, (o.crear ?? o.crearYa).at(-1), o.sueltos[0], decir, Boolean(o.crearYa)); }
  let [destino, ...rutas] = o.sueltos;
  if (o.tras) {
    if (destino) traerDe(repo, destino, o.tras);
    else restore({ repo, args: ['--', ...o.tras] });
    return 0;
  }
  if (!destino) return 0;
  if (destino === '-') destino = anterior(repo);
  const esCommit = repo.resolver(destino);
  if (rutas.length && esCommit) {
    const antes = new Map(repo.indice);
    traerDe(repo, destino, rutas);
    const n = compararMapas(antes, repo.indice).length;
    decir(`Updated ${n} path${n === 1 ? '' : 's'} from ${corto(esCommit)}`);
    return 0;
  }
  if (!rutas.length && (repo.ramaEn(destino) || (esCommit && destino !== repo.rama) || enRemotas(repo, destino))) {
    noEnCurso(repo, 'switch branch');
    if (repo.ramaEn(destino)) return o.separar ? separarse(repo, destino, decir, { aviso: false }) : irA(repo, destino, decir, o.descartar);
    if (esCommit) return separarse(repo, destino, decir, { aviso: !o.separar });
    return estrenar(repo, destino, enRemotas(repo, destino), decir);
  }
  rutas = o.sueltos;
  const filtro = filtroDe(repo, rutas);
  const falta = filtro.sinPareja([...repo.indice.keys()]);
  if (falta) throw new Fallo(`error: pathspec '${falta}' did not match any file(s) known to git`, 1);
  const distintos = [...repo.indice.keys()].filter((r) => filtro(r) && (repo.leer(r) === undefined || repo.almacen.guardarTexto(repo.leer(r)) !== repo.indice.get(r)));
  restore({ repo, args: ['--', ...rutas] });
  decir(`Updated ${distintos.length} path${distintos.length === 1 ? '' : 's'} from the index`);
  return 0;
}

/** Trae archivos de un commit. A diferencia de `restore`, no borra los que allá no estaban. */
function traerDe(repo, commit, rutas) {
  const hash = repo.resolver(commit);
  if (!hash) throw new Fallo(`fatal: invalid reference: ${commit}`);
  const suyos = repo.enCommit(hash);
  const filtro = filtroDe(repo, rutas);
  const falta = filtro.sinPareja([...suyos.keys()]);
  if (falta) throw new Fallo(`error: pathspec '${falta}' did not match any file(s) known to git`, 1);
  for (const [ruta, h] of suyos) if (filtro(ruta)) { repo.conflictos.delete(ruta); repo.poner(ruta, h); }
}

function escogerLado(repo, rutas, lado, decir) {
  const elegidas = rutas.map((r) => rutaDesde(repo, r));
  for (const r of elegidas) {
    const hash = repo.conflictos.get(r)?.[lado];
    if (!hash) throw new Fallo(`error: path '${r}' does not have ${lado === 'nuestro' ? 'our' : 'their'} version`, 1);
    repo.escribir(r, repo.almacen.texto(hash));
  }
  decir(`Updated ${elegidas.length} path${elegidas.length === 1 ? '' : 's'} from the index`);
  return 0;
}

// ------------------------------------------------------------------ reset

export function reset({ repo, args, decir }) {
  const o = leerOpciones(args, { suave: ['--soft'], medio: ['--mixed'], duro: ['--hard'], callado: ['-q', '--quiet'] });
  const [primero, ...resto] = o.sueltos;
  const esCommit = primero && repo.resolver(primero);
  const rutas = [...(primero && !esCommit ? [primero] : []), ...resto, ...(o.tras ?? [])];
  const destino = esCommit || repo.actual;
  if (primero && !esCommit && !repo.mundo.existe(repo.mundo.completar(primero)) && !repo.indice.has(primero)) {
    throw new Fallo(`fatal: ambiguous argument '${primero}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'`);
  }
  if (rutas.length) {
    if (o.duro || o.suave) throw new Fallo(`fatal: Cannot do ${o.duro ? 'hard' : 'soft'} reset with paths.`);
    const filtro = filtroDe(repo, rutas);
    const nuevos = repo.enCommit(destino);
    for (const r of new Set([...nuevos.keys(), ...repo.indice.keys(), ...repo.conflictos.keys()])) {
      if (!filtro(r)) continue;
      repo.conflictos.delete(r);
      if (nuevos.has(r)) repo.indice.set(r, nuevos.get(r));
      else repo.indice.delete(r);
    }
    repo.ordenarIndice();
    if (!o.callado) sinPreparar(repo, decir);
    return 0;
  }
  if (o.suave && repo.enCurso?.tipo === 'merge') throw new Fallo('fatal: Cannot do a soft reset in the middle of a merge.');
  if (o.duro) repo.forzar(destino);
  else if (!o.suave) { repo.indice = repo.enCommit(destino); repo.conflictos.clear(); }
  if (!o.suave && repo.enCurso && repo.enCurso.tipo !== 'rebase') repo.enCurso = null;
  if (destino) {
    repo.original = repo.actual;
    repo.mover(destino, `reset: moving to ${primero ?? 'HEAD'}`);
  }
  if (o.duro) decir(`HEAD is now at ${rotulo(repo, destino)}`);
  else if (!o.suave && !o.callado) sinPreparar(repo, decir);
  return 0;
}

function sinPreparar(repo, decir) {
  const e = repo.estado();
  if (!e.sinPreparar.length) return;
  decir('Unstaged changes after reset:');
  for (const c of e.sinPreparar) decir(`${c.tipo === 'borrado' ? 'D' : 'M'}\t${c.ruta}`);
}

// -------------------------------------------------------------------- tag

export function tag({ repo, args, decir }) {
  const o = leerOpciones(args, { anotada: ['-a', '--annotate'], mensaje: ['-m', '--message', true], borrar: ['-d', '--delete'], lista: ['-l', '--list'], lineas: ['-n'], forzar: ['-f', '--force'] });
  const [nombre, desde] = o.sueltos;
  if (o.borrar) {
    let codigo = 0;
    for (const n of o.sueltos) {
      const hash = repo.refs.get(`refs/tags/${n}`);
      if (!hash) { decir(`error: tag '${n}' not found.`); codigo = 1; continue; }
      repo.refs.delete(`refs/tags/${n}`);
      decir(`Deleted tag '${n}' (was ${corto(hash)})`);
    }
    return codigo;
  }
  if (!nombre || o.lista) {
    const filtro = nombre ? new RegExp(`^${nombre.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`) : null;
    for (const n of repo.etiquetas()) {
      if (filtro && !filtro.test(n)) continue;
      const objeto = repo.almacen.leer(repo.refs.get(`refs/tags/${n}`));
      decir(o.lineas ? `${n.padEnd(15)} ${objeto.mensaje.split('\n')[0]}` : n);
    }
    return 0;
  }
  if (!nombreValido(nombre)) throw new Fallo(`fatal: '${nombre}' is not a valid tag name.`);
  if (repo.refs.has(`refs/tags/${nombre}`) && !o.forzar) throw new Fallo(`fatal: tag '${nombre}' already exists`);
  const hash = repo.resolver(desde ?? 'HEAD');
  if (!hash) throw new Fallo(`fatal: Failed to resolve '${desde ?? 'HEAD'}' as a valid ref.`);
  if (o.anotada && !o.mensaje) throw new SoloEnTuEquipo('Sin `-m`, Git abre un editor para que escribas el mensaje. En esta terminal, escríbelo así: `git tag -a v1.0 -m "Tu mensaje"`.');
  const suyo = o.mensaje ? repo.almacen.guardarEtiqueta({ commit: hash, nombre, quien: pedirFirma(repo), mensaje: mensajeLimpio(o.mensaje.join('\n\n')) }) : hash;
  repo.refs.set(`refs/tags/${nombre}`, suyo);
  return 0;
}

// ------------------------------------------------------------------ stash

export function stash({ repo, args, decir }) {
  const [accion = 'push', ...resto] = args.length && !args[0].startsWith('-') ? args : ['push', ...args];
  const ACCIONES = {
    push: () => guardar(repo, resto, decir),
    list: () => repo.guardados.forEach((g, i) => decir(`stash@{${i}}: ${g.texto}`)),
    pop: () => sacar(repo, resto, decir, true),
    apply: () => sacar(repo, resto, decir, false),
    drop: () => {
      const i = cual(repo, resto);
      const [g] = repo.guardados.splice(i, 1);
      decir(`Dropped ${comoSeLlama(resto, i)} (${g.hash})`);
    },
    clear: () => { repo.guardados = []; },
    show: () => {
      const o = leerOpciones(resto, { parche: ['-p', '--patch'], stat: ['--stat'] });
      const c = repo.commit(repo.guardados[cual(repo, o.sueltos)].hash);
      const lista = cambiosEntre(repo, repo.enCommit(c.padres[0]), repo.almacen.leerArbol(c.arbol));
      (o.parche ? lista.flatMap((x) => parche(repo, x)) : estadistica(repo, lista)).forEach((l) => decir(l));
    },
  };
  if (!(accion in ACCIONES)) throw new Fallo(`fatal: subcommand wasn't specified; 'push' can't be assumed due to unexpected token '${accion}'`);
  return ACCIONES[accion]() ?? 0;
}

function cual(repo, args) {
  if (!repo.guardados.length) throw new Fallo('No stash entries found.');
  const pedido = args.find((a) => !a.startsWith('-'));
  const i = pedido === undefined ? 0 : Number(pedido.match(/^(?:stash@\{)?(\d+)\}?$/)?.[1] ?? NaN);
  if (!repo.guardados[i]) throw new Fallo(Number.isNaN(i) ? `error: '${pedido}' is not a stash-like commit` : `error: stash@{${i}} is not a valid reference`, 1);
  return i;
}

/** Git repite el nombre que le escribieron; si no hubo o fue solo el número, pone el completo. */
const comoSeLlama = (args, i) => args.find((a) => a.startsWith('stash@')) ?? `refs/stash@{${i}}`;

function guardar(repo, args, decir) {
  const o = leerOpciones(args, { mensaje: ['-m', '--message', true], sueltos_: ['-u', '--include-untracked'], preparado: ['-S', '--staged'], dejar: ['-k', '--keep-index'], partes: ['-p', '--patch'] });
  if (o.partes) throw new SoloEnTuEquipo('`git stash -p` pregunta cambio por cambio. Esta terminal no sabe hacer esas preguntas: pruébalo en tu equipo.');
  if (!repo.actual) throw new Fallo('fatal: You do not have the initial commit yet', 1);
  const nuevos = o.sueltos_ ? repo.estado().nuevos : [];
  if (repo.limpio && !nuevos.length) { decir('No local changes to save'); return 0; }
  const quien = pedirFirma(repo);
  const donde = `${repo.rama ?? '(no branch)'}: ${rotulo(repo, repo.actual)}`;
  const indice = repo.nuevoCommit({ padres: [repo.actual], quien, mensaje: `index on ${donde}\n` });
  const conLosNuevos = o.sueltos_ && repo.nuevoCommit({ arbol: repo.almacen.guardarArbol(new Map(nuevos.map((r) => [r, repo.almacen.guardarTexto(repo.leer(r))]))), padres: [], quien, mensaje: `untracked files on ${donde}\n` });
  const texto = o.mensaje ? `On ${repo.rama ?? '(no branch)'}: ${o.mensaje.at(-1)}` : `WIP on ${donde}`;
  // También cuenta el archivo que ya no se sigue, si sigue en la carpeta.
  const enCarpeta = new Map([...new Set([...repo.enCommit().keys(), ...repo.indice.keys()])].sort(porNombre)
    .filter((r) => repo.leer(r) !== undefined).map((r) => [r, repo.almacen.guardarTexto(repo.leer(r))]));
  const hash = repo.nuevoCommit({ arbol: repo.almacen.guardarArbol(enCarpeta), padres: [repo.actual, indice, ...(conLosNuevos ? [conLosNuevos] : [])], quien, mensaje: texto });
  repo.guardados.unshift({ hash, texto });
  nuevos.forEach((r) => repo.borrar(r));
  repo.forzar(repo.actual);
  repo.original = repo.actual;
  repo.anotar('HEAD', repo.actual, repo.actual, 'reset: moving to HEAD');
  decir(`Saved working directory and index state ${texto}`);
  return 0;
}

function sacar(repo, args, decir, quitar) {
  const o = leerOpciones(args, { indice: ['--index'], callado: ['-q', '--quiet'] });
  const i = cual(repo, o.sueltos);
  const { hash } = repo.guardados[i];
  const c = repo.commit(hash);
  const sueltos = c.padres[2] ? repo.enCommit(c.padres[2]) : new Map();
  const r = repo.mezclar(repo.enCommit(c.padres[0]), new Map(repo.indice), repo.almacen.leerArbol(c.arbol), { nuestra: 'Updated upstream', suya: 'Stashed changes' });
  const antes = new Map(repo.indice);
  const sucios = new Set(repo.estado().sinPreparar.map((x) => x.ruta));
  const chocan = compararMapas(antes, r.queda).map((x) => x.ruta).concat([...r.conflictos.keys()]).filter((x) => sucios.has(x));
  if (chocan.length) {
    decir(quejaDe({ estorban: chocan, pisados: [] }, 'merge'));
    if (quitar) decir('The stash entry is kept in case you need it again.');
    return 1;
  }
  const problema = repo.aplicar(r);
  if (problema) { decir(quejaDe(problema, 'merge')); if (quitar) decir('The stash entry is kept in case you need it again.'); return 1; }
  if (repo.commit(c.padres[0]).arbol === c.arbol) decir('Already up to date.');
  r.dice.forEach((l) => decir(l));
  if (!r.conflictos.size) {
    // Lo que ya existía vuelve sin preparar; lo nuevo sigue preparado.
    const despues = new Map(repo.indice);
    repo.indice = antes;
    for (const [ruta, h] of despues) if (!antes.has(ruta)) repo.indice.set(ruta, h);
    repo.ordenarIndice();
  }
  let tapados = false;
  for (const [ruta, h] of sueltos) {
    if (repo.leer(ruta) === undefined) repo.escribir(ruta, repo.almacen.texto(h));
    else { decir(`${ruta} already exists, no checkout`); tapados = true; }
  }
  if (tapados) decir('error: could not restore untracked files from stash');
  if (!o.callado) estadoLargo(repo).forEach((l) => decir(l));
  if (r.conflictos.size || tapados) { if (quitar) decir('The stash entry is kept in case you need it again.'); return tapados ? 128 : 1; }
  if (quitar) {
    repo.guardados.splice(i, 1);
    decir(`Dropped ${comoSeLlama(args, i)} (${hash})`);
  }
  return 0;
}
