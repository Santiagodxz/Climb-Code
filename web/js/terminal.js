// La terminal: órdenes y respuestas con sus colores, para leer o para escribir en ella.
import { h, enLinea } from './formato.js';

const t = (clase, texto) => h(`span.t-${clase}`, null, texto);

/** Una orden: lo que se ejecuta resalta, y los textos entre comillas se distinguen. */
export function ordenPintada(orden) {
  const partes = orden.split(/("(?:[^"\\]|\\.)*"|'[^']*')/);
  return partes.map((p, i) => {
    if (i % 2) return t('texto', p);
    if (i) return p;
    const [, nombre, resto] = p.match(/^(git(?: -\S+)*(?: [a-z][\w-]*)?|[\w-]+)?([\s\S]*)$/);
    return [nombre && t('orden', nombre), resto];
  });
}

/** Los nombres que acompañan a un commit: `(HEAD -> main, origin/main)`. */
const adornos = (texto) => texto.split(/(HEAD(?: -> [\w./-]+)?|tag: [\w./-]+|[\w-]+\/[\w./-]+|[\w./-]+)/).map((p, i) =>
  (i % 2 ? t(p.startsWith('HEAD') ? 'aqui' : p.startsWith('tag:') ? 'codigo' : p.startsWith('origin/') || p.startsWith('upstream/') ? 'mal' : 'bien', p) : t('nota', p)));

const ZONAS = [[/^Changes to be committed:/, 'bien'], [/^(Changes not staged|Untracked files|Unmerged paths)/, 'mal'], [/^(On branch|HEAD detached|Ignored files)/, null]];
const EN_CORTO = /^([MADRCU ])([MADU ]) (?=\S)|^(\?\?|!!) /;

/** Lo que respondió una orden, con los colores que usa Git. */
export function salidaPintada(texto, orden = '') {
  const deGit = /\bgit\b/.test(orden);
  let zona = null;
  let enCambios = false;
  const linea = (l) => {
    if (/^(<{7}|>{7}|={7}$)/.test(l)) return t('rango', l);
    if (!deGit) return /^bash: /.test(l) ? t('mal', l) : l;
    if (/^diff --/.test(l)) enCambios = true;
    if (/^(commit [0-9a-f]{40}|stash@)/.test(l)) enCambios = false;
    if (enCambios) {
      if (/^@@/.test(l)) { const [, rango, resto] = l.match(/^(@@+ .*? @@+)(.*)$/); return [t('rango', rango), resto]; }
      if (/^(diff|index|---|\+\+\+|new file|deleted file|similarity|rename|mode)/.test(l)) return t('fuerte', l);
      return /^ ?\+/.test(l) ? t('bien', l) : /^ ?-/.test(l) ? t('mal', l) : l;
    }
    const cambio = ZONAS.find(([forma]) => forma.test(l));
    if (cambio) [, zona] = cambio;
    if (l.startsWith('\t')) return zona ? t(zona, l) : l;
    if (/^git (status|stash)/.test(orden)) {
      const m = l.match(EN_CORTO);
      if (m) return m[3] ? [t('mal', m[3]), l.slice(2)] : [t('bien', m[1]), t('mal', m[2]), l.slice(2)];
    }
    if (/^git branch/.test(orden)) return l.startsWith('* ') ? ['* ', t('bien', l.slice(2))] : /^ {2}remotes\//.test(l) ? t('mal', l) : l;
    if (/^(error|fatal|CONFLICT|git: )|^ ! \[/.test(l)) return t('mal', l);
    if (l.startsWith('hint:')) return t('nota', l);
    const commit = l.match(/^([*|\\/_ ]*)((?:commit )?\^?[0-9a-f]{7,40})( \([^)]*\))?(.*)$/);
    if (commit) return [t('nota', commit[1]), t('codigo', commit[2]), commit[3] && adornos(commit[3]), commit[4]];
    const barras = l.match(/^(.* \| +\d+ )(\+*)(-*)$/);
    return barras ? [barras[1], t('bien', barras[2]), t('mal', barras[3])] : l;
  };
  return texto.replace(/\n$/, '').split('\n').flatMap((l, i) => [i ? '\n' : null, linea(l)]);
}

/** Órdenes con su respuesta, para leer. */
export const terminalFija = (pasos, etiqueta = 'Terminal') => h('pre.codigo.terminal-fija', { tabindex: '0', 'aria-label': etiqueta }, pasos.flatMap(({ orden, salida }, i) => [
  i > 0 && '\n',
  h('span.terminal-orden', null, h('span.turno', { 'aria-hidden': 'true' }, '$ '), ordenPintada(orden)),
  salida && ['\n', salidaPintada(salida, orden)],
]));

/** Dónde está la persona, como lo dice la terminal: `laguna (main) $`. */
function turno(mundo) {
  const carpeta = mundo.carpeta === mundo.persona.casa ? '~' : mundo.carpeta.split('/').at(-1) || '/';
  const repo = mundo.repoActual();
  const medias = { merge: '|MERGING', rebase: '|REBASE', 'cherry-pick': '|CHERRY-PICKING', revert: '|REVERTING' }[repo?.enCurso?.tipo] ?? '';
  const rama = repo && (repo.rama ?? (repo.enCurso?.tipo === 'rebase' ? repo.enCurso.rama : null) ?? `(${repo.actual?.slice(0, 7)}...)`);
  return [t('fuerte', carpeta), repo && [' ', t('rango', `(${rama}${medias})`)], ' $ '];
}

