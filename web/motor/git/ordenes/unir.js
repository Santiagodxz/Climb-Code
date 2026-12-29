// Las órdenes que juntan historias: merge, rebase, cherry-pick y revert.
import { Fallo, corto } from '../repositorio.js';
import { cambiosDe, cambiosEntre, estadistica, parche, resumenDeArchivos } from '../mostrar.js';
import { SoloEnTuEquipo, leerOpciones } from '../opciones.js';
import { anuncio, commit, estadoLargo, mensajeLimpio, pedirFirma } from './guardar.js';
import { quejaDe } from './ramas.js';

const SIN_RESOLVER = (que) => `error: ${que} is not possible because you have unmerged files.
hint: Fix them up in the work tree, and then use 'git add/rm <file>'
hint: as appropriate to mark resolution and make a commit.
fatal: Exiting because of an unresolved conflict.`;

const cambiosCompletos = (repo, antes, despues) => {
  const lista = cambiosEntre(repo, repo.enCommit(antes), repo.enCommit(despues));
  return [...estadistica(repo, lista), ...resumenDeArchivos(lista)];
};

export function merge({ repo, args, decir }) {
  const o = leerOpciones(args, {
    siempre: ['--no-ff'], soloRecto: ['--ff-only'], recto: ['--ff'], juntar: ['--squash'], mensaje: ['-m', '--message', true], cancelar: ['--abort'], seguir: ['--continue'], igual: ['--no-edit'], sinCommit: ['--no-commit'], editar: ['-e', '--edit'], callado: ['-q', '--quiet'],
  });
  if (o.cancelar) {
    if (repo.enCurso?.tipo !== 'merge') throw new Fallo('fatal: There is no merge to abort (MERGE_HEAD missing).');
    repo.forzar(repo.actual);
    repo.enCurso = null;
    return 0;
  }
  if (o.seguir) {
    if (repo.enCurso?.tipo !== 'merge') throw new Fallo('fatal: There is no merge in progress (MERGE_HEAD missing).');
    return commit({ repo, args: [], decir });
  }
  if (repo.conflictos.size) throw new Fallo(SIN_RESOLVER('Merging'));
  if (repo.enCurso?.tipo === 'merge') throw new Fallo('fatal: You have not concluded your merge (MERGE_HEAD exists).\nPlease, commit your changes before you merge.');
  const [nombre] = o.sueltos;
  if (!nombre) throw new Fallo('fatal: No remote for the current branch.', 1);
  const otro = repo.resolver(nombre);
  if (!otro) {
    const alla = repo.remotas().filter((r) => r.endsWith(`/${nombre}`));
    throw new Fallo(`merge: ${nombre} - not something we can merge${alla.length ? `\n\nDid you mean ${alla.length > 1 ? 'one of these' : 'this'}?\n${alla.map((r) => `\t${r}`).join('\n')}` : ''}`, 1);
  }
  const deRemoto = repo.refs.has(`refs/remotes/${nombre}`);
  const que = repo.ramaEn(nombre) ? 'branch' : deRemoto ? 'remote-tracking branch' : repo.refs.has(`refs/tags/${nombre}`) ? 'tag' : 'commit';
  return unirCon(repo, otro, { ...o, nombre, mensaje: o.mensaje?.join('\n\n'), porDefecto: `Merge ${que} '${nombre}'${enRama(repo)}` }, decir);
}

