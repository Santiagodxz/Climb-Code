// Pantalla de un reto: enunciado, editor, pistas y resultado de las pruebas.
import { h, icono, enLinea, formato, codigoPintado, salida, archivo, archivosQueQuedan } from './formato.js';
import { crearEditor } from './editor.js';
import { motorDe, motorDePaginas, explicarFalla } from './ejecutor.js';
import { alEjecutar, listaRevisiones, resumen, tarjetaAviso, tarjetaError, tarjetaPrueba, tarjetasError, textoPruebas } from './mensajes.js';
import { crearTaller, crearVisor, detallePagina, modoDePagina, paginaCompleta, partesPintadas } from './pagina.js';
import { crearTallerGit, detalleGit, dibujarBloque, guionPintado } from './git.js';
import { detalleSQL, dibujarTablas, leerTabla, loQueHizo, tabla, tablasDelReto } from './tablas.js';
import * as estado from './estado.js';
import { ascensoCorto } from './montana.js';

export function vistaReto(leccion, cual, { siguientes, alSuperar }) {
  const reto = leccion[cual];
  const { dePaginas } = leccion;
  const { base } = reto; // solo en SQL
  const deGit = leccion.curso.id === 'git';
  const lenguaje = leccion.curso.id;
  const conReact = lenguaje === 'react';
  const motor = dePaginas ? { nombre: conReact ? 'React' : 'la página' } : motorDe(lenguaje);
  const deVisor = { archivos: reto.archivos, ...modoDePagina(leccion).opciones };
  const terminado = (codigo) => `${codigo.trimEnd()}\n`;
  const guardado = estado.verReto(leccion.id, cual);
  const conDatos = reto.pruebas.some((p) => p.entrada);
  const archivos = { ...reto.archivos, ...reto.pruebas[0].archivos };
  const detalles = dePaginas ? detallePagina : deGit ? detalleGit : base ? detalleSQL : detalleFallos;
  let intentos = 0;
  let ocupado = false;

  const cambiar = (cambios) => estado.cambiarReto(leccion.id, cual, cambios);
  const ver = () => estado.verReto(leccion.id, cual);

  // ---- editor
  let espera;
  const guardarCodigo = () => cambiar({ codigo: dePaginas ? editor.leerCambios() : editor.leer() });
  const opciones = {
    etiqueta: 'Tu código. Pulsa Escape para salir del editor.',
    alCambiar: () => { clearTimeout(espera); espera = setTimeout(guardarCodigo, 400); },
    alEnviar: () => comprobar(),
    alSalir: () => botonComprobar.focus(),
  };
  // En una página se edita lo que cambia la solución. Lo demás ya está hecho y solo se lee.
  const inicial = deGit ? [] : dePaginas
    ? paginaCompleta(Object.fromEntries(Object.entries(reto.inicial).map(([parte, codigo]) => [parte, terminado(codigo)])))
    : terminado(reto.inicial);
  const editor = deGit
    ? crearTallerGit({
      antes: reto.antes, sucesos: reto.sucesos, acciones: guardado.codigo ?? [], conGitHub: /github/i.test(`${reto.antes}${reto.solucion}`),
      alCambiar: guardarCodigo, alEnviar: opciones.alEnviar, alSalir: opciones.alSalir,
    })
    : dePaginas ? crearTaller({
      ...opciones,
      pagina: { ...inicial, ...guardado.codigo },
      editables: Object.keys(reto.solucion),
      visor: crearVisor({ titulo: 'Tu página', descarga: reto.titulo, ...deVisor }),
    })
    : crearEditor({ ...opciones, valor: guardado.codigo ?? inicial, lenguaje });

  const resultado = h('div.resultado', { 'aria-live': 'polite' });
  const botonComprobar = h('button.boton.principal', { type: 'button', onclick: () => comprobar() }, 'Comprobar');
  const botonEjecutar = h('button.boton', { type: 'button', onclick: () => soloEjecutar() }, 'Solo ejecutar');
  const datos = h('textarea.campo', { id: 'datos', rows: '3', spellcheck: 'false' });
  datos.value = reto.pruebas[0].entrada ?? '';

  async function trabajar(boton, tarea) {
    if (ocupado) return;
    ocupado = true;
    clearTimeout(espera);
    guardarCodigo();
    const texto = boton.textContent;
    boton.setAttribute('aria-busy', 'true');
    // La primera vez hay que descargar el lenguaje: conviene decirlo si se demora.
    const aviso = setTimeout(() => { boton.textContent = `Preparando ${motor.nombre}…`; }, 900);
    try {
      await tarea();
    } catch (error) {
      resultado.replaceChildren(h('div.veredicto.mal', null, icono('no'), h('div', null, h('p.veredicto-titulo', null, 'No se pudo ejecutar'), h('p', null, explicarFalla(error)))));
    } finally {
      clearTimeout(aviso);
      boton.textContent = texto;
      boton.removeAttribute('aria-busy');
      ocupado = false;
      resultado.scrollIntoView({ block: 'nearest' });
    }
  }

  const soloEjecutar = () => trabajar(botonEjecutar, async () => {
    const r = await motor.ejecutar(editor.leer(), { entrada: datos.value, archivos, base: base?.sql });
    editor.marcarLinea(r.error?.linea);
    if (base) return resultado.replaceChildren(...loQueHizo(r));
    // Con un error de tipos no se ejecuta nada, así que no hay nada que mostrar.
    resultado.replaceChildren(
      ...(r.error?.codigo ? [] : [salida(r.salida || '(nada todavía)', 'Tu programa muestra')]),
      ...archivosQueQuedan(r.archivos),
      ...alEjecutar(r, motor.nombre));
  });

  const comprobar = () => trabajar(botonComprobar, async () => {
    const informe = dePaginas
      ? await (await motorDePaginas({ conReact })).calificarPagina(editor.leer(), reto)
      : deGit ? await editor.lista.then(() => motor.calificar(editor.mundo(), reto))
        : await motor.calificar(editor.leer(), reto);
    intentos++;
    const conError = informe.error ?? informe.pruebas.map((p) => p.error ?? p.fallo?.error).find(Boolean);
    if (dePaginas) editor.marcarError(conError);
    else editor.marcarLinea?.(conError?.linea);
    if (informe.ok) return celebrar(informe);
    resultado.replaceChildren(...detalles(informe, conError, motor.nombre));
  });

  function celebrar(informe) {
    const antes = ver();
    const directo = intentos === 1 && antes.pistas === 0 && !antes.solucion;
    const ganados = estado.superarReto(leccion.id, cual, { directo });
    pintarAyudas();
    alSuperar();
    resultado.replaceChildren(
      h('div.logro', null,
        ascensoCorto(),
        ganados > 0 && h('p.logro-metros', null, `+${ganados} m`),
        h('div', null,
          h('p.logro-titulo', null, cual === 'extra' ? 'Reto extra superado' : 'Reto superado'),
          h('p', null, textoPruebas(informe.pruebas), !ganados && ' Ya lo habías resuelto, así que no suma metros.')),
        h('div.logro-acciones', null, siguientes())));
  }

  // ---- ayudas
  const ayudas = h('div.ayudas');
  const valor = h('p.reto-valor');
  let preguntando = false;

  function pintarAyudas(foco) {
    const r = ver();
    const costo = r.hecho ? '' : ` (vale ${estado.VALOR.pista} m menos)`;
    const quedan = reto.pistas.length - r.pistas;
    valor.replaceChildren(...(r.hecho ? [icono('listo'), 'Superado'] : [`Vale ${estado.valorReto(leccion.id, cual)} m`]));
    ayudas.replaceChildren(...[
      h('h3', null, 'Si te atascas'),
      r.pistas > 0 && h('ol.pistas', null, reto.pistas.slice(0, r.pistas).map((p) => h('li', { tabindex: '-1' }, enLinea(p)))),
      quedan > 0 && h('button.boton.discreto', {
        type: 'button', onclick: () => { cambiar({ pistas: ver().pistas + 1 }); pintarAyudas('.pistas li:last-child'); },
      }, r.pistas ? `Ver otra pista${costo}` : `Ver una pista${costo}`),
      verSolucion(r),
    ].filter(Boolean));
    if (foco) ayudas.querySelector(foco)?.focus();
  }

  function verSolucion(r) {
    if (r.solucion || r.hecho) {
      return h('details.solucion', { open: r.solucion && !r.hecho }, h('summary', null, 'Una solución posible'),
        dePaginas ? partesPintadas(reto.solucion) : deGit ? guionPintado(reto.solucion) : codigoPintado(reto.solucion.trim(), lenguaje));
    }
    if (!preguntando) {
      return h('button.boton.discreto', { type: 'button', onclick: () => { preguntando = true; pintarAyudas('.confirmar button'); } }, 'Ver la solución');
    }
    return h('div.confirmar', null,
      h('p', null, `Si la ves, este reto valdrá ${estado.VALOR.conSolucion} m en vez de ${estado.valorReto(leccion.id, cual)}.`),
      h('button.boton', { type: 'button', onclick: () => { preguntando = false; pintarAyudas(); } }, 'Seguir intentando'),
      h('button.boton.discreto', { type: 'button', onclick: () => { cambiar({ solucion: true }); pintarAyudas('.solucion summary'); } }, 'Mostrar la solución'));
  }
  pintarAyudas();

  /** La página de la solución funcionando, sin su código: vale más que describirla. */
  function muestra() {
    const visor = crearVisor({ titulo: 'Así debe quedar', maximo: 340, ...deVisor });
    visor.mostrar({ ...inicial, ...reto.solucion });
    return visor.caja;
  }

  function empezarDeNuevo() {
    const llevaba = editor.leer();
    editor.poner(inicial);
    clearTimeout(espera);
    guardarCodigo();
    cambiar({ deNuevo: true });
    intentos = 0;
    resultado.replaceChildren(deGit
      ? h('p.nota', null, 'Volviste al comienzo del reto. ', llevaba.length > 0 && h('button.boton.discreto', { type: 'button', onclick: () => { editor.poner(llevaba); cambiar({ codigo: llevaba }); resultado.replaceChildren(); } }, 'Recuperar lo que llevaba'))
      : h('p.nota', null, 'Volviste al código inicial. Si fue sin querer, haz clic en el editor y pulsa Ctrl + Z.'));
  }

  return h('div.reto', null,
    h('section.reto-enunciado', null,
      h('h2', null, reto.titulo),
      valor,
      formato(reto.enunciado, { alTablas: (nombres) => dibujarTablas(base, nombres), alTabla: (texto, titulo) => tabla(leerTabla(texto), titulo), alGit: dibujarBloque(reto.antes ?? '') }),
      dePaginas && muestra(),
      base && tablasDelReto(base),
      Object.keys(archivos).length > 0 && h('div.archivos', null,
        h('h3', null, 'Ya están en la carpeta'),
        Object.entries(archivos).map(([nombre, texto]) => archivo(nombre, texto || '(vacío)'))),
      reto.revisiones?.length > 0 && h('div.condiciones', null, h('h3', null, 'También se revisa'), h('ul', null, reto.revisiones.map((x) => h('li', null, enLinea(x.texto))))),
      ayudas),
    h('section.reto-trabajo', { 'aria-label': deGit ? 'Terminal y resultados' : 'Editor y resultados' },
      editor.caja,
      h('div.acciones', null,
        botonComprobar, !dePaginas && !deGit && botonEjecutar,
        h('button.boton.discreto.al-final', { type: 'button', onclick: empezarDeNuevo }, 'Empezar de nuevo')),
      h('p.atajo', null, deGit ? 'Ctrl + Enter comprueba. La flecha de arriba repite la orden anterior y Tab completa los nombres.' : 'Ctrl + Enter comprueba. Tu código se guarda solo.'),
      conDatos && h('details.datos', null,
        h('summary', null, 'Datos para «Solo ejecutar»'),
        h('label', { for: 'datos' }, 'Cada línea es un dato que recibe el programa'),
        datos),
      resultado));
}

