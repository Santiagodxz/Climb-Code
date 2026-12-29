// Las páginas web de las lecciones: verlas funcionar, editarlas y contar cómo les fue.
import { h, icono, enLinea, codigoPintado, salida } from './formato.js';
import { crearEditor } from './editor.js';
import { explicarFalla, motorDePaginas } from './ejecutor.js';
import { listaRevisiones, resumen, tarjetaAviso, tarjetaError, tarjetaPrueba } from './mensajes.js';

export const ARCHIVOS = { html: 'index.html', css: 'estilos.css', js: 'programa.js' };
const PARTES = Object.keys(ARCHIVOS);
const PAUSA = 700; // milisegundos sin escribir antes de mostrar los cambios

export const paginaCompleta = (partes) => ({ html: '', css: '', js: '', ...partes });

/** El código de una página, un archivo debajo del otro. */
export const partesPintadas = (pagina, cuales = PARTES) => {
  const partes = PARTES.filter((p) => cuales.includes(p) && pagina[p]?.trim());
  return partes.map((p) => h('div.archivo', null,
    partes.length > 1 && h('span.archivo-nombre', null, ARCHIVOS[p]),
    codigoPintado(pagina[p].trimEnd(), p)));
};

/** Una página que se puede usar, con lo que escribe en la consola debajo. */
export function crearVisor({ titulo = 'Página', archivos = {}, maximo, descarga = null }) {
  const lugar = h('div.visor-pagina');
  const consola = h('div.visor-consola', { 'aria-live': 'polite' });
  const nota = h('p.visor-nota', { role: 'status' });
  let pagina = null; // la última que se pidió mostrar
  let vista = null;
  let lineas = null;

  const avisos = {
    limpiar() { consola.replaceChildren(); nota.replaceChildren(); lineas = null; },
    consola(texto) {
      if (!lineas) {
        const caja = salida('', 'Consola');
        lineas = caja.querySelector('pre');
        consola.prepend(caja);
      }
      lineas.append(`${texto}\n`);
    },
    // Un error puede repetirse con cada clic: basta con el último.
    error(error) { consola.querySelector('.veredicto')?.remove(); consola.append(tarjetaError(error, 'JavaScript')); },
    nota(texto) { nota.replaceChildren(...enLinea(texto)); },
  };

  const lista = motorDePaginas().then((motor) => {
    vista = motor.crearPagina(titulo, { archivos, maximo, avisar: (tipo, dato) => avisos[tipo](dato) });
    lugar.replaceChildren(vista.el);
    if (pagina) mostrar(pagina);
    return motor;
  });
  lista.catch((error) => avisos.nota(explicarFalla(error)));

  /** Un programa a medio escribir no borra la página que ya se veía. */
  function mostrar(nueva) {
    pagina = nueva;
    const error = vista?.abrir(nueva);
    if (error) avisos.nota(`Hay un error de escritura en la línea ${error.linea} de \`${ARCHIVOS.js}\`. ${error.explicacion} Mientras tanto, aquí sigue la versión anterior.`);
  }

  async function descargar() {
    const motor = await lista;
    const enlace = h('a', { href: URL.createObjectURL(new Blob([motor.enUnArchivo(descarga, pagina)], { type: 'text/html' })), download: ARCHIVOS.html });
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }

  const boton = (nombre, trazo, onclick) => h('button.boton-icono', { type: 'button', 'aria-label': nombre, title: nombre, onclick }, icono(trazo));
  return {
    mostrar,
    caja: h('section.visor', { 'aria-label': titulo },
      h('div.visor-barra', null,
        h('span', null, titulo),
        descarga && boton('Descargar la página', 'descargar', descargar),
        boton('Abrir la página de nuevo', 'repaso', () => vista?.abrirDeNuevo())),
      lugar, nota, consola),
  };
}

/**
 * Editor de una página: una pestaña por archivo y la página funcionando debajo.
 * Las partes que no están en `editables` solo se pueden leer.
 */
