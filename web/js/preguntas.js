// Preguntas de los cuestionarios y del repaso.
import { h, icono, enLinea, codigoPintado, archivo, formato, mezclar, pintar, salida } from './formato.js';
import { leerTerminal } from './bloques.js';
import { motorDe, motorDePaginas } from './ejecutor.js';
import { historiaDespues, ordenPintada, terminalFija } from './git.js';
import { leerRastro, tablaRastro } from './dibujos.js';
import { crearDibujo, paginaCompleta, partesPintadas } from './pagina.js';
import { dibujarTablas, leerTabla, miniatura, tablasNombradas } from './tablas.js';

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
          h('p.veredicto-titulo', null, acierto ? 'Correcto' : pregunta.tipo === 'rastro' ? 'Algo no coincide' : 'No es esa'),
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
    pregunta.base && dibujarTablas(pregunta.base, pregunta.tablas ?? tablasNombradas(pregunta.base, pregunta.codigo ?? pregunta.lineas?.join('\n') ?? '')),
    pregunta.html || pregunta.css || pregunta.modulos
      ? h('div.partes-pagina', null, partesPintadas(pregunta.vista === 'opciones' ? paginaDeOpcion(pregunta, pregunta.correcta) : paginaDe(pregunta)))
      : pregunta.codigo && !pregunta.oculto && pintado(pregunta.codigo.trimEnd(), pregunta, { numerado: pregunta.mide === 'linea' || pregunta.tipo === 'rastro' }),
    pregunta.llama && codigoPintado(pregunta.llama.trim(), 'python'),
    pregunta.curso.id === 'algoritmia' && pregunta.entrada && salida(pregunta.entrada.trimEnd(), 'Recibe'),
    pregunta.dibujo && formato(pregunta.dibujo),
    pregunta.mapa && historiaDespues(pregunta.antes, pregunta.codigo),
    pregunta.vista === 'pregunta' && h('div.pregunta-dibujo', null, crearDibujo(paginaDeOpcion(pregunta, pregunta.correcta), 'Así se ve')),
    cuerpo,
    pie);
}

/**
 * En las preguntas con `vista`, cada opción es un trozo de CSS que completa la
 * página o, con `lenguaje = "html"`, su HTML. Se ve el dibujo y se elige el
 * código (`vista = "pregunta"`), o al revés (`vista = "opciones"`).
 */
export function paginaDeOpcion(pregunta, i) {
  const { html, css = '', lenguaje, opciones } = pregunta;
  if (esDeReact(pregunta)) return paginaDeReact(pregunta, opciones[i]);
  return paginaCompleta(lenguaje === 'html' ? { html: opciones[i], css } : { html, css: `${css}${css && '\n'}${opciones[i]}` });
}

/** En las preguntas de React, `codigo` es App.jsx entero. Los demás archivos van en `modulos`, y los estilos en `css`. */
const esDeReact = ({ codigo = '' }) => codigo.includes('export default');

/** La página de una pregunta de React. Donde dice `___` va lo que falta: una opción, la respuesta o las líneas en orden. */
export function paginaDeReact({ codigo, css, modulos = {} }, falta = '___') {
  const poner = (texto) => texto.replace(/^([ \t]*)___$/m, (_, margen) => falta.replace(/^(?=.)/gm, margen)).replace('___', () => falta);
  return Object.fromEntries(Object.entries({ 'App.jsx': codigo, ...modulos, ...(css && { 'estilos.css': css }) }).map(([nombre, texto]) => [nombre, poner(texto)]));
}

/** Si a la página de una pregunta de React le falta algo, en cualquiera de sus archivos. */
export const leFaltaAlgo = (pregunta) => esDeReact(pregunta) && Object.values(paginaDeReact(pregunta)).some((texto) => texto.includes('___'));

const paginaDe = (pregunta) => (esDeReact(pregunta) ? paginaDeReact(pregunta) : { html: pregunta.html, css: pregunta.css, js: pregunta.codigo });