function detalleFallos(informe, error, lenguaje) {
  const { pruebas, revisiones } = informe;
  if (informe.error) return tarjetasError(informe.error, lenguaje);

  const partes = [];
  if (error) partes.push(tarjetaError(error, lenguaje));
  if (informe.aviso) partes.push(tarjetaAviso(informe.aviso));
  partes.push(resumen(informe));

  const primera = pruebas.findIndex((p) => !p.ok);
  if (primera < 0) return [...partes, listaRevisiones(revisiones)];
  partes.push(...pruebas.map((p, i) => tarjetaPrueba({ ok: p.ok, titulo: p.texto ? enLinea(p.texto) : pruebas.length === 1 ? 'Comparación' : `Prueba ${i + 1}`, abierta: i === primera },
    p.uso && loQueDiceDelUso(p),
    p.entrada && salida(p.entrada, 'Datos que recibe'),
    Object.entries(p.archivos).filter(([nombre]) => !nombre.endsWith('.py')).map(([nombre, texto]) => archivo(nombre, texto || '(vacío)', `${nombre} al empezar`)),
    (p.esperada || p.obtenida) && comparar(p, 'Se espera', 'Tu programa muestra'),
    p.quedan.map(parejo).map((q) => comparar(q, `Se espera en ${q.nombre}`, q.obtenida === null ? `${q.nombre} no existe` : `Tu programa deja en ${q.nombre}`)),
    !p.ok && !p.error && !informe.aviso && p.debe !== 'rechazar' && p.acepta !== false && consejo(p, lenguaje))));
  return partes;
}