export function crearTaller({ pagina, editables = PARTES, visor, etiqueta, alCambiar, alEnviar, alSalir }) {
  const partes = PARTES.filter((p) => editables.includes(p) || pagina[p].trim());
  const editores = {};
  let espera;
  let activa = editables.includes('js') && !editables.includes('html') ? 'js' : partes.find((p) => editables.includes(p));

  const leer = () => paginaCompleta(Object.fromEntries(partes.map((p) => [p, editores[p].leer()])));
  const actualizar = () => { clearTimeout(espera); visor.mostrar(leer()); };
  for (const p of partes) {
    const editable = editables.includes(p);
    editores[p] = crearEditor({
      valor: pagina[p], lenguaje: p, soloLectura: !editable,
      etiqueta: editable ? `${ARCHIVOS[p]}. ${etiqueta}` : `${ARCHIVOS[p]}, solo para leer.`,
      alCambiar() { alCambiar?.(); clearTimeout(espera); espera = setTimeout(actualizar, PAUSA); },
      alEnviar: () => { actualizar(); alEnviar?.(); },
      alSalir: () => (alSalir ? alSalir() : pestanas[p].focus()),
    });
  }

  const pestanas = Object.fromEntries(partes.map((p, i) => [p, h('button.pestana', {
    type: 'button', role: 'tab', id: `pestana-${p}`, onclick: () => elegir(p),
    onkeydown(e) {
      const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!paso) return;
      e.preventDefault();
      const otra = partes[(i + paso + partes.length) % partes.length];
      elegir(otra);
      pestanas[otra].focus();
    },
  }, ARCHIVOS[p], !editables.includes(p) && h('span.pestana-nota', null, 'solo leer'))]));
  const paneles = Object.fromEntries(partes.map((p) => [p, h('div', { role: 'tabpanel', 'aria-label': ARCHIVOS[p] }, editores[p].caja)]));

  function elegir(parte) {
    activa = parte;
    for (const p of partes) {
      pestanas[p].setAttribute('aria-selected', String(p === parte));
      pestanas[p].tabIndex = p === parte ? 0 : -1;
      paneles[p].hidden = p !== parte;
    }
    editores[parte].refrescar();
  }
  elegir(activa);
  visor.mostrar(leer());

  return {
    caja: h('div.taller', null,
      h('div.pestanas', { role: 'tablist', 'aria-label': 'Archivos de la página' }, Object.values(pestanas)),
      Object.values(paneles), visor.caja),
    leer,
    /** Solo lo que se puede cambiar: es lo que se guarda. */
    leerCambios: () => Object.fromEntries(editables.map((p) => [p, editores[p].leer()])),
    poner(nueva) { for (const p of editables) editores[p].poner(nueva[p]); actualizar(); },
    enfocar: () => editores[activa].enfocar(),
    /** Las líneas que se marcan son siempre las del programa. */
    marcarLinea(n) {
      editores.js?.marcarLinea(n);
      if (n && editables.includes('js')) elegir('js');
    },
  };
}

// ---------------------------------------------------------------- resultados

/** Cómo le fue a la página en cada prueba, paso por paso. */
export function detallePagina(informe) {
  if (informe.error) return [tarjetaError(informe.error, 'JavaScript')];
  const { pruebas, revisiones, aviso } = informe;
  const primera = pruebas.findIndex((p) => !p.ok);
  return [
    aviso && tarjetaAviso(aviso),
    resumen(informe),
    ...(primera < 0 ? [listaRevisiones(revisiones)] : pruebas.map((p, i) => tarjetaPrueba({ ok: p.ok, titulo: enLinea(p.texto), abierta: i === primera }, detallePrueba(p)))),
  ].filter(Boolean);
}

const SENAL = { bien: ['listo', 'hecho'], mal: ['no', 'aquí falla'] };

function detallePrueba({ pasos, fallo }) {
  const problema = fallo && [
    fallo.error && tarjetaError(fallo.error, 'JavaScript'),
    fallo.mensaje && h('p', null, enLinea(fallo.mensaje)),
    fallo.esperado !== undefined && h('div.comparar', null, salida(fallo.esperado || '(vacío)', 'Se espera'), salida(fallo.obtenido || '(vacío)', 'Tu página muestra')),
  ];
  // Un error de JavaScript al abrir la página ocurre antes del primer paso.
  return [
    fallo?.paso === -1 && h('div.paso-problema', null, problema),
    h('ol.pasos-prueba', null, pasos.map(({ texto, estado }, i) => {
      const [trazo, dicho] = SENAL[estado] ?? [];
      return h('li', { clase: estado }, trazo ? icono(trazo) : h('span.icono'),
        h('div', null, h('p', null, enLinea(texto), dicho && h('span.oculto', null, ` (${dicho})`)), i === fallo?.paso && h('div.paso-problema', null, problema)));
    })),
  ];
}