/** Las preguntas sobre páginas también pueden mostrar HTML o CSS. */
const lenguajeDe = (pregunta) => pregunta.enLenguaje;

/** El código de una pregunta. En las de Git es una terminal, una orden suelta o el texto de un archivo. */
function pintado(codigo, pregunta, opciones) {
  if (lenguajeDe(pregunta) !== 'git') return codigoPintado(codigo, lenguajeDe(pregunta), opciones);
  return codigo.startsWith('$ ') ? terminalFija(leerTerminal(codigo)) : h('pre.codigo', { tabindex: '0', 'aria-label': 'Código' }, pregunta.tipo === 'ordena' ? ordenPintada(codigo) : codigo);
}

/** Si la opción es lo que muestra el código, se ve igual que en la pantalla. En SQL es una tabla. */
function textoOpcion(pregunta, i) {
  const { vista, comprobar, base, lenguaje = 'css', opciones: { [i]: texto } } = pregunta;
  if (vista === 'opciones') return crearDibujo(paginaDeOpcion(pregunta, i), 'Una opción');
  if (vista === 'pregunta' || leFaltaAlgo(pregunta)) return pintar(h('span.opcion-literal'), texto.trim(), esDeReact(pregunta) ? 'jsx' : lenguaje);
  if (!comprobar) return h('span', null, enLinea(texto));
  return base ? miniatura(leerTabla(texto)) : h('span.opcion-literal', null, texto);
}

/** Prueba lo que escribió una persona: una orden de Git, o lo que le falta a una página de React. */
async function intentar(pregunta, dada) {
  if (pregunta.mide === 'orden') return (await motorDe('git').preparar()).logra(pregunta.antes, dada, pregunta.logra);
  if (pregunta.mide !== 'completa') return null;
  const { ok, ahora } = await (await motorDePaginas({ conReact: true })).cumplePasos(paginaDeReact(pregunta, dada), pregunta.pasos, pregunta.archivos);
  return { ok, ahora };
}

/** Lo que se dice antes de la respuesta correcta, según lo que se pregunta. */
const ES = { orden: 'Sirve ', completa: 'Sirve ', filas: 'Son ', tipo: 'Es ', pasos: 'Da ', linea: 'Es la línea ', cuantos: 'Son ', ancho: 'Mide ', alto: 'Mide ' };
const EN_PIXELES = ['ancho', 'alto'];

