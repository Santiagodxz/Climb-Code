// Las lecciones de Git: el taller de los retos, los ejemplos de la teoría y cómo se cuenta lo que falta.
import { h, icono, enLinea, plural } from './formato.js';
import { leerTerminal } from './bloques.js';
import { explicarFalla, motorDe } from './ejecutor.js';
import { crearGitHub, pantallaDeGitHub } from './github.js';
import { dibujarHistoria, dibujarZonas } from './historia.js';
import { crearTerminal, ordenPintada, terminalFija } from './terminal.js';

const motorDeGit = () => motorDe('git').preparar();

/** Algo que se dibuja cuando el motor esté listo. */
function alEstarListo(hacer, clase = 'div') {
  const lugar = h(clase);
  motorDeGit().then((motor) => lugar.replaceChildren(...[hacer(motor)].flat().filter(Boolean)))
    .catch((error) => lugar.replaceChildren(h('p.nota', null, explicarFalla(error))));
  return lugar;
}

/** El repositorio donde está la persona o, si salió de él, el que tenga en su casa. */
const repoDe = (mundo) => mundo.repoActual() ?? [...mundo.repos].findLast(([ruta]) => ruta.startsWith(`${mundo.persona.casa}/`))?.[1] ?? null;

const PANELES = { historia: 'Historia', archivos: 'Archivos', github: 'GitHub' };

/**
 * El taller: una terminal con el proyecto a la vista. `antes` prepara el proyecto y
 * `acciones` es lo que la persona ya había hecho. `lista` avisa cuando se puede usar.
 */
export function crearTallerGit({ antes = '', sucesos = [], acciones = [], conGitHub = false, alCambiar, alEnviar, alSalir }) {
  const caja = h(`div.taller.de-git${conGitHub ? '.con-github' : ''}`, null, h('p.nota', null, 'Preparando la terminal…'));
  let sesion = null;
  let partes = null;

  const lista = motorDeGit().then((motor) => {
    sesion = motor.crearSesion({ antes, sucesos });
    partes = armar(motor);
    caja.replaceChildren(...partes.hijos);
    repetir(acciones);
  }).catch((error) => { caja.replaceChildren(h('p.nota', null, explicarFalla(error))); throw error; });
  lista.catch(() => {});

  /** Hace otra vez lo que ya se había hecho. Lo que no se entienda, porque la lección cambió, se deja fuera. */
  function repetir(hechas) {
    const { terminal } = partes;
    terminal.vaciar();
    terminal.actualizar();
    try {
      for (const accion of hechas) {
        const donde = terminal.donde();
        terminal.anotar(accion, sesion.actuar(accion), donde);
        terminal.actualizar();
      }
    } catch (error) { console.warn('No se pudo repetir una acción guardada:', error); }
    actualizar();
    terminal.alFinal();
  }

  function actualizar() {
    partes.terminal.actualizar();
    partes.pintarPaneles();
  }

  function actuar(accion) {
    const donde = partes.terminal.donde();
    const r = sesion.actuar(accion);
    partes.terminal.anotar(accion, r, donde);
    actualizar();
    partes.terminal.alFinal();
    alCambiar?.();
    if (r.abrir) partes.abrir(r.abrir);
    return r;
  }

  function armar(motor) {
    const mundo = () => sesion.mundo;
    const terminal = crearTerminal({ mundo, actuar, nombres: motor.NOMBRES, enAcciones: motor.enAcciones, alEnviar, alSalir });
    const github = conGitHub ? crearGitHub({ mundo, motor, actuar }) : null;
    const archivos = crearArchivos({ mundo, actuar, alCerrar: () => terminal.enfocar() });
    const historia = h('div.panel-historia');
    const cuerpos = { historia, archivos: archivos.caja, ...(github && { github: github.caja }) };
    let activo = 'historia';

    const pestanas = Object.fromEntries(Object.keys(cuerpos).map((p, i, todas) => [p, h('button.pestana', {
      type: 'button', role: 'tab', id: `pestana-${p}`, onclick: () => elegir(p),
      onkeydown(e) {
        const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!paso) return;
        e.preventDefault();
        const otra = todas[(i + paso + todas.length) % todas.length];
        elegir(otra);
        pestanas[otra].focus();
      },
    }, PANELES[p])]));
    const paneles = Object.fromEntries(Object.entries(cuerpos).map(([p, cuerpo]) => [p, h('div.panel', { role: 'tabpanel', 'aria-label': PANELES[p], tabindex: '-1' }, cuerpo)]));

    function elegir(panel) {
      activo = panel;
      for (const p of Object.keys(cuerpos)) {
        pestanas[p].setAttribute('aria-selected', String(p === panel));
        pestanas[p].tabIndex = p === panel ? 0 : -1;
        paneles[p].hidden = p !== panel;
      }
    }
    elegir(activo);

    return {
      terminal,
      hijos: [h('div.pestanas', { role: 'tablist', 'aria-label': 'Tu proyecto' }, Object.values(pestanas)), h('div.paneles', null, Object.values(paneles)), terminal.caja],
      pintarPaneles() {
        const repo = repoDe(mundo());
        historia.replaceChildren(...(repo ? [dibujarZonas(repo), dibujarHistoria(repo)] : [h('p.historia-vacia', null, 'Todavía no hay un repositorio.')]));
        archivos.pintar();
        github?.pintar();
      },
      abrir(ruta) { elegir('archivos'); archivos.abrir(ruta); },
      deNuevo() { elegir('historia'); archivos.cerrar(); github?.reiniciar(); },
    };
  }

  return {
    caja,
    lista,
    leer: () => [...(sesion?.acciones ?? acciones)],
    mundo: () => sesion.mundo,
    /** Vuelve al comienzo o a un momento guardado. */
    async poner(nuevas = []) {
      await lista;
      sesion.reiniciar();
      partes.deNuevo();
      repetir(nuevas);
    },
    async enfocar() { await lista; partes.terminal.enfocar(); },
  };
}

