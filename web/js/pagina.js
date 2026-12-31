// Las páginas web de las lecciones: verlas funcionar, editarlas y contar cómo les fue.
import { h, icono, enLinea, codigoPintado, salida } from './formato.js';
import { crearEditor } from './editor.js';
import { explicarFalla, motorDePaginas } from './ejecutor.js';
import { listaRevisiones, resumen, tarjetaAviso, tarjetaAvisoDeReact, tarjetaError, tarjetaPrueba } from './mensajes.js';

const ARCHIVOS = { html: 'index.html', css: 'estilos.css', js: 'programa.js' };
const PARTES = Object.keys(ARCHIVOS);
const SIN_PROGRAMA = ['html', 'css'];
const PRINCIPAL = 'App.jsx';
const PAUSA = 700; // milisegundos sin escribir antes de mostrar los cambios
const PANTALLAS = { Celular: 360, Tableta: 768, Computador: 1200 };
const MAXIMO = 480; // píxeles de alto que ocupa una página antes de poder bajar por ella
const MINIMO = 48;

/** Una página de React es un conjunto de archivos, cada uno con su nombre. Las demás tienen siempre las mismas partes. */
const esDeReact = (pagina) => PRINCIPAL in pagina;
const nombreDe = (parte) => ARCHIVOS[parte] ?? parte;
const lenguajeDe = (parte) => parte.split('.').at(-1); // 'css' y 'estilos.css' son lo mismo

/** Las partes de una página, en el orden en que se muestran: en React, App.jsx va primero y los estilos al final. */
const partesDe = (pagina) => (esDeReact(pagina)
  ? Object.keys(pagina).sort((a, b) => (b === PRINCIPAL) - (a === PRINCIPAL) || a.endsWith('.css') - b.endsWith('.css'))
  : PARTES);

export const paginaCompleta = (partes) => (esDeReact(partes) ? partes : { html: '', css: '', js: '', ...partes });

/** El código de una página, un archivo debajo del otro. */
export const partesPintadas = (pagina, cuales = null) => {
  const partes = partesDe(pagina).filter((p) => (cuales?.includes(p) ?? true) && pagina[p]?.trim());
  return partes.map((p) => h('div.archivo', null,
    (partes.length > 1 || (esDeReact(pagina) && p !== PRINCIPAL)) && h('span.archivo-nombre', null, nombreDe(p)),
    codigoPintado(pagina[p].trimEnd(), lenguajeDe(p))));
};

/** Lo que cambia de una lección a otra: si sus páginas llevan programa, cuál, y qué se puede cambiar al verlas. */
export const modoDePagina = (leccion) => ({
  editables: { html: SIN_PROGRAMA, javascript: PARTES }[leccion.curso.id], // en React, todos sus archivos
  opciones: { envios: leccion.curso.id === 'html', conReact: leccion.curso.id === 'react', pantallas: leccion.pantallas, modos: leccion.modos },
});

/** Acomoda el marco en su lugar. Con `ancho`, la página se ve como en una pantalla de ese tamaño, más chica si no cabe. */
function acomodador(lugar, maximo) {
  let alto = MINIMO;
  let ancho = null;
  function acomodar() {
    const marco = lugar.firstElementChild;
    if (!marco) return;
    const escala = ancho ? Math.min(1, lugar.clientWidth / ancho) : 1;
    const real = Math.min(Math.max(alto, MINIMO), maximo / escala);
    lugar.style.height = `${real * escala}px`;
    Object.assign(marco.style, {
      height: `${real}px`, width: ancho ? `${ancho}px` : '100%', marginInline: ancho && escala === 1 ? 'auto' : '0',
      transform: escala < 1 ? `scale(${escala})` : '',
    });
  }
  new ResizeObserver(acomodar).observe(lugar);
  return {
    ponerAlto(px) { alto = px; acomodar(); },
    ponerAncho(px) { ancho = px; lugar.classList.toggle('pantalla', Boolean(px)); acomodar(); },
  };
}

/** Una página quieta, para mirarla y nada más: las preguntas la usan como dibujo. */
export function crearDibujo(pagina, titulo) {
  const lugar = h('span.visor-pagina.dibujo');
  const { ponerAlto } = acomodador(lugar, 340);
  motorDePaginas({ conReact: esDeReact(pagina) }).then((motor) => {
    const vista = motor.crearPagina(titulo, { envios: true, avisar: (tipo, dato) => { if (tipo === 'alto') ponerAlto(dato); } });
    vista.el.tabIndex = -1;
    lugar.append(vista.el);
    vista.abrir(pagina);
  }).catch((error) => lugar.replaceChildren(explicarFalla(error)));
  return lugar;
}

/**
 * Una página que se puede usar, con lo que escribe en la consola debajo.
 * `pantallas` deja verla en otros tamaños y `modos`, en modo oscuro.
 */
