// Las órdenes que hablan con GitHub: clone, remote, fetch, pull y push.
import { porNombre } from '../objetos.js';
import { Fallo, Repo, corto } from '../repositorio.js';
import { SoloEnTuEquipo, leerOpciones } from '../opciones.js';
import { exigirLimpio, rebasar, uneDesde, unirCon } from './unir.js';

const LEJOS = 'refs/remotes/';

const sinPunto = (url) => url.replace(/\/$/, '').replace(/\.git$/, '');

/** El repositorio que hay en una dirección. Git responde esto si no existe o no se puede ver. */
function pedirSitio(mundo, url) {
  const sitio = mundo.buscarSitio(url);
  if (sitio) return sitio;
  mundo.aparte = true;
  throw new Fallo(/^(https:\/\/|git@)github\.com/.test(url)
    ? `remote: Repository not found.\nfatal: repository '${sinPunto(url)}.git/' not found`
    : `fatal: repository '${url}' does not exist`);
}

function pedirRemoto(repo, nombre) {
  const url = repo.remotos.get(nombre);
  if (!url && /^(https:|git@)/.test(nombre)) throw new SoloEnTuEquipo('Git acepta la dirección completa, pero en esta terminal se usa el nombre del remoto. Créalo con `git remote add origin <dirección>`.');
  if (!url) throw new Fallo(`fatal: '${nombre}' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.`);
  return { url, sitio: pedirSitio(repo.mundo, url) };
}

const copiar = (de, a) => { for (const [h, o] of de.objetos) if (!a.objetos.has(h)) a.objetos.set(h, o); };

// ---------------------------------------------------------- clone y remote

export function clone({ mundo, args, decir }) {
  const o = leerOpciones(args, { rama: ['-b', '--branch', true], origen: ['-o', '--origin', true], hondo: ['--depth', true] });
  const [url, carpeta] = o.sueltos;
  if (!url) throw new Fallo('fatal: You must specify a repository to clone.', 129);
  const nombre = carpeta ?? sinPunto(url).split('/').at(-1);
  const donde = mundo.completar(nombre);
  if (mundo.listar(donde)?.length) throw new Fallo(`fatal: destination path '${nombre}' already exists and is not an empty directory.`);
  decir(`Cloning into '${nombre}'...`);
  const { repo: lejos } = pedirSitio(mundo, url);
  const remoto = o.origen?.[0] ?? 'origin';
  mundo.crearCarpeta(donde);
  const repo = new Repo(mundo, donde, lejos.cabeza.rama);
  mundo.repos.set(donde, repo);
  repo.remotos.set(remoto, url);
  copiar(lejos.almacen, repo.almacen);
  for (const r of lejos.ramas()) repo.refs.set(`${LEJOS}${remoto}/${r}`, lejos.ramaEn(r));
  for (const t of lejos.etiquetas()) repo.refs.set(`refs/tags/${t}`, lejos.refs.get(`refs/tags/${t}`));
  const rama = o.rama?.[0] ?? lejos.cabeza.rama;
  const hash = lejos.ramaEn(rama);
  if (!hash) {
    if (o.rama) throw new Fallo(`fatal: Remote branch ${rama} not found in upstream ${remoto}`);
    decir('warning: You appear to have cloned an empty repository.');
    repo.sigue.set(rama, { remoto, rama });
    return 0;
  }
  ponerCabeza(repo, remoto, lejos);
  repo.cabeza = { rama };
  repo.forzar(hash);
  repo.mover(hash, `clone: from ${url}`);
  repo.sigue.set(rama, { remoto, rama });
  return 0;
}

/** `origin/HEAD` dice cuál es la rama principal allá. */
function ponerCabeza(repo, remoto, lejos) {
  const principal = lejos.cabeza.rama;
  repo.cabezaDe ??= new Map();
  if (!repo.cabezaDe.has(remoto) && lejos.ramaEn(principal)) repo.cabezaDe.set(remoto, principal);
  acomodarCabeza(repo, remoto);
}

function acomodarCabeza(repo, remoto) {
  const principal = repo.cabezaDe?.get(remoto);
  const hash = principal && repo.refs.get(`${LEJOS}${remoto}/${principal}`);
  if (hash) repo.refs.set(`${LEJOS}${remoto}/HEAD`, hash);
}

