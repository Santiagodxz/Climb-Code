// El mapa de un repositorio: sus commits, sus ramas y en qué lugar está cada cambio.
import { h, icono, plural } from './formato.js';

const FILA = 36;
const CARRIL = 18;
const BORDE = 12;

/** En qué carril va cada commit. El primero es siempre el de la rama principal. */
function acomodar(repo, orden, principal) {
  const lugar = new Map(orden.map((x, fila) => [x, { fila }]));
  const carriles = [];
  const libre = () => { const i = carriles.findIndex((c, n) => !c && (n || !principal)); return i < 0 ? carriles.length : i; };
  if (principal && lugar.has(principal)) carriles[0] = principal;
  for (const x of orden) {
    let carril = carriles.indexOf(x);
    if (carril < 0) carril = libre();
    lugar.get(x).carril = carril;
    carriles.forEach((c, i) => { if (c === x) carriles[i] = null; });
    repo.commit(x).padres.forEach((p, n) => {
      if (!lugar.has(p) || carriles.includes(p)) return;
      carriles[n ? libre() : carril] = p;
    });
  }
  return lugar;
}

function trazo(de, a, esUnion) {
  const x = (l) => BORDE + l.carril * CARRIL;
  const y = (l) => l.fila * FILA + FILA / 2;
  const [x1, y1, x2, y2] = [x(de), y(de), x(a), y(a)];
  if (x1 === x2) return `M${x1} ${y1}V${y2}`;
  const medio = FILA * 0.55;
  // Una unión se abre al salir del commit; una rama que nace vuelve justo antes de su origen.
  return esUnion
    ? `M${x1} ${y1}C${x1} ${y1 + medio} ${x2} ${y1 + FILA - medio} ${x2} ${y1 + FILA}V${y2}`
    : `M${x1} ${y1}V${y2 - FILA}C${x1} ${y2 - FILA + medio} ${x2} ${y2 - medio} ${x2} ${y2}`;
}

const etiqueta = (clase, texto, dicho) => h(`span.marca-commit.${clase}`, { title: dicho }, texto, h('span.oculto', null, ` (${dicho})`));

/** Los nombres que señalan cada commit. */
function nombresDe(repo) {
  const de = new Map();
  const poner = (hash, el) => { const c = hash && repo.commit(hash)?.hash; if (c) de.set(c, [...(de.get(c) ?? []), el]); };
  if (repo.rama) poner(repo.actual, etiqueta('aqui', repo.rama, repo.trabajo ? 'la rama donde estás' : 'la rama principal'));
  else poner(repo.actual, etiqueta('aqui', 'HEAD', 'estás aquí, sin rama'));
  for (const r of repo.ramas()) if (r !== repo.rama) poner(repo.ramaEn(r), etiqueta('rama', r, 'rama'));
  for (const r of repo.remotas().filter((x) => !x.endsWith('/HEAD'))) {
    const hash = repo.refs.get(`refs/remotes/${r}`);
    const [remoto, rama] = [r.slice(0, r.indexOf('/')), r.slice(r.indexOf('/') + 1)];
    // Junto a la rama del mismo nombre, en una pantalla angosta basta con decir `origin`.
    const repetido = repo.ramaEn(rama) === hash;
    poner(hash, etiqueta('remota', repetido ? [remoto, h('span.marca-rama', null, `/${rama}`)] : r, 'rama de GitHub'));
  }
  for (const e of repo.etiquetas()) poner(repo.refs.get(`refs/tags/${e}`), etiqueta('version', e, 'etiqueta'));
  return de;
}

/** La historia completa, de lo más nuevo a lo más viejo. */
export function dibujarHistoria(repo) {
  const puntas = [repo.actual, ...repo.ramas().map((r) => repo.ramaEn(r)), ...[...repo.remotas().map((r) => `refs/remotes/${r}`), ...repo.etiquetas().map((e) => `refs/tags/${e}`)].map((r) => repo.commit(repo.refs.get(r))?.hash)].filter(Boolean);
  if (!puntas.length) return h('p.historia-vacia', null, 'Todavía no hay ningún commit.');
  const orden = repo.historia([...new Set(puntas)], [], { ramificada: true });
  const principal = ['main', 'master'].map((r) => repo.ramaEn(r)).find(Boolean) ?? repo.refs.get('refs/remotes/origin/main') ?? null;
  const lugar = acomodar(repo, orden, principal);
  const mios = repo.ancestros([repo.actual].filter(Boolean));
  const nombres = nombresDe(repo);
  const ancho = BORDE * 2 + Math.max(...[...lugar.values()].map((l) => l.carril)) * CARRIL;
  const tramos = orden.flatMap((x) => repo.commit(x).padres.filter((p) => lugar.has(p)).map((p, n) => ({ mio: mios.has(x), d: trazo(lugar.get(x), lugar.get(p), n > 0) })));
  const plantilla = document.createElement('template');
  plantilla.innerHTML = `<svg class="historia-trazos" width="${ancho}" height="${orden.length * FILA}" aria-hidden="true">${
    tramos.sort((a, b) => a.mio - b.mio).map((t) => `<path class="${t.mio ? 'mio' : ''}" d="${t.d}"/>`).join('')}${
    orden.map((x) => { const l = lugar.get(x); return `<circle class="${x === repo.actual ? 'aqui' : mios.has(x) ? 'mio' : ''}" cx="${BORDE + l.carril * CARRIL}" cy="${l.fila * FILA + FILA / 2}" r="${x === repo.actual ? 6.5 : 4.5}"/>`; }).join('')}</svg>`;
  return h('div.historia', { estilo: { '--trazos': `${ancho}px`, '--fila': `${FILA}px` } },
    plantilla.content.firstChild,
    h('ol.historia-commits', { 'aria-label': `${plural(orden.length, 'commit', 'commits')}, del más nuevo al más viejo` }, orden.map((x) =>
      h('li', null, nombres.get(x), h('span.historia-titulo', { title: repo.tituloDe(x) }, repo.tituloDe(x)), h('code', null, x.slice(0, 7))))));
}

const SIGNOS = { nuevo: ['+', 'nuevo'], cambiado: ['~', 'cambiado'], borrado: ['−', 'borrado'], conflicto: ['!', 'en conflicto'] };

/** Los tres lugares por los que pasa un cambio: la carpeta, lo preparado y el último commit. */
export function dibujarZonas(repo) {
  const e = repo.estado();
  const lista = (cosas, nada) => (cosas.length
    ? h('ul', null, cosas.map(({ ruta, tipo }) => { const [signo, dicho] = SIGNOS[tipo] ?? SIGNOS.cambiado; return h('li', { clase: tipo }, h('span.signo', { 'aria-hidden': 'true' }, signo), ruta, h('span.oculto', null, ` (${dicho})`)); }))
    : h('p', null, nada));
  const enCarpeta = [...e.conflictos.map((ruta) => ({ ruta, tipo: 'conflicto' })), ...e.sinPreparar, ...e.nuevos.map((ruta) => ({ ruta, tipo: 'nuevo' }))];
  const flecha = () => { const i = icono('atras'); i.classList.add('zona-paso'); return i; };
  return h('div.zonas', { role: 'group', 'aria-label': 'Dónde está cada cambio' },
    h('div.zona', null, h('h4', null, 'Sin preparar'), lista(enCarpeta, 'Nada')),
    flecha(),
    h('div.zona', null, h('h4', null, 'Preparado'), lista(e.preparado, 'Nada')),
    flecha(),
    h('div.zona', null, h('h4', null, 'Último commit'), h('p', null, repo.actual ? repo.tituloDe(repo.actual) : 'Ninguno')));
}
