// Una lección: leer, comprobar y practicar.
import { h, icono, formato, codigoPintado, salida } from '../formato.js';
import { crearEditor } from '../editor.js';
import { ejecutar, explicarFalla, preparar } from '../ejecutor.js';
import { sesion } from '../preguntas.js';
import { vistaReto, tarjetaError } from '../reto.js';
import * as estado from '../estado.js';
import { buscar, despuesDe, estaAbierta, preguntasDe } from '../datos.js';

const PASOS = { lee: 'Lee', comprueba: 'Comprueba', practica: 'Practica', extra: 'Extra' };

export function vistaLeccion(id, paso = 'lee') {
  const leccion = buscar(id);
  if (!leccion || !(paso in PASOS) || (paso === 'extra' && !leccion.extra)) return null;
  if (!estaAbierta(leccion)) return cerrada(leccion);
  preparar().catch(() => {}); // Python se va cargando mientras la persona lee.

  return {
    titulo: leccion.titulo,
    ancho: paso === 'practica' || paso === 'extra' ? 'completa' : 'angosta',
    contenido: [encabezado(leccion, paso), VISTAS[paso](leccion)],
  };
}

const ruta = (leccion, paso) => `#/leccion/${leccion.id}${paso === 'lee' ? '' : `/${paso}`}`;

function cerrada(leccion) {
  return {
    titulo: leccion.titulo,
    ancho: 'angosta',
    contenido: h('section.vacio', null,
      h('h1', null, 'Esta lección todavía está cerrada'),
      h('p', null, 'Se abre al superar el reto de la anterior. Si ya sabes el tema, puedes abrir todas las lecciones desde Progreso.'),
      h('div.acciones', null, h('a.boton.principal', { href: '#/' }, 'Volver a la ruta'), h('a.boton', { href: '#/progreso' }, 'Ir a Progreso'))),
  };
}

function encabezado(leccion, activo) {
  const { capitulo } = leccion;
  return h('header.leccion-titulo', null,
    h('a.volver', { href: '#/' }, icono('atras'), `${capitulo.titulo}, lección ${leccion.numero} de ${capitulo.lecciones.length}`),
    h('h1', null, leccion.titulo),
    pasos(leccion, activo));
}

function pasos(leccion, activo) {
  const listo = {
    comprueba: estado.cuestionarioHecho(leccion.id),
    practica: estado.estaHecha(leccion.id),
    extra: estado.verReto(leccion.id, 'extra').hecho,
  };
  return h('nav.pasos', { 'aria-label': 'Partes de la lección' },
    Object.entries(PASOS).filter(([p]) => p !== 'extra' || leccion.extra).map(([p, nombre]) =>
      h('a', { href: ruta(leccion, p), 'aria-current': p === activo ? 'step' : null },
        nombre, listo[p] && [icono('listo'), h('span.oculto', null, ' (hecho)')])));
}

/** Marca como hecha la parte que se acaba de terminar. */
const actualizarPasos = (leccion, activo) => document.querySelector('.pasos')?.replaceWith(pasos(leccion, activo));

const VISTAS = {
  lee: (leccion) => h('article.lectura', null,
    formato(leccion.teoria, ejemplo),
    h('div.acciones', null, h('a.boton.principal', { href: ruta(leccion, 'comprueba') }, 'Comprobar lo que leí'), h('a.boton', { href: ruta(leccion, 'practica') }, 'Ir directo al reto'))),

  comprueba: (leccion) => sesion(preguntasDe(leccion), {
    alResponder: (clave, acierto) => estado.anotarRespuesta(clave, acierto),
    alTerminar: ({ total, falladas }) => {
      const ganados = estado.terminarCuestionario(leccion.id, falladas === 0);
      actualizarPasos(leccion, 'comprueba');
      return h('section.fin', null,
        h('h2', { tabindex: '-1' }, falladas ? `Acertaste ${total - falladas} de ${total} a la primera` : 'Todo correcto a la primera'),
        h('p', null, ganados ? `Subiste ${ganados} m. ` : '', falladas ? 'Las que fallaste te esperan en Repaso.' : 'Ahora toca escribir código.'),
        h('div.acciones', null, h('a.boton.principal', { href: ruta(leccion, 'practica') }, 'Ir al reto')));
    },
  }),

  practica: (leccion) => vistaReto(leccion, 'reto', {
    alSuperar: () => actualizarPasos(leccion, 'practica'),
    siguientes: () => {
      const sigue = despuesDe(leccion);
      const cierra = sigue?.capitulo !== leccion.capitulo;
      return [
        sigue
          ? h('a.boton.principal', { href: ruta(sigue, 'lee') }, cierra ? `Empezar ${sigue.capitulo.titulo}` : 'Siguiente lección')
          : h('a.boton.principal', { href: '#/' }, 'Ver la ruta'),
        leccion.extra && !estado.verReto(leccion.id, 'extra').hecho && h('a.boton', { href: ruta(leccion, 'extra') }, 'Hacer el reto extra'),
      ];
    },
  }),

  extra: (leccion) => vistaReto(leccion, 'extra', {
    alSuperar: () => actualizarPasos(leccion, 'extra'),
    siguientes: () => {
      const sigue = despuesDe(leccion);
      return sigue && estaAbierta(sigue)
        ? h('a.boton.principal', { href: ruta(sigue, 'lee') }, 'Siguiente lección')
        : h('a.boton.principal', { href: '#/' }, 'Ver la ruta');
    },
  }),
};

/** Un ejemplo de la teoría que se puede modificar y ejecutar ahí mismo. */
function ejemplo(codigo, muestra, entrada) {
  const caja = h('div.ejemplo', null,
    codigoPintado(codigo),
    h('button.probar', { type: 'button', 'aria-label': 'Probar este ejemplo', onclick: editar }, 'Probar'),
    entrada !== null && salida(entrada, 'Recibe'),
    muestra !== null && salida(muestra));

  function editar() {
    const resultado = h('div', { 'aria-live': 'polite' });
    const boton = h('button.boton', { type: 'button', onclick: correr }, 'Ejecutar');
    const datos = entrada !== null && h('textarea.campo', { rows: String(entrada.split('\n').length), spellcheck: 'false' });
    if (datos) datos.value = entrada;
    const editor = crearEditor({ valor: codigo, etiqueta: 'Ejemplo editable. Pulsa Escape para salir del editor.', alEnviar: correr, alSalir: () => boton.focus() });
    async function correr() {
      if (boton.getAttribute('aria-busy')) return;
      boton.setAttribute('aria-busy', 'true');
      const aviso = setTimeout(() => { boton.textContent = 'Preparando Python…'; }, 900);
      try {
        const r = await ejecutar(editor.leer(), datos ? datos.value : '');
        editor.marcarLinea(r.error?.linea);
        resultado.replaceChildren(salida(r.salida || '(nada)', 'Ahora muestra'), ...(r.error ? [tarjetaError(r.error)] : []));
      } catch (error) {
        resultado.replaceChildren(h('p.nota', null, explicarFalla(error)));
      } finally {
        clearTimeout(aviso);
        boton.textContent = 'Ejecutar';
        boton.removeAttribute('aria-busy');
      }
    }
    caja.replaceChildren(...[
      editor.caja,
      datos && h('label.ejemplo-datos', null, 'Datos que recibe, uno por línea', datos),
      h('div.acciones', null, boton),
      resultado,
    ].filter(Boolean));
    editor.enfocar();
    correr();
  }
  return caja;
}