export function remote({ repo, args, decir }) {
  const o = leerOpciones(args, { hablar: ['-v', '--verbose'] });
  const [accion, nombre, url] = o.sueltos;
  if (!accion || accion === 'show') {
    if (accion && nombre) { pedirRemoto(repo, nombre); decir(`* remote ${nombre}`); return 0; }
    for (const [n, u] of [...repo.remotos].sort(([a], [b]) => porNombre(a, b))) {
      if (!o.hablar) decir(n);
      else { decir(`${n}\t${u} (fetch)`); decir(`${n}\t${u} (push)`); }
    }
    return 0;
  }
  const falta = () => new Fallo(`error: No such remote: '${nombre}'`, 2);
  const ACCIONES = {
    add() {
      if (!url) throw new Fallo('usage: git remote add [<options>] <name> <url>', 129);
      if (repo.remotos.has(nombre)) throw new Fallo(`error: remote ${nombre} already exists.`, 3);
      repo.remotos.set(nombre, url);
    },
    'set-url'() {
      if (!repo.remotos.has(nombre)) throw new Fallo(`error: No such remote '${nombre}'`, 2);
      repo.remotos.set(nombre, url);
    },
    'get-url'() {
      if (!repo.remotos.has(nombre)) throw new Fallo(`error: No such remote '${nombre}'`, 2);
      decir(repo.remotos.get(nombre));
    },
    remove() {
      if (!repo.remotos.delete(nombre)) throw falta();
      for (const r of repo.remotas()) if (r.startsWith(`${nombre}/`)) repo.refs.delete(LEJOS + r);
      for (const [rama, s] of repo.sigue) if (s.remoto === nombre) repo.sigue.delete(rama);
    },
    rename() {
      if (!repo.remotos.has(nombre)) throw falta();
      repo.remotos.set(url, repo.remotos.get(nombre));
      repo.remotos.delete(nombre);
      for (const r of repo.remotas()) if (r.startsWith(`${nombre}/`)) { repo.refs.set(LEJOS + url + r.slice(nombre.length), repo.refs.get(LEJOS + r)); repo.refs.delete(LEJOS + r); }
      for (const s of repo.sigue.values()) if (s.remoto === nombre) s.remoto = url;
      if (repo.cabezaDe?.has(nombre)) repo.cabezaDe.set(url, repo.cabezaDe.get(nombre));
    },
    prune() { traer(repo, nombre, { podar: true }).forEach((l) => decir(l)); },
  };
  ACCIONES.rm = ACCIONES.remove;
  if (!(accion in ACCIONES)) throw new Fallo(`error: unknown subcommand: \`${accion}'`, 129);
  ACCIONES[accion]();
  return 0;
}

// ----------------------------------------------------------- fetch y pull

const ANCHO = 17; // lo que ocupan dos códigos cortos y los puntos

/** Trae lo nuevo sin tocar la carpeta. Responde lo que se dice en la terminal. */
function traer(repo, remoto, { podar = false, soloEstas = null } = {}) {
  const { url, sitio } = pedirRemoto(repo, remoto);
  const lejos = sitio.repo;
  copiar(lejos.almacen, repo.almacen);
  const filas = [];
  if (podar) {
    for (const r of repo.remotas()) {
      const rama = r.slice(remoto.length + 1);
      if (!r.startsWith(`${remoto}/`) || rama === 'HEAD' || lejos.ramaEn(rama)) continue;
      repo.refs.delete(LEJOS + r);
      filas.push([' - [deleted]', '(none)', r]);
    }
  }
  for (const rama of lejos.ramas()) {
    if (soloEstas && !soloEstas.includes(rama)) continue;
    const ref = `${LEJOS}${remoto}/${rama}`;
    const [antes, ahora] = [repo.refs.get(ref), lejos.ramaEn(rama)];
    if (soloEstas) filas.push([' * branch', rama, 'FETCH_HEAD']);
    if (antes !== ahora) {
      const recto = antes && repo.esAncestro(antes, ahora);
      if (!antes) filas.push([' * [new branch]', rama, `${remoto}/${rama}`]);
      else filas.push([recto ? `   ${corto(antes)}..${corto(ahora)}` : ` + ${corto(antes)}...${corto(ahora)}`, rama, `${remoto}/${rama}${recto ? '' : '  (forced update)'}`]);
      repo.refs.set(ref, ahora);
      repo.anotar(ref, antes ?? null, ahora, `fetch ${remoto}: ${antes ? (recto ? 'fast-forward' : 'forced-update') : 'storing head'}`);
    }
  }
  if (!soloEstas) {
    for (const t of lejos.etiquetas()) {
      const ref = `refs/tags/${t}`;
      if (repo.refs.has(ref)) continue;
      repo.refs.set(ref, lejos.refs.get(ref));
      filas.push([' * [new tag]', t, t]);
    }
  }
  // Git solo averigua cuál es la principal cuando trae todas las ramas.
  if (soloEstas) acomodarCabeza(repo, remoto);
  else ponerCabeza(repo, remoto, lejos);
  if (!filas.length) return [];
  const largo = Math.max(10, ...filas.map((f) => f[1].length));
  return [`From ${sinPunto(url)}`, ...filas.map(([que, de, a]) => `${que.padEnd(ANCHO + 3)} ${de.padEnd(largo)} -> ${a}`)];
}