export function crearVisor({ titulo = 'Página', archivos = {}, maximo = MAXIMO, descarga = null, envios = false, conReact = false, pantallas = false, modos = false }) {
  const lugar = h('div.visor-pagina');
  const { ponerAlto, ponerAncho } = acomodador(lugar, maximo);
  const nombre = h('span.visor-titulo', null, titulo);
  const consola = h('div.visor-consola', { 'aria-live': 'polite' });
  const nota = h('p.visor-nota', { role: 'status' });
  let pagina = null; // la última que se pidió mostrar
  let vista = null;
  let lineas = null;

  const avisos = {
    limpiar() { consola.replaceChildren(); nota.replaceChildren(); nombre.replaceChildren(titulo); lineas = null; },
    alto: ponerAlto,
    titulo(texto) { nombre.replaceChildren('Pestaña: ', texto ? h('strong', null, texto) : 'sin título'); },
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
    aviso(aviso) { consola.append(tarjetaAvisoDeReact(aviso)); },
    nota(texto) { nota.replaceChildren(...enLinea(texto)); },
  };

  const lista = motorDePaginas({ conReact }).then((motor) => {
    vista = motor.crearPagina(titulo, { archivos, envios, avisar: (tipo, dato) => avisos[tipo](dato) });
    lugar.replaceChildren(vista.el);
    if (pagina) mostrar(pagina);
    return motor;
  });
  lista.catch((error) => avisos.nota(explicarFalla(error)));

  /** Un programa a medio escribir no borra la página que ya se veía. */
  function mostrar(nueva) {
    pagina = nueva;
    const error = vista?.abrir(nueva);
    if (error) avisos.nota(`Hay un error${error.linea ? ` en la línea ${error.linea}` : ''} de \`${error.archivo ?? ARCHIVOS.js}\`. ${error.explicacion} Mientras tanto, aquí sigue la versión anterior.`);
  }

  async function descargar() {
    const motor = await lista;
    const texto = motor.enUnArchivo(descarga, pagina);
    if (!texto) { avisos.nota('La página tiene un error. Corrígelo y vuelve a descargarla.'); return; }
    const enlace = h('a', { href: URL.createObjectURL(new Blob([texto], { type: 'text/html' })), download: ARCHIVOS.html });
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }

  const boton = (rotulo, trazo, onclick, props) => h('button.boton-icono', { type: 'button', 'aria-label': rotulo, title: rotulo, onclick, ...props }, icono(trazo));

  function elegirPantalla(cual) {
    for (const b of tamanos.children) b.setAttribute('aria-pressed', String(b.textContent === cual));
    ponerAncho(PANTALLAS[cual]);
  }
  const tamanos = pantallas && h('div.visor-tamanos', { role: 'group', 'aria-label': 'Tamaño de la pantalla' },
    Object.entries(PANTALLAS).map(([cual, ancho]) => h('button', { type: 'button', title: `${ancho} px de ancho`, onclick: () => elegirPantalla(cual) }, cual)));
  if (pantallas) elegirPantalla('Celular');

  const oscuro = modos && boton('Ver en modo oscuro', 'luna', () => {
    const si = oscuro.getAttribute('aria-pressed') !== 'true';
    oscuro.setAttribute('aria-pressed', String(si));
    vista?.verOscuro(si);
  }, { 'aria-pressed': 'false' });

  return {
    mostrar,
    caja: h('section.visor', { 'aria-label': titulo },
      h('div.visor-barra', null,
        nombre, tamanos, oscuro,
        descarga && boton('Descargar la página', 'descargar', descargar),
        boton('Abrir la página de nuevo', 'repaso', () => vista?.abrirDeNuevo())),
      lugar, nota, consola),
  };
}

/**
 * Editor de una página: una pestaña por archivo y la página funcionando debajo.
 * Las partes que no están en `editables` solo se pueden leer.
 */
export function crearTaller({ pagina, editables = Object.keys(pagina), visor, etiqueta, alCambiar, alEnviar, alSalir }) {
  const partes = partesDe(pagina).filter((p) => editables.includes(p) || pagina[p].trim());
  const editores = {};
  let espera;
  let activa = editables.includes('js') && !editables.includes('html') ? 'js' : partes.find((p) => editables.includes(p));

  const leer = () => paginaCompleta(Object.fromEntries(partes.map((p) => [p, editores[p].leer()])));
  const actualizar = () => { clearTimeout(espera); visor.mostrar(leer()); };
  for (const p of partes) {
    const editable = editables.includes(p);
    editores[p] = crearEditor({
      valor: pagina[p], lenguaje: lenguajeDe(p), soloLectura: !editable,
      etiqueta: editable ? `${nombreDe(p)}. ${etiqueta}` : `${nombreDe(p)}, solo para leer.`,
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
  }, nombreDe(p), !editables.includes(p) && h('span.pestana-nota', null, 'solo leer'))]));
  const paneles = Object.fromEntries(partes.map((p) => [p, h('div', { role: 'tabpanel', 'aria-label': nombreDe(p) }, editores[p].caja)]));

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
    /** Marca la línea donde pasó un error y abre su archivo. */
    marcarError({ linea = null, archivo = 'js' } = {}) {
      for (const p of partes) editores[p].marcarLinea(p === archivo ? linea : null);
      if (linea && editables.includes(archivo)) elegir(archivo);
    },
  };
}

// ---------------------------------------------------------------- resultados

/** Cómo le fue a la página en cada prueba, paso por paso. */
export function detallePagina(informe) {
  if (informe.error) return [tarjetaError(informe.error, 'JavaScript')];
  const { pruebas, revisiones, aviso, avisoDeReact } = informe;
  const primera = pruebas.findIndex((p) => !p.ok);
  return [
    aviso ? tarjetaAviso(aviso) : avisoDeReact && tarjetaAvisoDeReact(avisoDeReact),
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
