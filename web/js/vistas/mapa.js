// Inicio: la ruta con las lecciones del curso elegido.
import { h, icono, plural } from '../formato.js';
import * as estado from '../estado.js';
import { cursos, cursoActual, elegirCurso, leccionesDe, actual, estaAbierta } from '../datos.js';
import { escena, terreno, huellasDeRuta } from '../montana.js';

const ALTO = 270;

export function vistaMapa() {
  const caja = h('div.mapa');

  function pintar(foco) {
    const activo = cursoActual();
    caja.replaceChildren(
      h('nav.cursos', { 'aria-label': 'Cursos' }, cursos.map((c) =>
        h('button.curso-nombre', { type: 'button', 'aria-pressed': String(c === activo), onclick: () => { elegirCurso(c); pintar(true); } }, c.titulo))),
      portada(activo),
      ruta(activo));
    if (foco) caja.querySelector('.cursos [aria-pressed="true"]').focus({ preventScroll: true });
  }
  pintar();
  return { titulo: 'Ruta', contenido: caja };
}

// La parte que se eligió a mano. Se olvida al avanzar de lección, para mostrar otra vez la que toca.
let elegida = null;

/** Los capítulos de una parte, y arriba cómo pasar a otra. */
function ruta({ partes }) {
  const caja = h('div.curso');
  const sigue = actual();
  const visible = () => (elegida?.en === sigue && partes.includes(elegida.parte) ? elegida.parte : sigue?.capitulo.parte ?? partes.at(-1));

  const cambiar = (parte) => { elegida = { parte, en: sigue }; pintar(true); };

  function pintar(foco) {
    const activa = visible();
    const otra = partes[partes.indexOf(activa) + 1];
    caja.replaceChildren(...[
      partes.length > 1 && h('nav.partes', { 'aria-label': 'Partes del curso' }, partes.map((parte) => {
        const lecciones = parte.capitulos.flatMap((c) => c.lecciones);
        const hechas = lecciones.filter((l) => estado.estaHecha(l.id)).length;
        return h('button.parte', {
          type: 'button', 'aria-pressed': String(parte === activa),
          onclick: () => cambiar(parte),
        },
        h('span.parte-titulo', null, parte.titulo),
        h('span.parte-resumen', null, parte.resumen),
        h('span.parte-avance', null, `${hechas} de ${lecciones.length} lecciones`));
      })),
      ...activa.capitulos.map(capitulo),
      // Sin esto, al llegar al final parece que el curso se acaba ahí.
      otra && h('div.parte-sigue', null,
        h('p', null, `El curso sigue con ${plural(contar(otra), 'lección', 'lecciones')} más en esta parte:`),
        h('button.boton', { type: 'button', onclick: () => { cambiar(otra); caja.scrollIntoView({ block: 'start' }); } }, otra.titulo))].filter(Boolean));
    if (foco) caja.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  }
  pintar();
  return caja;
}

const contar = (parte) => parte.capitulos.reduce((suma, c) => suma + c.lecciones.length, 0);

function portada(curso) {
  const sigue = actual();
  const todas = leccionesDe(curso);
  const hechas = todas.filter((l) => estado.estaHecha(l.id)).length;
  const capitulos = curso.partes.reduce((suma, p) => suma + p.capitulos.length, 0);
  const empezado = todas.some((l) => estado.estaHecha(l.id) || estado.cuestionarioHecho(l.id));
  const [arriba, titulo, abajo, destino, boton] = !sigue
    ? ['Ruta completa', 'Llegaste a la cima', `Superaste todas las lecciones de ${curso.titulo}. Puedes repasar, ir por los retos extra que te falten o empezar otro curso.`, '#/repaso', 'Ir a Repaso']
    : empezado
      ? [`${sigue.capitulo.titulo}, lección ${sigue.numero} de ${sigue.capitulo.lecciones.length}`, sigue.titulo, `Llevas ${hechas} de las ${todas.length} lecciones de ${curso.titulo}.`, `#/leccion/${sigue.id}`, 'Continuar']
      : [`${todas.length} lecciones en ${capitulos} capítulos`, `Aprende ${curso.titulo} escribiendo código`, 'Lee una idea corta, compruébala y resuelve un reto. Cada lección te sube unos metros.', `#/leccion/${sigue.id}`, 'Empezar'];

  return h('section.portada', null,
    h('div', null,
      arriba && h('p.portada-lugar', null, arriba),
      h('h1', null, titulo),
      abajo && h('p.portada-texto', null, abajo),
      h('a.boton.principal.grande', { href: destino }, boton)),
    ascenso(),
    hoy());
}

function ascenso() {
  const { nombre, siguiente } = estado.piso();
  return h('div.ascenso', null,
    escena(estado.ascenso()),
    h('p', null, siguiente ? `${nombre}. Faltan ${siguiente.desde - estado.metros()} m para ${siguiente.nombre}.` : `${nombre}, el piso más alto.`));
}

function hoy() {
  return h('div.hoy', null,
    h('h2', null, 'Misiones de hoy'),
    h('ul.misiones', null, estado.misiones().map((m) => {
      const lista = m.lleva === m.meta;
      return h('li', { clase: lista ? 'cumplida' : '' },
        h('span', null, m.texto),
        h('span.cuenta', null, lista ? [icono('listo'), h('span.oculto', null, 'Cumplida')] : `${m.lleva} de ${m.meta}`));
    })));
}