const CUERPOS = {
  opcion(pregunta, responder) {
    const botones = mezclar(pregunta.opciones.map((texto, i) => {
      const boton = h('button.opcion', { type: 'button', onclick: () => elegir(boton, i) }, textoOpcion(pregunta, i));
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
    if (pregunta.vista === 'opciones') botones.forEach((b, i) => b.setAttribute('aria-label', `Dibujo ${i + 1}`));
    return h('div.opciones', { clase: pregunta.vista === 'opciones' ? 'dibujos' : '' }, botones);
  },

  escribe(pregunta, responder) {
    const campo = h('input.campo', {
      type: 'text', id: 'respuesta', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    });
    const boton = h('button.boton.principal', { type: 'submit' }, 'Responder');
    return h('form.escribe', {
      async onsubmit(e) {
        e.preventDefault();
        if (campo.readOnly) return;
        if (!campo.value.trim()) { campo.focus(); return; }
        const dada = campo.value.trim().replace(/^\$ /, '');
        campo.readOnly = true;
        // Una orden de Git se prueba, y lo que completa una página también: sirve todo lo que logre lo mismo.
        const intento = dada !== pregunta.respuesta && await intentar(pregunta, dada).catch(() => null);
        const acierto = dada === pregunta.respuesta || Boolean(intento && intento.ok)
          || (Boolean(pregunta.base) && mismoNumero(dada, pregunta.respuesta))
          || (pregunta.mide === 'tipo' && mismoTipo(dada, pregunta.respuesta))
          || (pregunta.mide === 'linea' && dada.replace(/^línea\s*/i, '') === pregunta.respuesta)
          || (pregunta.mide === 'pasos' && dada.replace(/\s*pasos?$/i, '') === pregunta.respuesta)
          || (EN_PIXELES.includes(pregunta.mide) && mismoNumero(dada.replace(/\s*(px|p[ií]xeles)$/i, ''), pregunta.respuesta));
        campo.classList.add(acierto ? 'correcta' : 'incorrecta');
        boton.remove();
        responder(acierto, h('div', null,
          intento && h('p', null, pregunta.mide === 'orden' ? 'Con esa orden no: ' : 'Con eso no: ', enLinea(intento.ahora.replace(/^./, (l) => l.toLowerCase()))),
          h('p', null, ES[pregunta.mide] ?? 'Muestra ', h('code', null, pregunta.respuesta), EN_PIXELES.includes(pregunta.mide) && ' px', '. ', !intento && pista(dada, pregunta.respuesta))));
      },
    }, h('label', { for: 'respuesta' }, 'Tu respuesta'), h('div.escribe-fila', null, campo, boton));
  },

  /** Una prueba de escritorio con casillas por completar. */
  rastro(pregunta, responder) {
    const rastro = leerRastro(pregunta.rastro);
    const campos = [];
    const tabla = tablaRastro(rastro, (celda, i, j) => {
      if (!celda.falta) return celda.valor;
      const campo = h('input.campo', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': `${rastro.columnas[j]}, fila ${i + 1}` });
      campos.push({ campo, valor: celda.valor });
      return campo;
    });
    const boton = h('button.boton.principal', { type: 'submit' }, 'Comprobar');
    const limpio = (t) => t.replace(/["'\s]/g, '').toLowerCase();
    return h('form.escribe', {
      onsubmit(e) {
        e.preventDefault();
        const vacio = campos.find(({ campo }) => !campo.value.trim());
        if (vacio || !boton.isConnected) { vacio?.campo.focus(); return; }
        const bien = campos.map(({ campo, valor }) => {
          const ok = limpio(campo.value) === limpio(valor);
          campo.readOnly = true;
          campo.classList.add(ok ? 'correcta' : 'incorrecta');
          return ok;
        });
        boton.remove();
        responder(bien.every(Boolean), h('div', null, h('p', null, 'Así queda completa:'), tablaRastro(rastro)));
      },
    }, tabla, h('div.acciones', null, boton));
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
        return h('li', null, pintado(linea, pregunta), h('div.mover-botones', null, mover(-1, 'Subir', 'subir'), mover(1, 'Bajar', 'bajar')));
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
      responder(acierto, h('div', null, h('p', null, 'El orden correcto es:'), lenguajeDe(pregunta) === 'git' ? terminalFija(pregunta.lineas.map((orden) => ({ orden, salida: '' }))) : codigoPintado(pregunta.lineas.join('\n'), lenguajeDe(pregunta))));
    }

    pintar();
    return h('div', null, lista, boton);
  },
};

/** 2,5 y 2.50 son la misma respuesta que 2.5. */
function mismoNumero(dada, correcta) {
  const [una, otra] = [dada, correcta].map((t) => Number(t.replace(',', '.')));
  return una === otra;
}

/** En una unión da igual el orden, y las comillas pueden ser de cualquiera de las dos. */
function mismoTipo(dada, correcta) {
  const [uno, otro] = [dada, correcta].map((t) => t.replace(/'/g, '"').replace(/\s+/g, '').replace(/;?\}$/, '}').split('|').filter(Boolean).sort().join('|'));
  return uno === otro;
}

function pista(dada, correcta) {
  const sinEspacios = (t) => t.replace(/\s+/g, '');
  if (dada.toLowerCase() === correcta.toLowerCase()) return 'Solo cambian las mayúsculas.';
  if (sinEspacios(dada) === sinEspacios(correcta)) return 'Solo cambian los espacios.';
  if (dada.replace(/^(["'])(.*)\1$/, '$2') === correcta) return 'Las comillas no aparecen en la pantalla.';
  return '';
}
