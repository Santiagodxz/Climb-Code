// La página de GitHub de la práctica. Cada botón es una frase que entiende el motor.
import { h, enLinea, formato, plural } from './formato.js';
import { dibujarHistoria } from './historia.js';
import { salidaPintada } from './terminal.js';

const ESTADOS = { abierta: 'Abierta', unida: 'Unida', cerrada: 'Cerrada' };
const sinComillas = (texto) => texto.trim().replaceAll('"', '”');
let contador = 0;

const boton = (texto, onclick, clase = '') => h('button.boton', { type: 'button', clase, onclick }, texto);

/** Un campo con su nombre. Responde { caja, valor }. */
function campo(nombre, { largo = false, valor = '' } = {}) {
  const id = `github-${++contador}`;
  const el = h(largo ? 'textarea.campo' : 'input.campo', { id, rows: largo ? '3' : null, type: largo ? null : 'text', autocomplete: 'off', spellcheck: 'false' });
  el.value = valor;
  return { caja: h('div.github-campo', null, h('label', { for: id }, nombre), el), el, get valor() { return sinComillas(el.value); } };
}

function elegir(nombre, opciones, valor) {
  const id = `github-${++contador}`;
  const el = h('select.campo', { id }, opciones.map(([v, texto]) => h('option', { value: v, selected: v === valor }, texto)));
  return { caja: h('div.github-campo', null, h('label', { for: id }, nombre), el), el, get valor() { return el.value; } };
}

