// Arranque, navegación y cabecera.
import { h, icono, plural } from './formato.js';
import * as estado from './estado.js';
import { cargarCursos } from './datos.js';
import { horizonte } from './montana.js';
import { vistaMapa } from './vistas/mapa.js';
import { vistaLeccion } from './vistas/leccion.js';
import { vistaRepaso } from './vistas/repaso.js';
import { vistaProgreso } from './vistas/progreso.js';

const principal = document.getElementById('principal');
const cabecera = document.getElementById('cabecera');
const avisos = document.getElementById('avisos');
principal.after(horizonte());

function rutaActual() {
  const [seccion = '', ...resto] = location.hash.replace(/^#\/?/, '').split('/');
  return { seccion, resto };
}

function mostrar({ mantenerFoco = false } = {}) {
  const { seccion, resto } = rutaActual();
  const vistas = { '': vistaMapa, leccion: () => vistaLeccion(...resto), repaso: vistaRepaso, progreso: vistaProgreso };
  const vista = vistas[seccion]?.() ?? {
    titulo: 'No encontrada',
    ancho: 'angosta',
    contenido: h('section.vacio', null, h('h1', null, 'Esta página no existe'), h('p', null, 'Puede que la lección haya cambiado de nombre.'),
      h('div.acciones', null, h('a.boton.principal', { href: '#/' }, 'Volver a la ruta'))),
  };
  document.title = `${vista.titulo} · ClimbCode`;
  document.body.dataset.ancho = vista.ancho ?? 'completa';
  principal.replaceChildren(...[vista.contenido].flat());
  pintarCabecera();
  if (mantenerFoco) return;
  scrollTo(0, 0);
  principal.focus({ preventScroll: true });
}

/*
 * Una pestaña puede quedar abierta mucho tiempo mientras las lecciones cambian.
 * Se vuelve a cargar sola, pero no dentro de una lección: ahí se perdería lo que se está haciendo.
 */
let version;
const pedirVersion = () => fetch('version.txt', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : undefined), () => undefined);

async function ponerseAlDia() {
  if (document.hidden || !['', 'progreso'].includes(rutaActual().seccion)) return;
  const ahora = await pedirVersion();
  if (version && ahora && ahora !== version) location.reload();
}

function pintarCabecera() {
  const { seccion } = rutaActual();
  const pendientes = estado.pendientesDeRepaso().length;
  const enlace = (destino, texto, trazo, extra) => h('a', {
    href: `#/${destino}`, 'aria-current': seccion === destino || (destino === '' && seccion === 'leccion') ? 'page' : null,
  }, icono(trazo), h('span', null, texto), extra);
  const oscuro = esOscuro();
  const teniaFoco = document.activeElement?.id === 'tema';

  cabecera.replaceChildren(
    h('a.marca', { href: '#/', 'aria-label': 'ClimbCode, inicio' }, icono('cumbre'), 'ClimbCode'),
    h('nav.secciones', { 'aria-label': 'Secciones' },
      enlace('', 'Ruta', 'ruta'),
      enlace('repaso', 'Repaso', 'repaso', pendientes > 0 && h('span.globo', null, String(pendientes), h('span.oculto', null, ' pendientes'))),
      enlace('progreso', 'Progreso', 'altura')),
    h('div.estado', null,
      dato('Racha', plural(estado.racha(), 'día', 'días')),
      dato('Altura', `${estado.metros()} m`),
      h('button.boton-icono', { type: 'button', id: 'tema', 'aria-label': oscuro ? 'Usar tema claro' : 'Usar tema oscuro', onclick: cambiarTema }, icono(oscuro ? 'sol' : 'luna'))));
  if (teniaFoco) document.getElementById('tema').focus();
}

const dato = (nombre, valor) => h('span', null, h('span.dato-nombre', null, nombre), valor);

const sistemaOscuro = matchMedia('(prefers-color-scheme: dark)');
const esOscuro = () => (estado.ajuste('tema') ? estado.ajuste('tema') === 'oscuro' : sistemaOscuro.matches);

function cambiarTema() {
  const tema = esOscuro() ? 'claro' : 'oscuro';
  document.documentElement.dataset.tema = tema;
  estado.cambiarAjuste('tema', tema);
}

document.addEventListener('aviso', ({ detail }) => {
  const aviso = h('p', null, detail);
  avisos.append(aviso);
  setTimeout(() => aviso.remove(), 6000);
});
document.addEventListener('progreso', pintarCabecera);
sistemaOscuro.addEventListener('change', pintarCabecera);
addEventListener('hashchange', () => { mostrar(); ponerseAlDia(); });
addEventListener('focus', ponerseAlDia);
document.addEventListener('visibilitychange', ponerseAlDia);
document.getElementById('saltar').addEventListener('click', () => principal.focus());

try {
  version = await pedirVersion();
  await cargarCursos();
  mostrar({ mantenerFoco: true });
} catch (error) {
  principal.replaceChildren(h('section.vacio', null,
    h('h1', null, 'No pude cargar las lecciones'),
    h('p', null, 'Abre la plataforma con iniciar.bat. Si acabas de editar una lección, revisa este mensaje:'),
    h('pre.mensaje-error', null, error.message)));
}