/** En TypeScript, una prueba puede usar el programa de una forma que debe aceptarse o rechazarse. */
function loQueDiceDelUso({ uso, debe, acepta, motivo, ok }) {
  const texto = debe === 'aceptar'
    ? !acepta && `TypeScript debe aceptar este uso, y lo rechaza. ${motivo}`
    : acepta ? 'TypeScript debe rechazar este uso, y lo acepta. Tus tipos permiten más de la cuenta.'
      : ok ? `TypeScript lo rechaza, como debe ser. ${motivo}` : motivo;
  return [codigoPintado(uso.trim(), 'typescript'), texto && h('p.consejo', null, enLinea(texto))];
}

/** Un JSON se compara por sus datos: los dos lados se muestran con el mismo formato. */
function parejo(q) {
  if (!q.nombre.endsWith('.json') || q.obtenida === null) return q;
  const ordenar = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
  const legible = (texto) => JSON.stringify(JSON.parse(texto), ordenar, 2);
  try {
    return { ...q, esperada: legible(q.esperada), obtenida: legible(q.obtenida) };
  } catch {
    return q; // lo que dejó el programa no es JSON: se muestra tal cual
  }
}

const lineasDe = (texto) => texto.replace(/\s+$/, '').split('\n').map((l) => l.trimEnd());