const remotoDe = (repo) => repo.sigue.get(repo.rama)?.remoto ?? (repo.remotos.size === 1 ? [...repo.remotos.keys()][0] : 'origin');

export function fetch({ repo, args, decir }) {
  const o = leerOpciones(args, { podar: ['-p', '--prune'], todos: ['--all'], etiquetas: ['-t', '--tags'] });
  const [remoto = remotoDe(repo), ...ramas] = o.sueltos;
  if (!repo.remotos.size && !o.sueltos.length) return 0;
  for (const r of ramas) if (!pedirRemoto(repo, remoto).sitio.repo.ramaEn(r)) throw new Fallo(`fatal: couldn't find remote ref ${r}`);
  traer(repo, remoto, { podar: o.podar, soloEstas: ramas.length ? ramas : null }).forEach((l) => decir(l));
  const s = repo.sigue.get(repo.rama);
  repo.traido = repo.refs.get(`${LEJOS}${remoto}/${ramas[0] ?? s?.rama}`);
  return 0;
}

const SIN_ACUERDO = `hint: You have divergent branches and need to specify how to reconcile them.
hint: You can do so by running one of the following commands sometime before
hint: your next pull:
hint:
hint:   git config pull.rebase false  # merge
hint:   git config pull.rebase true   # rebase
hint:   git config pull.ff only       # fast-forward only
hint:
hint: You can replace "git config" with "git config --global" to set a default
hint: preference for all repositories. You can also pass --rebase, --no-rebase,
hint: or --ff-only on the command line to override the configured default per
hint: invocation.
fatal: Need to specify how to reconcile divergent branches.`;

export function pull({ repo, args, decir }) {
  const o = leerOpciones(args, { rebase: ['-r', '--rebase'], unir: ['--no-rebase'], recto: ['--ff-only'], podar: ['-p', '--prune'], igual: ['--no-edit'], separado: ['--no-ff'] });
  if (repo.conflictos.size) throw new Fallo('error: Pulling is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add/rm <file>\'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.');
  if (repo.enCurso?.tipo === 'merge') throw new Fallo('error: You have not concluded your merge (MERGE_HEAD exists).\nhint: Please, commit your changes before merging.\nfatal: Exiting because of unfinished merge.');
  const s = repo.sigue.get(repo.rama);
  const [remoto = s?.remoto ?? remotoDe(repo), pedida] = o.sueltos;
  const rama = pedida ?? s?.rama;
  const deConfig = (k) => repo.config.get(k) ?? repo.mundo.persona.config.get(k);
  const conRebase = o.rebase || (!o.unir && !o.recto && deConfig('pull.rebase') === 'true');
  if (conRebase && repo.actual) exigirLimpio(repo, 'pull with rebase', 128);
  if (repo.remotos.has(remoto) || o.sueltos.length) {
    if (pedida && !pedirRemoto(repo, remoto).sitio.repo.ramaEn(pedida)) throw new Fallo(`fatal: couldn't find remote ref ${pedida}`, 1);
    traer(repo, remoto, { podar: o.podar, soloEstas: pedida ? [pedida] : null }).forEach((l) => decir(l));
  }
  if (!rama) {
    throw new Fallo(`There is no tracking information for the current branch.\nPlease specify which branch you want to ${conRebase ? 'rebase against' : 'merge with'}.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=${repo.remotos.size === 1 ? remoto : '<remote>'}/<branch> ${repo.rama}\n`, 1);
  }
  const otro = repo.refs.get(`${LEJOS}${remoto}/${rama}`);
  if (!otro) throw new Fallo(`Your configuration specifies to merge with the ref 'refs/heads/${rama}'\nfrom the remote, but no such ref was fetched.`, 1);
  repo.traido = otro;
  const mio = repo.actual;
  const seSeparan = mio && !repo.esAncestro(mio, otro) && !repo.esAncestro(otro, mio);
  const recto = o.recto || deConfig('pull.ff') === 'only';
  if (seSeparan && !conRebase && !recto && !o.unir && !o.separado && deConfig('pull.rebase') === undefined) throw new Fallo(SIN_ACUERDO);
  const orden = ['pull', ...args].join(' ');
  if (conRebase && mio && !repo.esAncestro(mio, otro)) return rebasar(repo, { nombre: otro, orden }, decir);
  return unirCon(repo, otro, { orden, nombre: otro, soloRecto: recto, siempre: o.separado, porDefecto: uneDesde(repo, rama, sinPunto(repo.remotos.get(remoto))) }, decir);
}