/** Con `--no-edit`, la lista de conflictos se queda en el mensaje: solo el editor la quita. */
const chocaron = ({ conflictos }) => (conflictos.size ? `\n# Conflicts:\n${[...conflictos.keys()].map((c) => `#\t${c}\n`).join('')}` : '');

const enRama = (repo) => (['main', 'master'].includes(repo.rama) ? '' : ` into ${repo.rama ?? 'HEAD'}`);
export const uneDesde = (repo, rama, direccion) => `Merge branch '${rama}' of ${direccion}${enRama(repo)}`;

/** Une otro commit con el actual. `pull` también termina aquí. */
export function unirCon(repo, otro, o, decir) {
  const mio = repo.actual;
  const orden = o.orden ?? `merge ${o.nombre}`;
  if (mio) repo.original = mio;
  if (mio && repo.esAncestro(otro, mio)) { decir(`Already up to date.${o.juntar ? ' (nothing to squash)' : ''}`); return 0; }
  if (!mio) {
    const problema = repo.pasarA(otro);
    if (problema) throw new Fallo(quejaDe(problema, 'merge'), 1);
    repo.mover(otro, `${orden}: ${o.orden ? 'Fast-forward' : 'updating HEAD'}`);
    return 0;
  }
  const recto = repo.esAncestro(mio, otro);
  if (recto && !o.siempre && !o.juntar) {
    decir(`Updating ${corto(mio)}..${corto(otro)}`);
    const problema = repo.pasarA(otro);
    if (problema) throw new Fallo(quejaDe(problema, 'merge'), 1);
    repo.mover(otro, `${orden}: Fast-forward`);
    if (!o.callado) { decir('Fast-forward'); cambiosCompletos(repo, mio, otro).forEach((l) => decir(l)); }
    return 0;
  }
  if (o.soloRecto && !recto) {
    throw new Fallo('hint: Diverging branches can\'t be fast-forwarded, you need to either:\nhint:\nhint: \tgit merge --no-ff\nhint:\nhint: or:\nhint:\nhint: \tgit rebase\nhint:\nhint: Disable this message with "git config set advice.diverging false"\nfatal: Not possible to fast-forward, aborting.');
  }
  const base = repo.comun(mio, otro);
  if (!base) throw new Fallo('fatal: refusing to merge unrelated histories');
  if (o.juntar && recto) decir(`Updating ${corto(mio)}..${corto(otro)}`);
  const sinGuardar = repo.estado().preparado;
  if (sinGuardar.length) throw new Fallo(`error: Your local changes to the following files would be overwritten by merge:\n  ${sinGuardar.map((c) => c.ruta).join('\n  ')}\nMerge with strategy ort failed.`, 2);
  const r = repo.mezclar(base, mio, otro, { nuestra: 'HEAD', suya: o.enMarcas ?? o.nombre });
  const problema = repo.aplicar(r);
  if (problema) throw new Fallo(`${quejaDe(problema, 'merge')}\nMerge with strategy ort failed.`, 2);
  if (o.juntar && recto) decir('Fast-forward');
  r.dice.forEach((l) => decir(l));
  const mensaje = mensajeLimpio(o.mensaje ?? o.porDefecto);
  if (o.juntar) {
    if (r.conflictos.size) { decir('Squash commit -- not updating HEAD'); decir('Automatic merge failed; fix conflicts and then commit the result.'); return 1; }
    if (recto) { decir('Squash commit -- not updating HEAD'); cambiosCompletos(repo, mio, otro).forEach((l) => decir(l)); } else { decir('Squash commit -- not updating HEAD'); decir('Automatic merge went well; stopped before committing as requested'); }
    return 0;
  }
  if (r.conflictos.size || o.sinCommit) {
    repo.enCurso = { tipo: 'merge', otro, mensaje, chocaron: chocaron(r), nombre: o.nombre };
    decir(r.conflictos.size ? 'Automatic merge failed; fix conflicts and then commit the result.' : 'Automatic merge went well; stopped before committing as requested');
    return r.conflictos.size ? 1 : 0;
  }
  const hash = repo.nuevoCommit({ padres: [mio, otro], quien: pedirFirma(repo), mensaje });
  repo.mover(hash, `${orden}: Merge made by the 'ort' strategy.`);
  if (!o.callado) { decir("Merge made by the 'ort' strategy."); cambiosCompletos(repo, mio, hash).forEach((l) => decir(l)); }
  return 0;
}

// ------------------------------------------------- repetir y deshacer commits

/** Aplica sobre el actual lo que cambió un commit, o lo contrario si `alReves`. */
function repetir(repo, hash, { alReves = false, etiqueta }) {
  const c = repo.commit(hash);
  const [antes, despues] = [c.padres[0] ?? null, hash];
  const nombre = etiqueta ?? `${corto(hash)} (${repo.tituloDe(hash)})`;
  return alReves
    ? repo.mezclar(despues, repo.actual, antes, { nuestra: 'HEAD', suya: `parent of ${nombre}` })
    : repo.mezclar(antes, repo.actual, despues, { nuestra: 'HEAD', suya: nombre });
}

const CONSEJO = (tipo) => (tipo === 'rebase' ? `hint: Resolve all conflicts manually, mark them as resolved with
hint: "git add/rm <conflicted_files>", then run "git rebase --continue".
hint: You can instead skip this commit: run "git rebase --skip".
hint: To abort and get back to the state before "git rebase", run "git rebase --abort".
hint: Disable this message with "git config set advice.mergeConflict false"` : `hint: After resolving the conflicts, mark them with
hint: "git add/rm <pathspec>", then run
hint: "git ${tipo} --continue".
hint: You can instead skip this commit with "git ${tipo} --skip".
hint: To abort and get back to the state before "git ${tipo}",
hint: run "git ${tipo} --abort".
hint: Disable this message with "git config set advice.mergeConflict false"`);

function sobreCommits(tipo) {
  const alReves = tipo === 'revert';
  return ({ repo, args, decir }) => {
    const o = leerOpciones(args, { cancelar: ['--abort'], seguir: ['--continue'], saltar: ['--skip'], sinCommit: ['-n', '--no-commit'], igual: ['--no-edit'], editar: ['-e', '--edit'], conOrigen: ['-x'], padre: ['-m', '--mainline', true] });
    const enCurso = repo.enCurso?.tipo === tipo ? repo.enCurso : null;
    if ((o.cancelar || o.seguir || o.saltar) && !enCurso) throw new Fallo(`error: no cherry-pick or revert in progress\nfatal: ${tipo} failed`);
    if (o.cancelar) { repo.enCurso = null; repo.forzar(enCurso.inicio); if (enCurso.inicio !== repo.actual) repo.mover(enCurso.inicio, `reset: moving to ${enCurso.inicio}`); return 0; }
    let pendientes;
    if (o.seguir || o.saltar) {
      if (o.saltar) repo.forzar(repo.actual);
      else {
        if (repo.conflictos.size) throw new Fallo(SIN_RESOLVER('Committing'));
        if (!alReves && !repo.estado().preparado.length) return vacio(repo, decir);
        terminar(repo, enCurso, decir, alReves ? 'commit' : 'commit (cherry-pick)');
      }
      pendientes = enCurso.faltan;
      repo.enCurso = null;
    } else {
      if (!o.sueltos.length) throw new Fallo(`usage: git ${tipo} [--edit] [-n] [-m <parent-number>] [-s] [-S[<keyid>]] <commit>...`, 129);
      if (repo.conflictos.size || repo.enCurso?.tipo === 'rebase' || repo.enCurso?.tipo === 'merge') throw new Fallo(`error: ${alReves ? 'Reverting' : 'Cherry-picking'} is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: ${tipo} failed`);
      pendientes = o.sueltos.flatMap((s) => {
        const rango = s.match(/^(.+)\.\.(.+)$/);
        if (rango) { const lista = repo.historia([repo.resolver(rango[2])], [repo.resolver(rango[1])]); return alReves ? lista : lista.reverse(); }
        const hash = repo.resolver(s);
        if (!hash) throw new Fallo(`fatal: bad revision '${s}'`);
        return [hash];
      });
    }
    const inicio = enCurso?.inicio ?? repo.actual;
    while (pendientes.length) {
      const hash = pendientes.shift();
      const c = repo.commit(hash);
      if (c.padres.length > 1 && !o.padre) throw new Fallo(`error: commit ${hash} is a merge but no -m option was given.\nfatal: ${tipo} failed`);
      const cual = o.padre ? c.padres[Number(o.padre[0]) - 1] : c.padres[0];
      const viejo = repo.tituloDe(hash);
      const mensaje = !alReves ? c.mensaje : `${viejo.startsWith('Revert "') ? `Reapply "${viejo.slice(8)}` : `Revert "${viejo}"`}\n\nThis reverts commit ${hash}${o.padre ? `, reversing\nchanges made to ${cual}` : ''}.\n`;
      const estado = repo.estado();
      if (estado.preparado.length) throw new Fallo(`error: your local changes would be overwritten by ${tipo}.\nhint: commit your changes or stash them to proceed.\nfatal: ${tipo} failed`);
      const r = alReves
        ? repo.mezclar(hash, repo.actual, cual ?? null, { nuestra: 'HEAD', suya: `parent of ${corto(hash)} (${viejo})` })
        : repetir(repo, hash, {});
      const problema = repo.aplicar(r);
      if (problema) throw new Fallo(`${quejaDe(problema, 'merge')}\nfatal: ${tipo} failed`);
      r.dice.forEach((l) => decir(l));
      const esteCommit = { tipo, de: hash, inicio, faltan: pendientes, mensaje, autor: alReves ? null : c.autor, chocaron: chocaron(r) };
      if (r.conflictos.size) {
        repo.enCurso = esteCommit;
        decir(`error: could not ${alReves ? 'revert' : 'apply'} ${corto(hash)}... ${viejo}`);
        decir(CONSEJO(tipo));
        return 1;
      }
      if (o.sinCommit) continue;
      if (!repo.estado().preparado.length) {
        if (alReves) { repo.enCurso = null; throw new Fallo('nothing to commit, working tree clean', 1); }
        repo.enCurso = esteCommit;
        return vacio(repo, decir);
      }
      terminar(repo, esteCommit, decir);
    }
    return 0;
  };
}

/** Un commit que no cambiaría nada. Pasa cuando el cambio ya estaba. */
function vacio(repo, decir) {
  decir('The previous cherry-pick is now empty, possibly due to conflict resolution.\nIf you wish to commit it anyway, use:\n\n    git commit --allow-empty\n\nOtherwise, please use \'git cherry-pick --skip\'');
  estadoLargo(repo, { alGuardar: true }).forEach((l) => decir(l));
  return 1;
}

function terminar(repo, { tipo, mensaje, autor }, decir, como = tipo) {
  const hash = repo.nuevoCommit({ quien: pedirFirma(repo), autor: autor ?? undefined, mensaje });
  repo.mover(hash, `${como}: ${repo.tituloDe(hash)}`);
  anuncio(repo, hash, { conFecha: true }).forEach((l) => decir(l));
}

export const cherryPick = sobreCommits('cherry-pick');
export const revert = sobreCommits('revert');

// ----------------------------------------------------------------- rebase

const huella = (repo, hash) => cambiosDe(repo, hash).flatMap((c) => parche(repo, c).filter((l) => !/^(index|@@)/.test(l))).join('\n');

export function rebase({ repo, args, decir }) {
  const o = leerOpciones(args, { cancelar: ['--abort'], seguir: ['--continue'], saltar: ['--skip'], sobre: ['--onto', true], guiado: ['-i', '--interactive'] });
  if (o.guiado) throw new SoloEnTuEquipo('`git rebase -i` abre un editor con la lista de commits para reordenarlos o juntarlos. Esta terminal no lo tiene: pruébalo en tu equipo.');
  const enCurso = repo.enCurso?.tipo === 'rebase' ? repo.enCurso : null;
  if (o.cancelar || o.seguir || o.saltar) {
    if (!enCurso) throw new Fallo('fatal: no rebase in progress');
    if (o.cancelar) {
      repo.enCurso = null;
      repo.forzar(enCurso.original);
      repo.cabeza = { rama: enCurso.rama };
      repo.anotar('HEAD', repo.actual, enCurso.original, `rebase (abort): returning to refs/heads/${enCurso.rama}`);
      return 0;
    }
    if (o.saltar) repo.forzar(repo.actual);
    else {
      if (repo.conflictos.size) {
        for (const r of repo.conflictos.keys()) decir(`${r}: needs merge`);
        throw new Fallo('You must edit all merge conflicts and then\nmark them as resolved using git add', 1);
      }
      if (repo.estado().sinPreparar.length) throw new Fallo('error: you have staged changes in your working tree', 1);
      const de = repo.commit(enCurso.hechos.at(-1));
      if (repo.estado().preparado.length) {
        const hash = repo.nuevoCommit({ quien: pedirFirma(repo), autor: de.autor, mensaje: de.mensaje });
        repo.mover(hash, `rebase (continue): ${repo.tituloDe(hash)}`);
        anuncio(repo, hash).forEach((l) => decir(l));
      }
    }
    return seguirRebase(repo, enCurso, decir);
  }
  if (enCurso) throw new Fallo('fatal: It seems that there is already a rebase-merge directory, and\nI wonder if you are in the middle of another rebase.');
  const s = repo.sigue.get(repo.rama);
  const nombre = o.sueltos[0] ?? (s && `${s.remoto}/${s.rama}`);
  if (!nombre) throw new Fallo('There is no tracking information for the current branch.\nPlease specify which branch you want to rebase against.\nSee git-rebase(1) for details.\n\n    git rebase \'<branch>\'\n', 1);
  return rebasar(repo, { nombre, sobre: o.sobre?.at(-1) }, decir);
}

/** Un rebase no empieza con cambios sin guardar. */
export function exigirLimpio(repo, que, codigo) {
  const e = repo.estado();
  if (!e.sinPreparar.length && !e.preparado.length) return;
  throw new Fallo(`error: cannot ${que}: ${e.sinPreparar.length ? 'You have unstaged changes.' : 'Your index contains uncommitted changes.'}\nerror: Please commit or stash them.`, codigo);
}

export function rebasar(repo, { nombre, sobre = nombre, orden = 'rebase' }, decir) {
  const [limite, destino] = [nombre, sobre].map((x) => repo.resolver(x));
  if (!limite) throw new Fallo(`fatal: invalid upstream '${nombre}'`);
  exigirLimpio(repo, 'rebase', 1);
  const { rama } = repo;
  if (repo.esAncestro(limite, repo.actual) && sobre === nombre) { decir(`Current branch ${rama} is up to date.`); return 0; }
  const suyas = new Set(repo.historia([limite], [repo.actual]).filter((h) => repo.commit(h).padres.length < 2).map((h) => huella(repo, h)));
  const mios = repo.historia([repo.actual], [limite]).filter((h) => repo.commit(h).padres.length < 2).reverse();
  const repetidos = mios.filter((h) => suyas.has(huella(repo, h)));
  for (const h of repetidos) decir(`warning: skipped previously applied commit ${corto(h)}`);
  if (repetidos.length) decir('hint: use --reapply-cherry-picks to include skipped commits\nhint: Disable this message with "git config set advice.skippedCherryPicks false"');
  const original = repo.actual;
  const problema = repo.pasarA(destino);
  if (problema) throw new Fallo(quejaDe(problema, 'checkout'), 1);
  repo.original = original;
  repo.cabeza = { commit: destino };
  repo.anotar('HEAD', original, destino, `${orden} (start): checkout ${sobre}`);
  return seguirRebase(repo, { tipo: 'rebase', rama, original, sobre: destino, hechos: [], faltan: mios.filter((h) => !repetidos.includes(h)), orden }, decir);
}

function seguirRebase(repo, rebaseo, decir) {
  repo.enCurso = null;
  while (rebaseo.faltan.length) {
    const hash = rebaseo.faltan.shift();
    rebaseo.hechos.push(hash);
    const c = repo.commit(hash);
    const r = repetir(repo, hash, {});
    const problema = repo.aplicar(r);
    if (problema) throw new Fallo(quejaDe(problema, 'merge'), 1);
    if (r.conflictos.size) {
      repo.enCurso = Object.assign(rebaseo, { esperando: true, mensaje: c.mensaje, autor: c.autor, chocaron: chocaron(r) });
      r.dice.forEach((l) => decir(l));
      decir(`error: could not apply ${corto(hash)}... ${repo.tituloDe(hash)}`);
      decir(CONSEJO('rebase'));
      decir(`Could not apply ${corto(hash)}... # ${repo.tituloDe(hash)}`);
      return 1;
    }
    if (!repo.estado().preparado.length) { decir(`dropping ${hash} ${repo.tituloDe(hash)} -- patch contents already upstream`); continue; }
    const nuevo = repo.nuevoCommit({ quien: pedirFirma(repo), autor: c.autor, mensaje: c.mensaje });
    repo.mover(nuevo, `${rebaseo.orden} (pick): ${repo.tituloDe(nuevo)}`);
  }
  const final = repo.actual;
  repo.cabeza = { rama: rebaseo.rama };
  const ref = `refs/heads/${rebaseo.rama}`;
  repo.ponerRef(ref, final, `${rebaseo.orden} (finish): ${ref} onto ${rebaseo.sobre}`);
  repo.anotar('HEAD', final, final, `${rebaseo.orden} (finish): returning to ${ref}`);
  decir(`Successfully rebased and updated ${ref}.`);
  return 0;
}
