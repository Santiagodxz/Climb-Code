// La orden `git`: encuentra la que se pidió y la ejecuta.
import { parecido } from '../comun.js';
import { Fallo } from './repositorio.js';
import { SoloEnTuEquipo } from './opciones.js';
import { add, clean, commit, config, init, mv, restore, rm, status } from './ordenes/guardar.js';
import { blame, catFile, checkIgnore, diff, log, lsFiles, reflog, revParse, shortlog, show } from './ordenes/mirar.js';
import { branch, cambiarA, checkout, reset, stash, tag } from './ordenes/ramas.js';
import { cherryPick, merge, rebase, revert } from './ordenes/unir.js';
import { clone, fetch, pull, push, remote } from './ordenes/remotas.js';

const ORDENES = {
  add, blame, branch, 'cat-file': catFile, 'check-ignore': checkIgnore, checkout, 'cherry-pick': cherryPick, clean, clone, commit, config, diff, fetch, init, log,
  'ls-files': lsFiles, merge, mv, pull, push, rebase, reflog, remote, reset, restore, revert, 'rev-parse': revParse, rm, shortlog, show, stash, status, switch: cambiarA, tag,
};
const SIN_REPO = ['init', 'clone', 'config'];
/** Existen, pero esta terminal no las hace. */
const OTRAS = ['am', 'apply', 'archive', 'bisect', 'bundle', 'describe', 'difftool', 'fsck', 'gc', 'grep', 'gui', 'gitk', 'help', 'lfs', 'maintenance', 'mergetool', 'notes', 'range-diff', 'sparse-checkout', 'submodule', 'worktree'];

export const NOMBRES = Object.keys(ORDENES);
export const VERSION = '2.56.1';

const USO = `usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]
           <command> [<args>]

These are common Git commands used in various situations:

start a working area
   clone     Clone a repository into a new directory
   init      Create an empty Git repository or reinitialize an existing one

work on the current change
   add       Add file contents to the index
   restore   Restore working tree files

examine the history and state
   diff      Show changes between commits, commit and working tree, etc
   log       Show commit logs
   status    Show the working tree status

grow, mark and tweak your common history
   branch    List, create, or delete branches
   commit    Record changes to the repository
   merge     Join two or more development histories together
   switch    Switch branches

collaborate
   fetch     Download objects and refs from another repository
   pull      Fetch from and integrate with another repository or a local branch
   push      Update remote refs along with associated objects`;

/** Ejecuta `git ...`. Escribe con `decir` y responde el código con que termina. */
export function git(mundo, args, decir) {
  const [nombre, ...resto] = args;
  if (!nombre) { mundo.aparte = true; decir(USO); return 1; }
  if (['--version', '-v', 'version'].includes(nombre)) { mundo.aparte = true; decir(`git version ${VERSION}`); return 0; }
  if (['--help', '-h', 'help'].includes(nombre)) { mundo.aparte = true; decir(USO); return 0; }
  const orden = Object.hasOwn(ORDENES, nombre) ? ORDENES[nombre] : null;
  if (!orden) {
    if (OTRAS.includes(nombre)) throw new SoloEnTuEquipo(`\`git ${nombre}\` existe, pero esta terminal de práctica no la tiene. Pruébala en tu equipo.`);
    const cerca = parecido(nombre, NOMBRES);
    throw new Fallo(`git: '${nombre}' is not a git command. See 'git --help'.${cerca ? `\n\nThe most similar command is\n\t${cerca}` : ''}`, 1);
  }
  const repo = mundo.repoActual();
  if (!repo && !SIN_REPO.includes(nombre)) throw new Fallo('fatal: not a git repository (or any of the parent directories): .git');
  return orden({ mundo, repo, args: resto, decir }) || 0;
}