function capitulo(cap, indice) {
  const { lecciones } = cap;
  const hechas = lecciones.filter((l) => estado.estaHecha(l.id)).length;
  const completo = hechas === lecciones.length;
  // Las huellas llegan hasta la primera lección pendiente.
  const pendiente = lecciones.findIndex((l) => !estado.estaHecha(l.id));
  const seguidas = pendiente < 0 ? lecciones.length : pendiente;
  const nodos = perfil(lecciones.length, indice);
  const ruta = curva(nodos);

  return h('section.capitulo', { 'aria-labelledby': `cap-${cap.id}` },
    h('header.capitulo-titulo', null,
      h('h2', { id: `cap-${cap.id}` }, cap.titulo),
      h('p', null, cap.resumen),
      h('p.capitulo-avance', null, `${hechas} de ${lecciones.length}`, h('span.oculto', null, ' lecciones'))),
    h('div.trazado', { estilo: { '--columnas': nodos.length, '--alto': `${ALTO}px` } },
      terreno(ruta, nodos, ALTO, indice),
      seguidas > 0 && huellasDeRuta(pasosEntre(nodos, seguidas)),
      h('ol.puntos', null,
        lecciones.map((l, i) => punto(l, nodos[i])),
        h('li.punto.cumbre', { clase: completo ? 'hecha' : '', estilo: { '--y': `${nodos.at(-1).y}px` } },
          h('span.punto-enlace', null, h('span.nodo', null, icono('cumbre')), h('span.punto-texto', null, completo ? 'Cumbre alcanzada' : 'Cumbre'))))));
}

function punto(leccion, { y }) {
  const hecha = estado.estaHecha(leccion.id);
  const abierta = estaAbierta(leccion);
  const esActual = leccion === actual();
  const extraHecho = estado.verReto(leccion.id, 'extra').hecho;
  const contenido = [
    h('span.nodo'),
    h('span.punto-texto', null, leccion.titulo,
      h('span.oculto', null, hecha ? ' (superada)' : esActual ? ' (sigue esta)' : abierta ? '' : ' (cerrada)')),
  ];

  return h('li.punto', { clase: hecha ? 'hecha' : esActual ? 'actual' : abierta ? 'abierta' : 'cerrada', estilo: { '--y': `${y}px` } },
    abierta
      ? h('a.punto-enlace', { href: `#/leccion/${leccion.id}` }, contenido)
      : h('span.punto-enlace', { title: 'Se abre al superar la anterior' }, contenido),
    leccion.extra && (hecha || estado.ajuste('libre')) && h('a.extra', {
      href: `#/leccion/${leccion.id}/extra`, 'aria-label': `Reto extra: ${leccion.extra.titulo}${extraHecho ? ' (superado)' : ''}`,
    }, 'Reto extra', extraHecho && icono('listo')));
}

// ------------------------------------------------------------ perfil de altura

/** Un punto por lección y uno para la cumbre, siempre subiendo. */
function perfil(cantidad, semilla) {
  const abajo = 158;
  const arriba = 26;
  return Array.from({ length: cantidad + 1 }, (_, i) => {
    const extremo = i === 0 || i === cantidad;
    const desvio = extremo ? 0 : Math.sin((i + 1) * 12.9 + semilla * 5.3) * 9;
    return { x: i * 100 + 50, y: Math.round(abajo - ((abajo - arriba) * i) / cantidad + desvio) };
  });
}

/** Curva suave entre el punto i y el siguiente: inicio, dos controles y final. */
function tramo(nodos, i) {
  const n = (k) => nodos[Math.max(0, Math.min(nodos.length - 1, k))];
  const [antes, a, b, luego] = [n(i - 1), n(i), n(i + 1), n(i + 2)];
  return [a,
    { x: a.x + (b.x - antes.x) / 6, y: a.y + (b.y - antes.y) / 6 },
    { x: b.x - (luego.x - a.x) / 6, y: b.y - (luego.y - a.y) / 6 },
    b];
}

/** Trazo de toda la ruta, en formato de SVG. */
function curva(nodos) {
  const xy = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  return nodos.slice(1).reduce((d, _, i) => `${d}C${tramo(nodos, i).slice(1).map(xy).join(' ')}`, `M${xy(nodos[0])}`);
}

/** Dónde cae cada huella entre lecciones superadas. */
function pasosEntre(nodos, hasta) {
  const enCurva = (p, t) => {
    const u = 1 - t;
    const pesos = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
    const suma = (eje) => p.reduce((total, q, k) => total + q[eje] * pesos[k], 0);
    return { x: suma('x'), y: suma('y') };
  };
  const pasos = [];
  for (let i = 0; i < hasta; i++) {
    const p = tramo(nodos, i);
    // En el último tramo sobra un paso: ahí está el icono de la cumbre.
    for (const t of i === nodos.length - 2 ? [0.2, 0.4, 0.6] : [0.2, 0.4, 0.6, 0.8]) {
      const aqui = enCurva(p, t);
      const luego = enCurva(p, t + 0.05);
      // Cada columna mide unos 180 px y aquí vale 100: se compensa para que el giro sea el real.
      pasos.push({ x: aqui.x / nodos.length, y: aqui.y, angulo: Math.atan2(luego.y - aqui.y, (luego.x - aqui.x) * 1.8) });
    }
  }
  return pasos;
}
