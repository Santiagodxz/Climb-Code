// Repaso: vuelve a preguntar lo visto, cada vez con más días de espera.
import { h, mezclar, plural } from '../formato.js';
import { sesion } from '../preguntas.js';
import * as estado from '../estado.js';
import { preguntasPorClave } from '../datos.js';

const POR_SESION = 6;

export function vistaRepaso() {
  const caja = h('div.repaso');
  pintar();
  return { titulo: 'Repaso', ancho: 'angosta', contenido: caja };

  function pintar() {
    const pendientes = preguntasPorClave(estado.pendientesDeRepaso());
    const vistas = preguntasPorClave(estado.preguntasVistas());
    caja.replaceChildren(
      h('h1', { tabindex: '-1' }, 'Repaso'),
      h('p', null, 'Aquí vuelven las preguntas que ya respondiste. Las que fallas regresan el mismo día; las que aciertas, cada vez más tarde.'),
      pendientes.length
        ? invitacion(`Tienes ${plural(pendientes.length, 'pregunta', 'preguntas')} por repasar`, `Cada acierto te sube ${estado.VALOR.repaso} m.`, 'Repasar', pendientes, true)
        : vistas.length
          ? invitacion('No tienes nada pendiente hoy', 'Puedes practicar con preguntas al azar. No suman metros, pero sí cuentan para las misiones.', 'Practicar igual', vistas, false)
          : h('section.vacio', null,
            h('h2', null, 'Todavía no hay preguntas'),
            h('p', null, 'Aparecerán cuando respondas el cuestionario de tu primera lección.'),
            h('div.acciones', null, h('a.boton.principal', { href: '#/' }, 'Ir a la ruta'))));
  }

  function invitacion(titulo, detalle, boton, preguntas, enRepaso) {
    return h('section.vacio', null,
      h('h2', null, titulo),
      h('p', null, detalle),
      h('div.acciones', null, h('button.boton.principal', { type: 'button', onclick: () => empezar(preguntas, enRepaso) }, boton)));
  }

  function empezar(preguntas, enRepaso) {
    const elegidas = mezclar(preguntas).slice(0, POR_SESION);
    caja.replaceChildren(h('h1', null, 'Repaso'), sesion(elegidas, {
      alResponder: (clave, acierto) => estado.anotarRespuesta(clave, acierto, { enRepaso }),
      alTerminar: ({ total, falladas }) => h('section.fin', null,
        h('h2', { tabindex: '-1' }, `Acertaste ${total - falladas} de ${total} a la primera`),
        h('div.acciones', null,
          h('button.boton.principal', { type: 'button', onclick: () => { pintar(); caja.querySelector('h1').focus(); } }, 'Seguir repasando'),
          h('a.boton', { href: '#/' }, 'Volver a la ruta'))),
    }));
  }
}