/** Lo que se puede escribir ahí: nombres de órdenes, de archivos o de ramas que empiecen igual. */
function opcionesPara(mundo, antes, nombres) {
  const palabras = antes.split(' ');
  const palabra = palabras.at(-1);
  if (palabras.length === 1) return [['git ', 'cat ', 'cd ', 'clear ', 'echo ', 'ls ', 'mkdir ', 'mv ', 'nano ', 'pwd ', 'rm ', 'touch '].filter((c) => c.startsWith(palabra)), palabra];
  if (palabras.length === 2 && palabras[0] === 'git') return [nombres.filter((n) => n.startsWith(palabra)).map((n) => `${n} `), palabra];
  const corte = palabra.lastIndexOf('/') + 1;
  const enCarpeta = (mundo.listar(mundo.completar(palabra.slice(0, corte) || '.')) ?? []).filter((x) => x.nombre !== '.git').map((x) => palabra.slice(0, corte) + x.nombre + (x.esCarpeta ? '/' : ' '));
  const repo = palabras[0] === 'git' && mundo.repoActual();
  const ramas = repo ? [...repo.ramas(), ...repo.remotas(), ...repo.etiquetas(), ...repo.remotos.keys()].map((r) => `${r} `) : [];
  return [[...new Set([...enCarpeta, ...ramas])].filter((n) => n.startsWith(palabra)), palabra];
}

const enComun = (lista) => lista.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });

/**
 * Una terminal en la que se escribe. `actuar` hace una orden y responde lo que pasó;
 * `nombres` son las órdenes de Git, para completarlas con la tecla Tab.
 */
export function crearTerminal({ mundo, actuar, nombres, enAcciones, alEnviar, alSalir }) {
  const registro = h('div', { role: 'log', 'aria-label': 'Respuestas de la terminal' });
  const lugar = h('span.turno', { id: 'turno' });
  const campo = h('input', { type: 'text', 'aria-label': 'Escribe una orden', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send' });
  const linea = h('form.terminal-linea', { onsubmit: (e) => { e.preventDefault(); escribir(campo.value); } }, lugar, campo);
  const caja = h('div.terminal', { onclick() { if (!String(getSelection())) campo.focus({ preventScroll: true }); } }, registro, linea);
  const anteriores = [];
  let puesto = 0;

  const alFinal = () => {
    caja.scrollTop = caja.scrollHeight;
    if (document.activeElement === campo) linea.scrollIntoView({ block: 'nearest' }); // en una pantalla baja, el turno puede quedar debajo del borde
  };
  const actualizar = () => { lugar.replaceChildren(...turno(mundo()).flat().filter(Boolean)); };

  /** Agrega lo que pasó con una acción: una orden, un archivo guardado o algo hecho en GitHub. */
  function anotar(accion, r, donde) {
    if (r.limpiar) { registro.replaceChildren(); return; }
    const texto = r.partes.map((p) => p.texto).join('');
    registro.append(h('div.terminal-paso', null,
      typeof accion === 'string' && h('pre', null, h('span.turno', null, donde), ordenPintada(accion)),
      accion.archivo && h('p.terminal-hecho', null, 'Guardaste ', h('code', null, accion.archivo.split('/').slice(4).join('/') || accion.archivo)),
      accion.github && !r.codigo && h('p.terminal-hecho', null, `En GitHub: ${accion.github}`),
      texto && h('pre', null, salidaPintada(texto, typeof accion === 'string' ? accion : '')),
      r.nota && h('p.terminal-nota', null, enLinea(r.nota)),
      (r.avisos ?? []).map((a) => h('p.terminal-aviso', null, enLinea(a)))));
  }

  function escribir(texto) {
    const escrito = texto.trim().replace(/^\$ /, '');
    campo.value = '';
    if (!escrito) return;
    if (anteriores.at(-1) !== escrito) anteriores.push(escrito);
    puesto = anteriores.length;
    // Si se pegan varias líneas, van una por una.
    for (const accion of escrito.includes('\n') ? enAcciones(escrito) : [escrito]) actuar(accion);
    alFinal();
  }

  campo.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      puesto = Math.min(anteriores.length, Math.max(0, puesto + (e.key === 'ArrowUp' ? -1 : 1)));
      campo.value = anteriores[puesto] ?? '';
      requestAnimationFrame(() => campo.setSelectionRange(campo.value.length, campo.value.length));
    } else if (e.key === 'Tab' && !e.shiftKey && campo.value.trim()) {
      const [opciones, palabra] = opcionesPara(mundo(), campo.value, nombres);
      const completa = opciones.length ? enComun(opciones) : palabra;
      if (completa === palabra) return; // no hay nada que completar: Tab sigue su camino
      e.preventDefault();
      campo.value = campo.value.slice(0, campo.value.length - palabra.length) + completa;
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); alEnviar?.(); } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); registro.replaceChildren(); } else if (e.key === 'Escape') alSalir?.();
  });
  campo.addEventListener('paste', (e) => {
    const pegado = e.clipboardData.getData('text');
    if (!pegado.trim().includes('\n')) return;
    e.preventDefault();
    escribir(campo.value + pegado);
  });

  return {
    caja,
    anotar,
    actualizar,
    alFinal,
    donde: () => lugar.textContent,
    vaciar: () => registro.replaceChildren(),
    enfocar: () => campo.focus({ preventScroll: true }),
  };
}