/** Los archivos del proyecto: se abren, se cambian y se guardan. */
function crearArchivos({ mundo, actuar, alCerrar }) {
  const caja = h('div.panel-archivos');
  let abierto = null; // { ruta, campo, texto }

  const carpeta = () => repoDe(mundo())?.trabajo ?? mundo().carpeta;
  const corta = (ruta) => (ruta.startsWith(`${carpeta()}/`) ? ruta.slice(carpeta().length + 1) : ruta.replace(mundo().persona.casa, '~'));

  function pintar() {
    if (abierto) {
      // Un cambio de rama también cambia el archivo que se está viendo, si no se ha tocado aquí.
      const ahora = mundo().archivos.get(abierto.ruta) ?? '';
      if (abierto.campo.value === abierto.texto) abierto.campo.value = ahora;
      abierto.texto = ahora;
      return;
    }
    const antes = `${carpeta()}/`;
    const rutas = [...mundo().archivos.keys()].filter((r) => r.startsWith(antes)).sort();
    caja.replaceChildren(...[
      rutas.length ? h('ul.archivos-lista', null, rutas.map((r) => h('li', null, h('button', { type: 'button', onclick: () => abrir(r) }, corta(r))))) : h('p.historia-vacia', null, 'Esta carpeta está vacía.'),
      nuevo(),
    ]);
  }

  function nuevo() {
    const nombre = h('input.campo', { type: 'text', id: 'archivo-nuevo', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'notas.txt' });
    return h('form.archivo-nuevo', {
      onsubmit(e) { e.preventDefault(); const n = nombre.value.trim().replace(/^\/+/, ''); if (n) abrir(`${carpeta()}/${n}`); else nombre.focus(); },
    }, h('label', { for: 'archivo-nuevo' }, 'Archivo nuevo'), nombre, h('button.boton', { type: 'submit' }, 'Crear'));
  }

  function abrir(ruta) {
    if (mundo().carpetas.has(ruta)) { abierto = null; pintar(); caja.querySelector('button')?.focus(); return; }
    const texto = mundo().archivos.get(ruta) ?? '';
    const campo = h('textarea.campo', {
      'aria-label': `Contenido de ${corta(ruta)}`, rows: '7', spellcheck: 'false', autocapitalize: 'off',
      onkeydown(e) {
        if (((e.ctrlKey || e.metaKey) && ['s', 'Enter'].includes(e.key))) { e.preventDefault(); guardar(); } else if (e.key === 'Escape') cerrar(true);
      },
    });
    campo.value = texto;
    abierto = { ruta, campo, texto };
    caja.replaceChildren(h('p.archivo-abierto', null, corta(ruta)), campo,
      h('div.acciones', null, h('button.boton.principal', { type: 'button', onclick: guardar }, 'Guardar'), h('button.boton.discreto', { type: 'button', onclick: () => cerrar(true) }, 'Cerrar')));
    campo.focus({ preventScroll: true });
  }

  function guardar() {
    const { ruta, campo } = abierto;
    const texto = campo.value && !campo.value.endsWith('\n') ? `${campo.value}\n` : campo.value;
    abierto = null;
    // Guardar sin cambios no es una acción: así no se llena la terminal de avisos.
    if (mundo().archivos.get(ruta) !== texto) actuar({ archivo: ruta, texto });
    else pintar();
    alCerrar();
  }

  function cerrar(conFoco) {
    abierto = null;
    pintar();
    if (conFoco) alCerrar();
  }

  return { caja, pintar, abrir, cerrar: () => { abierto = null; } };
}

// ------------------------------------------------------------------- teoría