/** `actuar` hace una frase, como «aprueba la pull request 1», y responde lo que pasó. */
export function crearGitHub({ mundo, motor, actuar }) {
  const caja = h('div.github');
  let vista = 'codigo';
  let abierto = null; // el número del issue o de la pull request que se está viendo
  let nueva = false;
  let aviso = null;

  function hacer(frase, { ir } = {}) {
    const r = actuar({ github: frase });
    aviso = r.nota ?? null;
    if (!r.codigo && ir) ir();
    pintar();
    caja.querySelector(aviso ? '.github-aviso' : 'h3')?.focus();
  }

  const irA = (otra, numero = null) => () => { vista = otra; abierto = numero; nueva = false; aviso = null; pintar(); caja.querySelector('h3')?.focus(); };
  const deQuien = (sitio) => sitio.asuntos.map((a) => a.numero);

  function pintar() {
    const { sitio, sitios, persona } = mundo();
    if (!sitio) { caja.replaceChildren(crearRepositorio()); return; }
    const partes = { codigo: 'Código', issue: 'Issues', pull: 'Pull requests' };
    const abiertos = (tipo) => sitio.asuntos.filter((a) => a.tipo === tipo && a.estado === 'abierta').length;
    caja.replaceChildren(...[
      h('div.github-cabeza', null,
        sitios.size > 1
          ? elegir('Repositorio', [...sitios.keys()].map((n) => [n, n]), sitio.completo).caja
          : h('p.github-nombre', null, sitio.completo),
        sitio.forkDe && h('p.github-dato', null, `Es un fork de ${sitio.forkDe}`)),
      h('div.github-partes', { role: 'group', 'aria-label': 'Partes del repositorio' }, Object.entries(partes).map(([v, texto]) =>
        h('button', { type: 'button', 'aria-pressed': String(vista === v), onclick: irA(v) }, texto, v !== 'codigo' && abiertos(v) > 0 && ` (${abiertos(v)})`))),
      aviso && h('p.consejo.github-aviso', { tabindex: '-1' }, enLinea(aviso)),
      ...VISTAS[vista](sitio, persona),
    ].filter(Boolean));
    caja.querySelector('.github-cabeza select')?.addEventListener('change', (e) => { [abierto, nueva] = [null, false]; hacer(`entra a ${e.target.value}`); });
  }

  function crearRepositorio() {
    const nombre = campo('Nombre del repositorio');
    const con = h('input', { type: 'checkbox', id: `github-${++contador}` });
    const { cuenta } = mundo().persona;
    return h('form.github-nuevo', {
      onsubmit(e) {
        e.preventDefault();
        const limpio = nombre.valor.replace(/\s+/g, '-');
        if (!/^[\w.-]+$/.test(limpio)) { nombre.el.focus(); return; }
        hacer(`crea el repositorio ${cuenta}/${limpio}${con.checked ? ' con un README' : ''}`);
      },
    }, h('h3', { tabindex: '-1' }, 'Crear un repositorio'), h('p.github-dato', null, `Quedará en tu cuenta de práctica, ${cuenta}.`), nombre.caja,
    h('label.github-casilla', null, con, 'Empezar con un README'), h('button.boton.principal', { type: 'submit' }, 'Crear repositorio'));
  }

  const VISTAS = {
    codigo(sitio, persona) {
      const { repo } = sitio;
      const ramas = repo.ramas();
      const archivos = repo.enCommit(repo.ramaEn(repo.cabeza.rama) ?? null);
      const readme = archivos.get('README.md');
      const copiar = boton('Copiar', async () => { await navigator.clipboard?.writeText(sitio.url); copiar.textContent = 'Copiada'; setTimeout(() => { copiar.textContent = 'Copiar'; }, 1500); }, 'discreto');
      const mio = `${persona.cuenta}/${sitio.nombre}`;
      return [
        h('h3', { tabindex: '-1' }, 'Código'),
        h('p.github-direccion', null, h('code', null, sitio.url), copiar),
        h('div.acciones', null,
          sitio.dueno !== persona.cuenta && !mundo().sitios.has(mio) && boton('Hacer un fork', () => hacer(`haz un fork de ${sitio.completo}`)),
          sitio.forkDe && boton('Sincronizar el fork', () => hacer('sincroniza el fork'))),
        ...(ramas.length ? [
          h('p.github-dato', null, `${plural(ramas.length, 'rama', 'ramas')}, ${plural(archivos.size, 'archivo', 'archivos')} en ${repo.cabeza.rama}`),
          h('ul.github-archivos', null, [...archivos.keys()].map((r) => h('li', null, r))),
          dibujarHistoria(repo),
          readme && h('div.github-readme', null, leerMarkdown(repo.almacen.texto(readme))),
        ] : [h('p', null, 'Este repositorio está vacío. Conecta el tuyo con esa dirección y sube tu primera rama.')]),
      ].filter(Boolean);
    },
    issue: (sitio, persona) => (abierto ? [unIssue(sitio, persona)] : nueva ? [nuevoIssue()] : lista(sitio, 'issue', 'Issues', 'Abrir un issue', 'Todavía no hay ningún issue.')),
    pull: (sitio, persona) => (abierto ? [unaPull(sitio, persona)] : nueva ? [nuevaPull(sitio, persona)] : lista(sitio, 'pull', 'Pull requests', 'Abrir una pull request', 'Todavía no hay ninguna pull request.')),
  };

  function lista(sitio, tipo, titulo, abrir, nada) {
    const suyos = sitio.asuntos.filter((a) => a.tipo === tipo).reverse();
    return [
      h('h3', { tabindex: '-1' }, titulo),
      suyos.length ? h('ul.github-lista', null, suyos.map((a) => h('li', null,
        h('button', { type: 'button', onclick: irA(tipo, a.numero) }, h('span.github-titulo', null, a.titulo), h('span.github-dato', null, `#${a.numero}, de ${a.autor}`)), estado(a)))) : h('p', null, nada),
      h('div.acciones', null, boton(abrir, () => { nueva = true; aviso = null; pintar(); caja.querySelector('h3')?.focus(); }, 'principal')),
    ];
  }

  const estado = (a) => h('span.github-estado', { clase: a.estado }, a.tipo === 'issue' ? { abierta: 'Abierto', cerrada: 'Cerrado' }[a.estado] : ESTADOS[a.estado]);
  const volver = (tipo, texto) => boton(texto, irA(tipo), 'discreto');

  function charla(a, persona) {
    const texto = campo('Tu comentario', { largo: true });
    const que = a.tipo === 'pull' ? 'la pull request' : 'el issue';
    const enviar = (frase) => () => { if (!texto.valor) { texto.el.focus(); return; } hacer(frase()); };
    return [
      a.charla.length > 0 && h('ul.github-charla', null, a.charla.map((c) => h('li', { clase: c.veredicto ?? '' },
        h('p.github-dato', null, h('strong', null, c.de), { aprobada: ' aprobó los cambios', cambios: ' pide cambios' }[c.veredicto] ?? ' comentó'), c.texto && h('p', null, enLinea(c.texto))))),
      a.estado === 'abierta' && h('details.github-comentar', null, h('summary', null, 'Comentar'),
        texto.caja,
        h('div.acciones', null,
          boton('Enviar comentario', enviar(() => `comenta en ${que} ${a.numero}: "${texto.valor}"`)),
          a.tipo === 'pull' && a.autor !== persona.nombre && boton('Pedir cambios', enviar(() => `pide cambios en la pull request ${a.numero}: "${texto.valor}"`)))),
    ];
  }

  function unIssue(sitio, persona) {
    const a = sitio.asuntos.find((x) => x.numero === abierto);
    return h('article', null, volver('issue', 'Todos los issues'),
      h('h3', { tabindex: '-1' }, `${a.titulo} `, h('span.github-dato', null, `#${a.numero}`)), h('p', null, estado(a), ` Lo abrió ${a.autor}.`),
      a.texto && h('p', null, enLinea(a.texto)), charla(a, persona),
      a.estado === 'abierta' && h('div.acciones', null, boton('Cerrar el issue', () => hacer(`cierra el issue ${a.numero}`), 'discreto')));
  }

  function nuevoIssue() {
    const [titulo, texto] = [campo('Título'), campo('Explicación', { largo: true })];
    return formulario('Abrir un issue', 'issue', [titulo, texto], () => titulo.valor && `abre un issue con el título "${titulo.valor}"${texto.valor && ` y el texto "${texto.valor}"`}`, titulo);
  }

  function formulario(nombre, tipo, campos, frase, primero) {
    return h('form.github-nuevo', {
      onsubmit(e) {
        e.preventDefault();
        const dicha = frase();
        if (!dicha) { primero.el.focus(); return; }
        const antes = deQuien(mundo().sitio).length;
        hacer(dicha, { ir() { nueva = false; if (deQuien(mundo().sitio).length > antes) abierto = antes + 1; } });
      },
    }, h('h3', { tabindex: '-1' }, nombre), campos.map((c) => c.caja), h('div.acciones', null, h('button.boton.principal', { type: 'submit' }, nombre), volver(tipo, 'Cancelar')));
  }

  function nuevaPull(sitio, persona) {
    if (sitio.forkDe) {
      return h('div.github-nuevo', null, h('h3', { tabindex: '-1' }, 'Abrir una pull request'),
        h('p', null, `Este es tu fork. La pull request se abre en el repositorio original, ${sitio.forkDe}.`),
        h('div.acciones', null, boton(`Ir a ${sitio.forkDe}`, () => { hacer(`entra a ${sitio.forkDe}`, { ir() { vista = 'pull'; nueva = true; } }); }, 'principal')));
    }
    const { repo } = sitio;
    const fork = mundo().sitios.get(`${persona.cuenta}/${sitio.nombre}`);
    const deFork = fork && fork !== sitio ? fork.repo.ramas().map((r) => `${persona.cuenta}:${r}`) : [];
    const ramas = [...deFork.reverse(), ...repo.ramas().filter((r) => r !== repo.cabeza.rama)];
    if (!ramas.length) {
      return h('div.github-nuevo', null, h('h3', { tabindex: '-1' }, 'Abrir una pull request'),
        h('p', null, `En GitHub solo está ${repo.cabeza.rama}. Sube primero una rama con tus cambios.`), volver('pull', 'Volver'));
    }
    const [desde, hacia] = [elegir('De la rama', ramas.map((r) => [r, r]), ramas[0]), elegir('A la rama', repo.ramas().map((r) => [r, r]), repo.cabeza.rama)];
    const [titulo, texto] = [campo('Título'), campo('Explicación', { largo: true })];
    return formulario('Abrir una pull request', 'pull', [desde, hacia, titulo, texto],
      () => titulo.valor && `abre una pull request de ${desde.valor} a ${hacia.valor} con el título "${titulo.valor}"${texto.valor && ` y el texto "${texto.valor}"`}`, titulo);
  }

  function unaPull(sitio, persona) {
    const a = sitio.asuntos.find((x) => x.numero === abierto);
    const puede = sitio.puede(persona);
    const abierta = a.estado === 'abierta';
    const como = elegir('Cómo unirla', [['', 'Con un commit de unión'], [' con squash', 'En un solo commit (squash)'], [' con rebase', 'Commit por commit (rebase)']], '');
    const va = motor.verPull(mundo(), sitio, a);
    return h('article', null, volver('pull', 'Todas las pull requests'),
      tarjetaPull(motor, mundo(), sitio, a),
      charla(a, persona),
      abierta && !puede && h('p.github-dato', null, `Solo quien cuida ${sitio.completo} puede unirla.`),
      abierta && puede && !va.conflictos.length && como.caja,
      h('div.acciones', null,
        abierta && puede && !va.conflictos.length && boton('Unir la pull request', () => hacer(`une la pull request ${a.numero}${como.valor}`), 'principal'),
        abierta && a.autor !== persona.nombre && boton('Aprobar', () => hacer(`aprueba la pull request ${a.numero}`)),
        a.estado === 'unida' && puede && sitio.repo.ramaEn(a.desde) && boton(`Borrar la rama ${a.desde}`, () => hacer(`borra la rama ${a.desde}`)),
        abierta && (puede || a.autor === persona.nombre) && boton('Cerrar sin unir', () => hacer(`cierra la pull request ${a.numero}`), 'discreto')));
  }

  pintar();
  return {
    caja,
    pintar,
    /** Vuelve al principio, como al empezar de nuevo un reto. */
    reiniciar() { [vista, abierto, nueva, aviso] = ['codigo', null, false, null]; pintar(); },
  };
}