const comparar = (p, esperado, obtenido) =>
  h('div.comparar', null, salida(p.esperada.trimEnd(), esperado), salidaMarcada(p, obtenido));

/** Tu salida, con las líneas distintas resaltadas. */
function salidaMarcada(p, titulo) {
  const esperadas = lineasDe(p.esperada);
  const caja = salida('', titulo);
  const pre = caja.querySelector('pre');
  if (!p.obtenida?.trim()) {
    pre.append(h('span.nada', null, 'Nada todavía'));
    return caja;
  }
  lineasDe(p.obtenida).forEach((linea, i) => {
    pre.append(h('span.linea-salida', { clase: !p.ok && linea !== esperadas[i] ? 'distinta' : '' }, linea || ' '));
  });
  return caja;
}

const MOSTRAR = { Python: 'print', JavaScript: 'console.log', TypeScript: 'console.log' };

function consejo(prueba, lenguaje) {
  // Si la pantalla está bien, lo que falla es un archivo.
  const p = lineasDe(prueba.obtenida).join('\n') === lineasDe(prueba.esperada).join('\n') ? parejo(prueba.quedan.find((q) => !q.ok)) : prueba;
  if (p.obtenida === null) return h('p.consejo', null, enLinea(`Tu programa no creó \`${p.nombre}\`. Revisa el nombre y el modo con que lo abres.`));
  const una = lineasDe(p.obtenida);
  const otra = lineasDe(p.esperada);
  const junto = (l) => l.join('\n');
  const sale = (palabra) => p.obtenida.includes(palabra) && !p.esperada.includes(palabra);
  let texto;
  if (!p.obtenida.trim()) texto = p === prueba ? 'Tu programa no mostró nada. ¿Falta un `' + MOSTRAR[lenguaje] + '`?' : `\`${p.nombre}\` quedó vacío. ¿Falta un \`write\`?`;
  else if (lenguaje !== 'Python' && sale('NaN')) texto = '`NaN` aparece al calcular con algo que no es un número. Revisa qué datos entran en la cuenta.';
  else if (lenguaje !== 'Python' && sale('undefined')) texto = '`undefined` aparece donde no hay ningún dato. Revisa el nombre, la posición o si a una función le falta el `return`.';
  else if (junto(una).toLowerCase() === junto(otra).toLowerCase()) texto = 'Solo cambian las mayúsculas y minúsculas.';
  else if (junto(una).replace(/\s/g, '') === junto(otra).replace(/\s/g, '')) texto = 'Solo cambian los espacios o los saltos de línea.';
  else if (una.length < otra.length && una.every((l, i) => l === otra[i])) texto = 'Vas bien: faltan líneas al final.';
  else if (una.length > otra.length && otra.every((l, i) => l === una[i])) texto = 'Sobran líneas al final.';
  return texto && h('p.consejo', null, enLinea(texto));
}