const RECIPROCO = { haz: 'hace' };
/** «aprueba la pull request 1» sirve como instrucción y, con un nombre antes, para contar lo que hizo alguien. */
const contada = ({ quien, frase }) => (quien ? `**${quien}** ${frase.replace(/^\S+/, (v) => RECIPROCO[v] ?? v)}` : frase.replace(/^./, (l) => l.toUpperCase()));
const DE_ESCENA = [
  [/^soy (\S+)$/, (_, quien) => (quien === 'Alex' ? 'De vuelta en tu equipo:' : `En el equipo de ${quien}:`)],
  [/^pasan? (.+)$/, (_, cuanto) => (/^un/.test(cuanto) ? `Pasa ${cuanto}.` : `Pasan ${cuanto.replace('dia', 'día')}.`)],
];

/** Dibuja los bloques de Git de una lección. `antes` es lo que ya había en el equipo. */
export const dibujarBloque = (antesDeTodo) => (b) => {
  const antes = `${antesDeTodo}\n${b.antes}`;
  const conMundo = (hacer) => alEstarListo((motor) => hacer(motor, motor.preparado(antes)));
  switch (b.tipo) {
    case 'terminal': return ejemploDeTerminal(b, antes);
    case 'edita': return h('div.salida', null, h('span.salida-titulo', null, 'Edita ', h('code', null, b.nombre)), h('pre', { tabindex: '0', 'aria-label': `${b.nombre}, editado` }, b.contenido.replace(/\n$/, '') || '(vacío)'));
    case 'github': return h('div.en-github', null, h('p.github-dato', null, 'En GitHub'), h('ul', null, b.frases.map((f) => h('li', null, enLinea(contada(f))))));
    case 'escena': return b.guion.trim().split('\n').map((l) => { const [forma, decir] = DE_ESCENA.find(([f]) => f.test(l)); return h('p.escena-git', null, decir(...l.match(forma))); });
    case 'zonas': return conMundo((_, mundo) => dibujarZonas(repoDe(mundo)));
    case 'mapa': return conMundo((_, mundo) => dibujarHistoria(repoDe(mundo)));
    default: return conMundo((motor, mundo) => pantallaDeGitHub(motor, mundo, b.contenido.trim()));
  }
};

/** Un ejemplo de terminal. Con «Probar» se puede seguir desde ahí. */
function ejemploDeTerminal({ pasos, guion }, antes) {
  const fijo = terminalFija(pasos);
  const caja = h('div.ejemplo', null, fijo, h('button.probar', {
    type: 'button', 'aria-label': 'Seguir probando desde este ejemplo',
    async onclick() {
      const taller = crearTallerGit({ antes: `${antes}\n${guion}`, conGitHub: /github\.com|En GitHub/.test(antes + guion) });
      caja.replaceChildren(fijo, taller.caja);
      caja.classList.add('en-uso');
      await taller.enfocar();
    },
  }, 'Probar'));
  return caja;
}

/** El mapa de commits después de unas órdenes escritas como en una terminal. */
export const historiaDespues = (antes = '', codigo = '') => alEstarListo((motor) => dibujarHistoria(repoDe(motor.preparado(`${antes}\n${leerTerminal(codigo).map((p) => p.orden).join('\n')}`))));

// ------------------------------------------------------------------- retos

/** Un guion como solución: las órdenes, y aparte los archivos que se editan y lo que se hace en GitHub. */
export const guionPintado = (guion) => alEstarListo((motor) => {
  const grupos = [];
  for (const a of motor.enAcciones(guion)) {
    const tipo = typeof a === 'string' ? 'orden' : a.archivo ? 'archivo' : 'github';
    if (tipo === grupos.at(-1)?.tipo && tipo !== 'archivo') grupos.at(-1).cosas.push(a);
    else grupos.push({ tipo, cosas: [a] });
  }
  return grupos.map(({ tipo, cosas }) => ({
    orden: () => terminalFija(cosas.map((orden) => ({ orden, salida: '' })), 'Órdenes'),
    archivo: () => h('div.salida', null, h('span.salida-titulo', null, 'Edita ', h('code', null, cosas[0].archivo)), h('pre', null, cosas[0].texto.replace(/\n$/, ''))),
    github: () => h('div.en-github', null, h('p.github-dato', null, 'En GitHub'), h('ul', null, cosas.map((c) => h('li', null, enLinea(contada({ frase: c.github })))))),
  }[tipo]()));
}, 'div.solucion-git');

/** Lo que ya está bien y lo que falta, con lo que hay ahora en su lugar. */
export function detalleGit({ pruebas }) {
  const pasan = pruebas.filter((p) => p.ok).length;
  return [
    h('h3.resumen', null, pruebas.length === 1 ? 'Todavía falta algo' : `Va bien ${pasan} de ${plural(pruebas.length, 'cosa', 'cosas')}`),
    h('ul.revisiones', null, pruebas.map((p) => h('li', { clase: p.ok ? 'bien' : 'mal' }, icono(p.ok ? 'listo' : 'no'),
      h('div', null, h('p', null, enLinea(p.texto), h('span.oculto', null, p.ok ? ' (cumplida)' : ' (falta)')), !p.ok && h('p.ahora', null, enLinea(p.ahora)))))),
  ];
}

export { ordenPintada, terminalFija };