// ------------------------------------------------------------------ push

export function push({ repo, args, decir }) {
  const o = leerOpciones(args, {
    seguir: ['-u', '--set-upstream'], forzar: ['-f', '--force'], conCuidado: ['--force-with-lease'], borrar: ['-d', '--delete'], etiquetas: ['--tags'], conEtiquetas: ['--follow-tags'], todas: ['--all'], ensayo: ['-n', '--dry-run'],
  });
  const { mundo, rama } = repo;
  const [pedido, ...nombres] = o.sueltos;
  if (!pedido && !repo.remotos.size) throw new Fallo('fatal: No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>\n\nTo push to multiple remotes at once, configure a remote group using\n\n    git config remotes.<groupname> "<remote1> <remote2>"\n\nand then push using the group name\n\n    git push <groupname>\n');
  const remoto = pedido ?? remotoDe(repo);
  const { url, sitio } = pedirRemoto(repo, remoto);
  const s = repo.sigue.get(rama);
  if (!nombres.length && !o.etiquetas && !o.todas) {
    if (!rama) throw new Fallo('fatal: You are not currently on a branch.\nTo push the history leading to the current (detached HEAD)\nstate now, use\n\n    git push origin HEAD:<name-of-remote-branch>\n');
    if (!s && !o.seguir && repo.config.get('push.autosetupremote') !== 'true' && mundo.persona.config.get('push.autosetupremote') !== 'true') {
      throw new Fallo(`fatal: The current branch ${rama} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream ${remoto} ${rama}\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.\n`);
    }
    nombres.push(rama);
    if (!s) o.seguir = true;
  }
  if (o.todas) nombres.push(...repo.ramas());
  const cambios = nombres.map((n) => cambioDe(repo, sitio.repo, n, o, url));
  if (o.etiquetas) for (const t of repo.etiquetas()) if (!sitio.repo.refs.has(`refs/tags/${t}`)) cambios.push({ ref: `refs/tags/${t}`, de: t, a: t, hash: repo.refs.get(`refs/tags/${t}`) });
  if (!sitio.puede(mundo.persona)) {
    mundo.aparte = true;
    throw new Fallo(`remote: Permission to ${sitio.completo}.git denied to ${mundo.persona.cuenta}.\nfatal: unable to access '${sinPunto(url)}.git/': The requested URL returned error: 403`);
  }
  return enviar(repo, remoto, url, sitio, cambios, o, decir);
}

/** Qué se quiere cambiar allá: `menu`, `HEAD`, `mia:suya`, `:borrada`, una etiqueta… */
function cambioDe(repo, lejos, escrito, o, url) {
  const forzado = escrito.startsWith('+') || o.forzar || o.conCuidado;
  let [de, a] = escrito.replace(/^\+/, '').split(':');
  if (o.borrar || de === '') { a = o.borrar ? de : a; return { ref: lejos.refs.has(`refs/heads/${a}`) ? `refs/heads/${a}` : lejos.refs.has(`refs/tags/${a}`) ? `refs/tags/${a}` : `refs/heads/${a}`, a, hash: null, borrar: true }; }
  if (de === 'HEAD') {
    a ??= repo.rama;
    if (!a) throw new Fallo(`error: The destination you provided is not a full refname (i.e.,\nstarting with "refs/"). We tried to guess what you meant by:\n\n- Looking for a ref that matches 'HEAD' on the remote side.\n- Checking if the <src> being pushed ('HEAD')\n  is a ref in "refs/{heads,tags}/". If so we add a corresponding\n  refs/{heads,tags}/ prefix on the remote side.\n\nNeither worked, so we gave up. You must fully qualify the ref.\nhint: The <src> part of the refspec is a commit object.\nhint: Did you mean to create a new branch by pushing to\nhint: 'HEAD:refs/heads/HEAD'?\nerror: failed to push some refs to '${url}'`, 1);
  }
  a ??= de;
  const esTag = repo.refs.has(`refs/tags/${de}`) && !repo.ramaEn(de);
  const hash = esTag ? repo.refs.get(`refs/tags/${de}`) : de === 'HEAD' ? repo.actual : repo.ramaEn(de) ?? repo.resolver(de);
  if (!hash) throw new Fallo(`error: src refspec ${de} does not match any\nerror: failed to push some refs to '${url}'`, 1);
  return { ref: `${esTag ? 'refs/tags/' : 'refs/heads/'}${a}`, de, a, hash, forzado };
}

