// Preguntas de los cuestionarios y del repaso.
import { h, icono, enLinea, codigoPintado, archivo, mezclar } from './formato.js';
import { partesPintadas } from './pagina.js';

/**
 * Hace las preguntas una por una. Las que se fallan vuelven al final hasta
 * acertarlas. `items`: [{ clave, pregunta }].
 */
export function sesion(items, { alResponder, alTerminar }) {
  const caja = h('div.sesion');
  // En el repaso pueden salir preguntas de varios cursos: ahí conviene decir de cuál es cada una.
  const mezclados = new Set(items.map((i) => i.pregunta.curso)).size > 1;
  const cola = [...items];
  const falladas = new Set();
  let resueltas = 0;

  function siguiente() {
    if (!cola.length) {
      caja.replaceChildren(alTerminar({ total: items.length, falladas: falladas.size }));
      caja.querySelector('h2, h3')?.focus();
      return;
    }
    const item = cola.shift();
    const deNuevo = falladas.has(item.clave);
    const barra = h('div.barra', { 'aria-hidden': 'true' }, h('span', { estilo: { '--avance': resueltas / items.length } }));
    caja.replaceChildren(
      h('div.sesion-avance', null,
        h('p', null, deNuevo ? 'Una que fallaste antes' : `Pregunta ${items.indexOf(item) + 1} de ${items.length}`, mezclados && `, de ${item.pregunta.curso.titulo}`), barra),
      tarjeta(item.pregunta, {
        alResponder(acierto) {
          // Solo cuenta la primera respuesta; las repeticiones son para practicar.
          if (!deNuevo) alResponder?.(item.clave, acierto);
          if (acierto) resueltas++;
          else { falladas.add(item.clave); cola.push(item); }
        },
        alSeguir: siguiente,
        ultima: () => cola.length === 0,
      }),
    );
    caja.querySelector('.pregunta-enunciado').focus({ preventScroll: true });
  }

  siguiente();
  return caja;
}

function tarjeta(pregunta, { alResponder, alSeguir, ultima }) {
  const pie = h('div.pregunta-pie', { 'aria-live': 'polite' });
  const cuerpo = CUERPOS[pregunta.tipo](pregunta, (acierto, correccion) => {
    alResponder(acierto);
    const seguir = h('button.boton.principal', { type: 'button', onclick: alSeguir }, ultima() ? 'Terminar' : 'Siguiente');
    pie.replaceChildren(
      h('div.veredicto', { clase: acierto ? 'bien' : 'mal' },
        icono(acierto ? 'listo' : 'no'),
        h('div', null,
          h('p.veredicto-titulo', null, acierto ? 'Correcto' : 'No es esa'),
          !acierto && correccion,
          h('p', null, enLinea(pregunta.explica)))),
      seguir,
    );
    seguir.focus({ preventScroll: true });
    pie.scrollIntoView({ block: 'nearest' });
  });
  return h('section.pregunta', null,
    h('p.pregunta-enunciado', { tabindex: '-1' }, enLinea(pregunta.enunciado)),
    Object.entries(pregunta.archivos ?? {}).map(([nombre, texto]) => archivo(nombre, texto)),
    pregunta.html || pregunta.css
      ? h('div.partes-pagina', null, partesPintadas({ html: pregunta.html, css: pregunta.css, js: pregunta.codigo }))
      : pregunta.codigo && codigoPintado(pregunta.codigo.trimEnd(), lenguajeDe(pregunta)),
    cuerpo,
    pie);
}

/** Las preguntas sobre páginas también pueden mostrar HTML o CSS. */
const lenguajeDe = (pregunta) => pregunta.lenguaje ?? pregunta.curso.id;

const textoOpcion = (texto, literal) => (literal ? h('span.opcion-literal', null, texto) : h('span', null, enLinea(texto)));

