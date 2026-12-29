// Git responde en inglés. Aquí está, en español, qué quiere decir cada queja y cómo seguir.

const EXPLICACIONES = [
  // Lo que falta o está mal escrito
  [/^fatal: not a git repository/m, () => 'En esta carpeta no hay un repositorio. Entra a la del proyecto con `cd` o crea uno con `git init`.'],
  [/^git: '(.+?)' is not a git command[^\n]*(?:\n\nThe most similar command is\n\t(\S+))?/ms, (_, orden, cerca) => `Git no conoce la orden \`${orden}\`.${cerca ? ` ¿Querías escribir \`git ${cerca}\`?` : ' Revisa cómo está escrita.'}`],
  [/^bash: (\S+): command not found/m, (_, orden) => (/^(status|add|commit|push|pull|switch|branch|log|diff|merge|clone|init|restore|fetch|stash|rebase|checkout)$/.test(orden) ? `Falta \`git\` al principio: \`git ${orden}\`.` : `La terminal no conoce \`${orden}\`. Escribe \`help\` para ver qué hay aquí.`)],
  [/^bash: unexpected EOF/m, () => 'Hay unas comillas que se abren y no se cierran.'],
  [/^bash: syntax error/m, () => 'A la línea le falta una parte: revisa los signos como `>`, `|` y `&&`.'],
  [/^bash: cd: (.+): No such file/m, (_, c) => `No hay una carpeta \`${c}\` aquí. Con \`ls\` ves las que hay.`],
  [/No such file or directory/, () => 'Ese archivo o carpeta no está ahí. Con `ls` ves qué hay y con `pwd`, dónde estás.'],
  [/^error: unknown (?:switch|option) `(.+?)'/m, (_, o) => `Esta orden no tiene la opción \`${o.length === 1 ? '-' : '--'}${o}\`.`],
  [/requires a value/, () => 'A esa opción le falta su valor. Por ejemplo, después de `-m` va el mensaje entre comillas.'],
  [/^(?:fatal|error): pathspec '(.+?)' did not match any/m, (_, r) => `Git no encuentra \`${r}\`. Revisa el nombre con \`git status\` o con \`ls\`.${/ /.test(r) ? '' : ' Si es parte de un mensaje, ponlo entre comillas.'}`],
  [/^fatal: (?:ambiguous argument|bad revision|invalid reference:|invalid upstream|not a valid object name|no branch named|invalid object name|could not resolve|Failed to resolve) ?'?([^':\n]*)/m, (_, n) => `No hay ninguna rama, etiqueta ni commit que se llame \`${n.trim()}\`. Con \`git branch\` ves las ramas y con \`git log --oneline\`, los commits.`],
  [/not something we can merge/, () => 'No hay ninguna rama con ese nombre. Con `git branch -a` las ves todas.'],
  [/does not have any commits yet/, () => 'Todavía no hay ningún commit, así que no hay historia que mostrar.'],
  [/is not a valid (?:branch|tag) name/, () => 'Ese nombre no sirve: no puede llevar espacios ni signos como `~`, `^`, `:` o `?`. Usa guiones.'],

  // Guardar
  [/^Author identity unknown|Please tell me who you are/m, () => 'Git firma cada commit y todavía no sabe quién eres. Configura `user.name` y `user.email`.'],
  [/Aborting commit due to empty commit message/, () => 'El mensaje quedó vacío, y Git no guarda un commit sin mensaje.'],
  [/^Committing is not possible|^error: Committing is not possible/m, () => 'Hay archivos en conflicto. Arréglalos, prepáralos con `git add` y vuelve a intentarlo.'],
  [/nothing added to commit but untracked files present/, () => 'No hay nada preparado. Primero elige qué guardar con `git add`.'],
  [/no changes added to commit/, () => 'Cambiaste archivos, pero no los preparaste. Primero va `git add`.'],
  [/nothing to commit, working tree clean/, () => 'No hay nada nuevo que guardar: todo está en el último commit.'],
  [/^The following paths are ignored by one of your \.gitignore/m, () => 'Ese archivo está en `.gitignore`, así que Git no lo prepara.'],
  [/You have nothing to amend/, () => 'Todavía no hay un commit que corregir.'],
  [/not removing '(.+?)' recursively without -r/, (_, c) => `Es una carpeta. Para quitarla con todo lo que tiene: \`git rm -r ${c}\`.`],
  [/^error: the following files? ha(?:s|ve) (?:local modifications|changes staged|staged content)/m, () => 'Ese archivo tiene cambios que se perderían. Guárdalos en un commit o usa `--cached` si solo quieres que Git deje de seguirlo.'],
  [/clean\.requireForce/, () => '`git clean` borra archivos que no se pueden recuperar, así que pide confirmar: `-n` muestra qué borraría y `-f` lo borra.'],

  // Ramas
  [/a branch named '(.+?)' already exists/, (_, r) => `Ya hay una rama \`${r}\`. Para ir a ella: \`git switch ${r}\`.`],
  [/The branch '(.+?)' is not fully merged|the branch '(.+?)' is not fully merged/i, (_, r) => `La rama \`${r}\` tiene commits que no están en ninguna otra. Si la borras con \`-D\`, los pierdes de vista.`],
  [/[Cc]annot delete branch '(.+?)' (?:checked out|used by worktree)/, () => 'No se puede borrar la rama donde estás. Pásate antes a otra.'],
  [/^fatal: a branch is expected/m, () => '`git switch` espera una rama. Para ir a un commit, agrega `--detach`.'],
  [/^fatal: missing branch or commit argument/m, () => 'Falta decir a qué rama ir.'],
  [/^error: Your local changes to the following files would be overwritten by (\w+)/m, (_, o) => `Tienes cambios sin guardar que se perderían con ${o === 'merge' ? 'la unión' : 'el cambio'}. Haz un commit o apártalos con \`git stash\`.`],
  [/untracked working tree files would be (?:overwritten|removed)/, () => 'Hay un archivo tuyo que Git no sigue y que quedaría tapado por otro con el mismo nombre. Muévelo o guárdalo antes.'],
  [/refusing to merge unrelated histories/, () => 'Las dos historias no tienen ningún commit en común: vienen de repositorios distintos.'],
  [/^CONFLICT \(modify\/delete\)/m, () => 'Una rama borró un archivo que la otra cambió. Decide: `git add` para conservarlo o `git rm` para borrarlo. Después, el commit.'],
  [/^CONFLICT/m, () => 'Las dos ramas cambiaron las mismas líneas y Git no sabe cuál dejar. Abre el archivo, déjalo como debe quedar, prepáralo con `git add` y termina.'],
  [/There is no merge (?:to abort|in progress)/, () => 'No hay ninguna unión a medias.'],
  [/You have not concluded your merge|You must edit all merge conflicts|because you have unmerged files|is unmerged|needs merge/, () => 'Hay una unión sin terminar. Arregla los archivos en conflicto y guárdalos, o déjala con `--abort`.'],
  [/no (?:rebase|cherry-pick or revert) in progress/, () => 'No hay nada a medias que continuar ni cancelar.'],
  [/^error: cannot (?:pull with )?rebase/m, () => 'Para hacer un rebase no puede haber cambios sin guardar. Haz un commit o apártalos con `git stash`.'],
  [/is a merge but no -m option was given/, () => 'Es un commit de unión y tiene dos padres. Con `-m 1` dices que la línea principal es la primera.'],
  [/The previous cherry-pick is now empty/, () => 'Ese cambio ya está en tu rama, así que no queda nada por guardar. Sáltalo con `--skip`.'],
  [/^No stash entries found/m, () => 'No hay nada apartado con `git stash`.'],
  [/fatal: tag '(.+?)' already exists/, (_, e) => `Ya hay una etiqueta \`${e}\`.`],

  // GitHub
  [/! \[rejected\].*\((?:fetch first|non-fast-forward)\)/, () => 'En GitHub hay commits que tú no tienes. Tráelos primero con `git pull` y vuelve a subir.'],
  [/! \[rejected\].*\(stale info\)/, () => 'Alguien subió algo desde la última vez que miraste. Por eso `--force-with-lease` no deja pisarlo: trae los cambios primero.'],
  [/has no upstream branch/, () => 'Git no sabe a qué rama de GitHub subir. La primera vez se dice con `git push -u origin` y el nombre de la rama.'],
  [/There is no tracking information/, () => 'Esta rama no sigue a ninguna de GitHub. Di cuál traer: `git pull origin` y su nombre.'],
  [/No configured push destination|'(.+?)' does not appear to be a git repository/, () => 'Tu repositorio todavía no sabe dónde está GitHub. Agrégalo con `git remote add origin` y la dirección.'],
  [/remote (.+?) already exists/, (_, r) => `Ya hay un remoto \`${r}\`. Con \`git remote -v\` ves a dónde lleva y con \`git remote set-url\` lo cambias.`],
  [/No such remote:? '(.+?)'/, (_, r) => `No hay ningún remoto llamado \`${r}\`. Con \`git remote -v\` ves los que hay.`],
  [/src refspec (\S+) does not match any/, (_, r) => `No tienes ninguna rama \`${r}\` con commits. Revisa el nombre con \`git branch\`.`],
  [/Permission to (\S+?)(?:\.git)? denied/, (_, s) => `No tienes permiso para escribir en \`${s}\`. Haz un fork y sube tus cambios allí.`],
  [/remote: Repository not found|repository '.+' not found/, () => 'Ese repositorio no existe en GitHub, o es privado. Revisa la dirección.'],
  [/couldn't find remote ref|Remote branch .+ not found/, () => 'Esa rama no está en GitHub. Revisa el nombre.'],
  [/Need to specify how to reconcile divergent branches/, () => 'Tú tienes commits nuevos y en GitHub también. Di cómo juntarlos: `git pull --no-rebase` los une y `git pull --rebase` pone los tuyos después.'],
  [/Diverging branches can't be fast-forwarded|Not possible to fast-forward/, () => 'Las dos ramas avanzaron, así que no basta con adelantar una: hay que unirlas.'],
  [/destination path '(.+?)' already exists/, (_, c) => `Ya hay una carpeta \`${c}\` con algo adentro. Clona con otro nombre o entra a esa.`],
];

/** Qué decir en español después de una orden que no salió bien, o null. */
export function explicar(salida, codigo) {
  if (!codigo) return null;
  for (const [forma, decir] of EXPLICACIONES) {
    const m = salida.match(forma);
    if (m) return decir(...m);
  }
  return null;
}