function enviar(repo, remoto, url, sitio, cambios, o, decir) {
  const lejos = sitio.repo;
  const filas = [];
  let rechazo = null;
  copiar(repo.almacen, lejos.almacen);
  for (const c of cambios) {
    const antes = lejos.refs.get(c.ref);
    const suya = `${LEJOS}${remoto}/${c.a}`;
    if (c.borrar) {
      if (!antes) { decir(`error: unable to delete '${c.a}': remote ref does not exist`); decir(`error: failed to push some refs to '${url}'`); return 1; }
      lejos.refs.delete(c.ref);
      repo.refs.delete(suya);
      filas.push([' - [deleted]', c.a, null]);
      continue;
    }
    if (antes === c.hash) { if (c.ref.startsWith('refs/heads/')) { repo.refs.set(suya, c.hash); acomodarCabeza(repo, remoto); } continue; }
    if (!antes) filas.push([c.ref.startsWith('refs/tags/') ? ' * [new tag]' : ' * [new branch]', c.de, c.a]);
    else if (c.ref.startsWith('refs/tags/')) { filas.push([' ! [rejected]', c.de, `${c.a} (already exists)`]); rechazo = 'etiqueta'; continue; } else {
      const recto = lejos.esAncestro(antes, c.hash);
      const viejo = repo.refs.get(suya) !== antes;
      if (!recto && (!c.forzado || (o.conCuidado && viejo))) {
        const motivo = c.forzado ? 'stale info' : viejo ? 'fetch first' : 'non-fast-forward';
        filas.push([' ! [rejected]', c.de, `${c.a} (${motivo})`]);
        rechazo = motivo;
        continue;
      }
      filas.push([recto ? `   ${corto(antes)}..${corto(c.hash)}` : ` + ${corto(antes)}...${corto(c.hash)}`, c.de, `${c.a}${recto ? '' : ' (forced update)'}`]);
    }
    lejos.refs.set(c.ref, c.hash);
    if (c.ref.startsWith('refs/heads/')) {
      repo.anotar(suya, repo.refs.get(suya) ?? null, c.hash, 'update by push');
      repo.refs.set(suya, c.hash);
      acomodarCabeza(repo, remoto);
    }
  }
  // La primera rama que llega a un repositorio vacío queda como la principal.
  if (!lejos.ramaEn(lejos.cabeza.rama) && lejos.ramas().length) lejos.cabeza = { rama: lejos.ramas()[0] };
  sitio.alRecibir?.();
  if (filas.length) {
    decir(`To ${url}`);
    for (const [que, de, a] of filas) decir(`${que.padEnd(ANCHO + 3)} ${de}${a ? ` -> ${a}` : ''}`);
  }
  if (rechazo) {
    decir(`error: failed to push some refs to '${url}'`);
    (RECHAZOS[rechazo] ?? []).forEach((l) => decir(`hint: ${l}`));
    return 1;
  }
  if (!filas.length) decir('Everything up-to-date');
  if (o.seguir) for (const c of cambios) if (!c.borrar && c.ref.startsWith('refs/heads/') && repo.ramaEn(c.de === 'HEAD' ? repo.rama : c.de)) { repo.sigue.set(c.de === 'HEAD' ? repo.rama : c.de, { remoto, rama: c.a }); decir(`branch '${c.de === 'HEAD' ? repo.rama : c.de}' set up to track '${remoto}/${c.a}'.`); }
  return 0;
}

const RECHAZOS = {
  'fetch first': [
    'Updates were rejected because the remote contains work that you do not', 'have locally. This is usually caused by another repository pushing to',
    'the same ref. If you want to integrate the remote changes, use', "'git pull' before pushing again.", "See the 'Note about fast-forwards' in 'git push --help' for details.",
  ],
  'non-fast-forward': [
    'Updates were rejected because the tip of your current branch is behind', 'its remote counterpart. If you want to integrate the remote changes,',
    "use 'git pull' before pushing again.", "See the 'Note about fast-forwards' in 'git push --help' for details.",
  ],
  etiqueta: ['Updates were rejected because the tag already exists in the remote.'],
};