/** Una pull request, para mirarla: qué quiere unir, si se puede y qué cambia. */
export function tarjetaPull(motor, mundo, sitio, a) {
  const { repo } = sitio;
  const va = motor.verPull(mundo, sitio, a);
  const cambios = motor.cambiosEntre(repo, repo.enCommit(va.comun), repo.enCommit(va.hash));
  return h('div.github-pull', null,
    h('h3', { tabindex: '-1' }, `${a.titulo} `, h('span.github-dato', null, `#${a.numero}`)),
    h('p', null, h('span.github-estado', { clase: a.estado }, ESTADOS[a.estado]), a.estado === 'unida' ? ` ${va.commits.length === 1 ? 'Se unió 1 commit' : `Se unieron ${va.commits.length} commits`} de ` : ` ${a.autor} quiere unir ${plural(va.commits.length, 'commit', 'commits')} de `, h('code', null, a.desde), ' a ', h('code', null, a.hacia), '.'),
    a.texto && h('p', null, enLinea(a.texto)),
    h('ul.github-commits', null, va.commits.map((c) => h('li', null, repo.tituloDe(c), h('code', null, c.slice(0, 7))))),
    a.estado === 'abierta' && h('p.github-revision', { clase: va.conflictos.length ? 'mal' : 'bien' }, va.conflictos.length ? `Tiene conflictos en ${va.conflictos.join(', ')}` : 'Se puede unir sin conflictos'),
    h('details', null, h('summary', null, `Ver los cambios en ${plural(cambios.length, 'archivo', 'archivos')}`),
      h('pre.codigo.terminal-fija', { tabindex: '0', 'aria-label': 'Cambios' }, salidaPintada(cambios.flatMap((c) => motor.parche(repo, c)).join('\n'), 'git diff'))));
}

