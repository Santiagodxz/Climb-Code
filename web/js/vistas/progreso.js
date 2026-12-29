// Progreso: altura, resumen, ajustes y copia de seguridad.
import { h, icono, plural } from '../formato.js';
import * as estado from '../estado.js';
import { cursos, leccionesDe } from '../datos.js';
import { escena } from '../montana.js';

export function vistaProgreso() {
  const caja = h('div.progreso');
  pintar();
  return { titulo: 'Progreso', contenido: caja };

  function pintar() {
    const extras = cursos.flatMap(leccionesDe).filter((l) => l.extra);
    const extrasHechos = extras.filter((l) => estado.verReto(l.id, 'extra').hecho).length;
    const aqui = estado.piso().numero;

    caja.replaceChildren(
      h('h1', { tabindex: '-1' }, `Vas a ${estado.metros()} m`),
      h('p', null, 'Subes al superar retos, responder cuestionarios, repasar y cumplir misiones.'),
      h('div.progreso-altura', null,
        h('ol.pisos', { reversed: true }, estado.PISOS.map((p, i) =>
          h('li', { clase: i === aqui ? 'aqui' : i < aqui ? 'pasado' : '', 'aria-current': i === aqui ? 'true' : null },
            h('span.piso-nombre', null, p.nombre), h('span.piso-altura', null, i === aqui ? 'Estás aquí' : `${p.desde} m`))).reverse()),
        escena(estado.ascenso())),
      h('dl.cifras', null,
        cursos.map((curso) => {
          const lecciones = leccionesDe(curso);
          return cifra(`Lecciones de ${curso.titulo}`, `${lecciones.filter((l) => estado.estaHecha(l.id)).length} de ${lecciones.length}`);
        }),
        cifra('Retos extra', `${extrasHechos} de ${extras.length}`),
        cifra('Racha', plural(estado.racha(), 'día', 'días'))),
      ajustes());
  }

  function ajustes() {
    const libre = h('input', { type: 'checkbox', id: 'libre', role: 'switch', onchange: () => estado.cambiarAjuste('libre', libre.checked) });
    libre.checked = estado.ajuste('libre');
    const mensaje = h('p.nota', { role: 'status' });
    const archivo = h('input.oculto', { type: 'file', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true', onchange: recuperar });

    async function recuperar() {
      const [elegido] = archivo.files;
      if (!elegido) return;
      try {
        estado.importar(await elegido.text());
        pintar();
        caja.querySelector('.ajustes .nota').textContent = 'Progreso recuperado.';
      } catch {
        mensaje.textContent = 'Ese archivo no es una copia de ClimbCode. Tu progreso sigue igual.';
        archivo.value = '';
      }
    }

    const borrar = h('div.fila-ajuste');
    const pedirBorrado = () => borrar.replaceChildren(
      h('p', null, 'Se borrarán tus metros, tu racha y el código que escribiste. No se puede deshacer.'),
      h('div.acciones', null,
        h('button.boton', { type: 'button', onclick: mostrarBorrar }, 'Conservar mi progreso'),
        h('button.boton.peligro', { type: 'button', onclick: () => { estado.borrarTodo(); pintar(); caja.querySelector('h1').focus(); } }, 'Borrar todo')));
    function mostrarBorrar() {
      borrar.replaceChildren(
        h('p', null, h('strong', null, 'Empezar de cero'), 'Borra todo el progreso de este navegador.'),
        h('button.boton.discreto', { type: 'button', onclick: () => { pedirBorrado(); borrar.querySelector('button').focus(); } }, 'Borrar mi progreso'));
    }
    mostrarBorrar();

    return h('section.ajustes', { 'aria-labelledby': 'ajustes' },
      h('h2', { id: 'ajustes' }, 'Ajustes'),
      h('div.fila-ajuste', null,
        h('label', { for: 'libre' }, h('strong', null, 'Abrir todas las lecciones'), 'Para entrar a cualquiera sin superar antes la anterior.'), libre),
      h('div.fila-ajuste', null,
        h('p', null, h('strong', null, 'Copia de seguridad'), 'Tu progreso solo existe en este navegador. Guarda una copia para no perderlo o para llevarlo a otro equipo.'),
        h('div.acciones', null,
          h('button.boton', { type: 'button', onclick: descargar }, 'Guardar copia'),
          h('button.boton.discreto', { type: 'button', onclick: () => archivo.click() }, 'Recuperar copia'), archivo)),
      mensaje,
      borrar);
  }
}

const cifra = (nombre, valor) => h('div', null, h('dt', null, nombre), h('dd', null, valor));

function descargar() {
  const url = URL.createObjectURL(new Blob([estado.exportar()], { type: 'application/json' }));
  h('a', { href: url, download: 'climbcode-progreso.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
