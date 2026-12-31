// Una lección: leer, comprobar y practicar.
import { h, icono, formato, codigoPintado, salida, archivosQueQuedan } from '../formato.js';
import { crearEditor } from '../editor.js';
import { motorDe, motorDePaginas, explicarFalla } from '../ejecutor.js';
import { alEjecutar } from '../mensajes.js';
import { crearTaller, crearVisor, modoDePagina, partesPintadas } from '../pagina.js';
import { tablaRastro, leerRastro } from '../dibujos.js';
import { crearPasos } from '../pasos.js';
import { sesion } from '../preguntas.js';
import { dibujarBloque } from '../git.js';
import { dibujarTablas, leerTabla, loQueHizo, tabla } from '../tablas.js';
import { vistaReto } from '../reto.js';
import * as estado from '../estado.js';
import { buscar, despuesDe, elegirCurso, estaAbierta, preguntasDe } from '../datos.js';

const PASOS = { lee: 'Lee', comprueba: 'Comprueba', practica: 'Practica', extra: 'Extra' };

export function vistaLeccion(id, paso = 'lee') {
  const leccion = buscar(id);
  if (!leccion || !(paso in PASOS) || (paso === 'extra' && !leccion.extra)) return null;
  elegirCurso(leccion.curso);
  if (!estaAbierta(leccion)) return cerrada(leccion);
  // Se va cargando mientras la persona lee.
  (leccion.dePaginas ? motorDePaginas({ conReact: leccion.curso.id === 'react' }) : motorDe(leccion.lenguaje).preparar()).catch(() => {});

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
    formato(leccion.teoria, {
      // Un programa de otro lenguaje solo se lee: aquí no hay con qué ejecutarlo.
      alPrograma: (datos) => (leccion.base && datos.lenguaje !== 'sql' ? codigoPintado(datos.codigo, datos.lenguaje) : ejemplo(datos, motorDe(datos.lenguaje), leccion)),
      alPagina: (datos) => paginaDeEjemplo(datos, modoDePagina(leccion)),
      alTablas: (nombres) => dibujarTablas(leccion.base, nombres),
      alTabla: (texto, titulo) => tabla(leerTabla(texto), titulo),
      alGit: dibujarBloque(leccion.antes ?? ''),
    }),
    h('div.acciones', null, h('a.boton.principal', { href: ruta(leccion, 'comprueba') }, 'Comprobar lo que leí'), h('a.boton', { href: ruta(leccion, 'practica') }, 'Ir directo al reto'))),

  comprueba: (leccion) => sesion(preguntasDe(leccion), {
    alResponder: (clave, acierto) => estado.anotarRespuesta(clave, acierto),
    alTerminar: ({ total, falladas }) => {
      const ganados = estado.terminarCuestionario(leccion.id, falladas === 0);
      actualizarPasos(leccion, 'comprueba');
      return h('section.fin', null,
        h('h2', { tabindex: '-1' }, falladas ? `Acertaste ${total - falladas} de ${total} a la primera` : 'Todo correcto a la primera'),
        h('p', null, ganados ? `Subiste ${ganados} m. ` : '', falladas ? 'Las que fallaste te esperan en Repaso.' : leccion.curso.id === 'git' ? 'Ahora toca usar la terminal.' : 'Ahora toca escribir código.'),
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

/**
 * Un ejemplo de la teoría que se puede modificar y ejecutar ahí mismo. Con la
 * marca `pasos` también se sigue línea por línea. `base` son las tablas, si es de SQL,
 * y `valores`, los datos que llegan de afuera.
 */
function ejemplo({ codigo, lenguaje, marca, muestra, entrada, archivos, quedan, tablas, rastro, vista }, motor, { base, valores }) {
  const conPasos = marca === 'pasos';
  const caja = h('div.ejemplo', null,
    codigoPintado(codigo, lenguaje, { numerado: Boolean(rastro) }),
    h('button.probar', { type: 'button', 'aria-label': 'Probar este ejemplo', onclick: editar }, 'Probar'),
    entrada !== null && salida(entrada, 'Recibe'),
    muestra !== null && salida(muestra),
    tablas.map((t) => tabla(leerTabla(t))),
    archivosQueQuedan(quedan),
    rastro !== null && tablaRastro(leerRastro(rastro)),
    conPasos && h('div.acciones', null, h('button.boton', { type: 'button', onclick: (e) => seguir(e.currentTarget, codigo, { entrada: entrada ?? '', archivos }) }, 'Ver paso a paso')));
  let taller = null; // se crea la primera vez que alguien lo modifica
  let ocupado = false;

  /** Hace algo que puede demorar mientras se descarga el lenguaje. Si falla, lo explica debajo. */
  async function esperar(boton, tarea) {
    if (ocupado) return;
    ocupado = true;
    const texto = boton.textContent;
    boton.setAttribute('aria-busy', 'true');
    const aviso = setTimeout(() => { boton.textContent = `Preparando ${motor.nombre}…`; }, 900);
    caja.querySelector('.ejemplo-falla')?.remove();
    try {
      await tarea();
    } catch (error) {
      caja.append(h('p.nota.ejemplo-falla', null, explicarFalla(error)));
    } finally {
      clearTimeout(aviso);
      boton.textContent = texto;
      boton.removeAttribute('aria-busy');
      ocupado = false;
    }
  }

  const seguir = (boton, escrito, opciones) => esperar(boton, async () => {
    const informe = await motor.seguir(escrito, opciones);
    taller?.editor.marcarLinea(informe.error?.linea);
    const pasos = crearPasos(informe, { codigo: escrito, lenguaje, vista, nombre: motor.nombre });
    if (!informe.pasos.length) return (taller?.resultado ?? caja).append(pasos);
    caja.replaceChildren(pasos, h('div.acciones', null, h('button.boton', { type: 'button', onclick: editar }, 'Cambiar el código')));
    caja.querySelector('.paso-siguiente').focus({ preventScroll: true });
  });

  function editar() {
    const nuevo = !taller;
    taller ??= crear();
    caja.replaceChildren(...taller.partes);
    taller.editor.refrescar();
    taller.editor.enfocar();
    if (nuevo) taller.correr();
  }

  function crear() {
    const resultado = h('div', { 'aria-live': 'polite' });
    const boton = h('button.boton', { type: 'button', onclick: () => correr() }, 'Ejecutar');
    const campo = (texto) => {
      const caja = h('textarea.campo', { rows: String(texto.split('\n').length), spellcheck: 'false' });
      caja.value = texto;
      return caja;
    };
    const datos = entrada !== null && campo(entrada);
    // Los archivos que usa el ejemplo también se pueden cambiar.
    const usados = Object.entries(archivos).filter(([nombre]) => codigo.includes(nombre.replace(/\.py$/, '')))
      .map(([nombre, texto]) => [nombre, campo(texto.replace(/\n$/, ''))]);
    const editor = crearEditor({ valor: codigo, lenguaje, etiqueta: 'Ejemplo editable. Pulsa Escape para salir del editor.', alEnviar: () => correr(), alSalir: () => boton.focus() });
    const opciones = () => ({
      entrada: datos ? datos.value : '',
      archivos: { ...archivos, ...Object.fromEntries(usados.map(([nombre, caja]) => [nombre, caja.value && `${caja.value}\n`])) },
      base: base?.sql,
      valores,
    });
    const correr = () => esperar(boton, async () => {
      const r = await motor.ejecutar(editor.leer(), opciones());
      editor.marcarLinea(r.error?.linea);
      resultado.replaceChildren(...(base ? loQueHizo(r) : [
        ...(r.error?.codigo ? [] : [salida(r.salida || '(nada)', 'Ahora muestra')]),
        ...archivosQueQuedan(r.archivos),
        ...alEjecutar(r, motor.nombre)]));
    });
    const partes = [
      editor.caja,
      datos && h('label.ejemplo-datos', null, 'Datos que recibe, uno por línea', datos),
      ...usados.map(([nombre, caja]) => h('label.ejemplo-datos', null, `Contenido de ${nombre}`, caja)),
      h('div.acciones', null, boton, conPasos && h('button.boton', {
        type: 'button', onclick: (e) => { resultado.replaceChildren(); seguir(e.currentTarget, editor.leer().trimEnd(), opciones()); },
      }, 'Paso a paso')),
      resultado,
    ].filter(Boolean);
    return { editor, partes, resultado, correr };
  }
  return caja;
}

/** Una página de la teoría: se usa ahí mismo y también se puede modificar. */
function paginaDeEjemplo({ pagina, mostradas, archivos }, { editables, opciones }) {
  const visor = crearVisor({ archivos, ...opciones });
  const caja = h('div.ejemplo.de-pagina', null,
    h('div.ejemplo-codigo', null,
      partesPintadas(pagina, mostradas),
      h('button.probar', { type: 'button', 'aria-label': 'Modificar este ejemplo', onclick: editar }, 'Probar')),
    visor.caja);
  visor.mostrar(pagina);

  function editar() {
    const taller = crearTaller({ pagina, editables, visor, etiqueta: 'Ejemplo editable. Pulsa Escape para salir del editor.' });
    caja.replaceChildren(taller.caja);
    taller.enfocar();
  }
  return caja;
}