const CUERPOS = {
  opcion(pregunta, responder) {
    const literal = Boolean(pregunta.comprobar);
    const botones = mezclar(pregunta.opciones.map((texto, i) => {
      const boton = h('button.opcion', { type: 'button', onclick: () => elegir(boton, i) }, textoOpcion(texto, literal));
      boton.esCorrecta = i === pregunta.correcta;
      return boton;
    }));
    function elegir(elegido, i) {
      const acierto = i === pregunta.correcta;
      for (const b of botones) {
        b.disabled = true;
        if (b.esCorrecta) { b.classList.add('correcta'); b.append(icono('listo'), h('span.oculto', null, '(correcta)')); }
      }
      if (!acierto) { elegido.classList.add('incorrecta'); elegido.append(icono('no'), h('span.oculto', null, '(tu respuesta)')); }
      responder(acierto);
    }
    return h('div.opciones', null, botones);
  },

  escribe(pregunta, responder) {
    const campo = h('input.campo', {
      type: 'text', id: 'respuesta', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    });
    const boton = h('button.boton.principal', { type: 'submit' }, 'Responder');
    return h('form.escribe', {
      onsubmit(e) {
        e.preventDefault();
        if (campo.readOnly) return;
        if (!campo.value.trim()) { campo.focus(); return; }
        const dada = campo.value.trim();
        const acierto = dada === pregunta.respuesta;
        campo.readOnly = true;
        campo.classList.add(acierto ? 'correcta' : 'incorrecta');
        boton.remove();
        responder(acierto, h('p', null, 'Muestra ', h('code', null, pregunta.respuesta), '. ', pista(dada, pregunta.respuesta)));
      },
    }, h('label', { for: 'respuesta' }, 'Tu respuesta'), h('div.escribe-fila', null, campo, boton));
  },

  ordena(pregunta, responder) {
    let orden;
    do orden = mezclar(pregunta.lineas); while (orden.every((l, i) => l === pregunta.lineas[i]));
    const lista = h('ol.ordena');
    const boton = h('button.boton.principal', { type: 'button', onclick: comprobar }, 'Comprobar orden');

    function pintar(foco) {
      lista.replaceChildren(...orden.map((linea, i) => {
        const mover = (paso, nombre, trazo) => h('button.mover', {
          type: 'button', disabled: i + paso < 0 || i + paso >= orden.length,
          'aria-label': `${nombre} la línea ${i + 1}: ${linea}`,
          onclick: () => {
            [orden[i], orden[i + paso]] = [orden[i + paso], orden[i]];
            pintar({ i: i + paso, nombre });
          },
        }, icono(trazo));
        return h('li', null, codigoPintado(linea, lenguajeDe(pregunta)), h('div.mover-botones', null, mover(-1, 'Subir', 'subir'), mover(1, 'Bajar', 'bajar')));
      }));
      if (foco) {
        // El foco sigue a la línea movida; en los extremos pasa al otro botón.
        const botones = [...lista.children[foco.i].querySelectorAll('.mover')];
        const mismo = botones[foco.nombre === 'Subir' ? 0 : 1];
        (mismo.disabled ? botones.find((b) => !b.disabled) : mismo)?.focus();
      }
    }

    function comprobar() {
      const acierto = orden.every((l, i) => l === pregunta.lineas[i]);
      boton.remove();
      lista.classList.add(acierto ? 'correcta' : 'incorrecta');
      lista.querySelectorAll('.mover-botones').forEach((b) => b.remove());
      responder(acierto, h('div', null, h('p', null, 'El orden correcto es:'), codigoPintado(pregunta.lineas.join('\n'), lenguajeDe(pregunta))));
    }

    pintar();
    return h('div', null, lista, boton);
  },
};

function pista(dada, correcta) {
  const sinEspacios = (t) => t.replace(/\s+/g, '');
  if (dada.toLowerCase() === correcta.toLowerCase()) return 'Solo cambian las mayúsculas.';
  if (sinEspacios(dada) === sinEspacios(correcta)) return 'Solo cambian los espacios.';
  if (dada.replace(/^(["'])(.*)\1$/, '$2') === correcta) return 'Las comillas no aparecen en la pantalla.';
  return '';
}