/** Lo que se ve en GitHub en un momento de la lección: `issue 1`, `pull request 2` o el código. */
export function pantallaDeGitHub(motor, mundo, pedida) {
  const { sitio } = mundo;
  const [, tipo, n] = pedida.match(/^(issue|pull request) (\d+)$/) ?? [];
  const a = sitio.asuntos.find((x) => x.numero === Number(n));
  const marco = (...hijos) => h('div.github.quieta', null, h('p.github-nombre', null, sitio.completo), hijos);
  const charla = a?.charla.length > 0 && h('ul.github-charla', null, a.charla.map((c) => h('li', null,
    h('p.github-dato', null, h('strong', null, c.de), { aprobada: ' aprobó los cambios', cambios: ' pide cambios' }[c.veredicto] ?? ' comentó'), c.texto && h('p', null, enLinea(c.texto)))));
  if (tipo === 'pull request') return marco(tarjetaPull(motor, mundo, sitio, a), charla);
  if (tipo === 'issue') return marco(h('h3', null, `${a.titulo} `, h('span.github-dato', null, `#${n}`)), h('p', null, h('span.github-estado', { clase: a.estado }, a.estado === 'abierta' ? 'Abierto' : 'Cerrado'), ` Lo abrió ${a.autor}.`), a.texto && h('p', null, enLinea(a.texto)), charla);
  const readme = sitio.repo.enCommit(sitio.repo.ramaEn(sitio.repo.cabeza.rama) ?? null).get('README.md');
  return marco(sitio.repo.ramas().length ? dibujarHistoria(sitio.repo) : h('p', null, 'Este repositorio está vacío.'), readme && h('div.github-readme', null, leerMarkdown(sitio.repo.almacen.texto(readme))));
}

/** Un README como lo muestra GitHub: títulos, listas, enlaces y bloques de código. */
export function leerMarkdown(texto) {
  const partes = texto.split(/^```\w*\n([\s\S]*?)^```$/m);
  return partes.flatMap((parte, i) => {
    if (i % 2) return h('pre.codigo', null, parte.replace(/\n$/, ''));
    return parte.split(/\n{2,}|\n(?=#)|(?<=^#.*)\n/m).map((b) => b.trim()).filter(Boolean).flatMap((bloque) => {
      const titulo = bloque.match(/^(#{1,4}) (.+)$/);
      if (titulo) return h(`p.markdown-${titulo[1].length}`, null, enLinea(titulo[2]));
      return conEnlaces(formato(bloque.replace(/^\* /gm, '- ')));
    });
  });
}

function conEnlaces(elementos) {
  for (const el of elementos) {
    for (const nodo of [...el.querySelectorAll('*'), el].flatMap((x) => [...x.childNodes]).filter((n) => n.nodeType === 3 && /\[.+?\]\(.+?\)/.test(n.data))) {
      nodo.replaceWith(...nodo.data.split(/(\[.+?\]\(.+?\))/).map((p) => { const m = p.match(/^\[(.+?)\]\((.+?)\)$/); return m ? h('span.markdown-enlace', { title: m[2] }, m[1]) : p; }));
    }
  }
  return elementos;
}
