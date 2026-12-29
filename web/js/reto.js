// Pantalla de un reto: enunciado, editor, pistas y resultado de las pruebas.
import { h, icono, enLinea, formato, codigoPintado, salida, archivo, archivosQueQuedan, plural } from './formato.js';
import { crearEditor } from './editor.js';
import { motorDe, explicarFalla } from './ejecutor.js';
import * as estado from './estado.js';
import { ascensoCorto } from './montana.js';

export function vistaReto(leccion, cual, { siguientes, alSuperar }) {
  const reto = leccion[cual];
  const lenguaje = leccion.curso.id;
  const motor = motorDe(leccion.curso);
  const inicial = reto.inicial.trimEnd() + '\n';
  const guardado = estado.verReto(leccion.id, cual);
  const conDatos = reto.pruebas.some((p) => p.entrada);
  const archivos = { ...reto.archivos, ...reto.pruebas[0].archivos };
  let intentos = 0;
  let ocupado = false;

  const cambiar = (cambios) => estado.cambiarReto(leccion.id, cual, cambios);
  const ver = () => estado.verReto(leccion.id, cual);

  // ---- editor
  let espera;
  const guardarCodigo = () => cambiar({ codigo: editor.leer() });
  const editor = crearEditor({
    valor: guardado.codigo ?? inicial,
    lenguaje,
    etiqueta: 'Tu código. Pulsa Escape para salir del editor.',
    alCambiar: () => { clearTimeout(espera); espera = setTimeout(guardarCodigo, 400); },
    alEnviar: () => comprobar(),
    alSalir: () => botonComprobar.focus(),
  });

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
    const r = await motor.ejecutar(editor.leer(), { entrada: datos.value, archivos });
    editor.marcarLinea(r.error?.linea);
    resultado.replaceChildren(
      salida(r.salida || '(nada todavía)', 'Tu programa muestra'),
      ...archivosQueQuedan(r.archivos),
      ...alEjecutar(r, motor.nombre));
  });

  const comprobar = () => trabajar(botonComprobar, async () => {
    const informe = await motor.calificar(editor.leer(), reto);
    intentos++;
    if (informe.ok) return celebrar(informe);
    const conError = informe.error ?? informe.pruebas.find((p) => p.error)?.error;
    editor.marcarLinea(conError?.linea);
    resultado.replaceChildren(...detalleFallos(informe, conError, motor.nombre));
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
      return h('details.solucion', { open: r.solucion && !r.hecho }, h('summary', null, 'Una solución posible'), codigoPintado(reto.solucion.trim(), lenguaje));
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

  function empezarDeNuevo() {
    editor.poner(inicial);
    clearTimeout(espera);
    cambiar({ codigo: inicial, deNuevo: true });
    intentos = 0;
    resultado.replaceChildren(h('p.nota', null, 'Volviste al código inicial. Si fue sin querer, haz clic en el editor y pulsa Ctrl + Z.'));
  }

  return h('div.reto', null,
    h('section.reto-enunciado', null,
      h('h2', null, reto.titulo),
      valor,
      formato(reto.enunciado),
      Object.keys(archivos).length > 0 && h('div.archivos', null,
        h('h3', null, 'Ya están en la carpeta'),
        Object.entries(archivos).map(([nombre, texto]) => archivo(nombre, texto || '(vacío)'))),
      reto.revisiones?.length > 0 && h('div.condiciones', null, h('h3', null, 'También se revisa'), h('ul', null, reto.revisiones.map((x) => h('li', null, enLinea(x.texto))))),
      ayudas),
    h('section.reto-trabajo', { 'aria-label': 'Editor y resultados' },
      editor.caja,
      h('div.acciones', null,
        botonComprobar, botonEjecutar,
        h('button.boton.discreto.al-final', { type: 'button', onclick: empezarDeNuevo }, 'Empezar de nuevo')),
      h('p.atajo', null, 'Ctrl + Enter comprueba. Tu código se guarda solo.'),
      conDatos && h('details.datos', null,
        h('summary', null, 'Datos para «Solo ejecutar»'),
        h('label', { for: 'datos' }, 'Cada línea es un dato que recibe el programa'),
        datos),
      resultado));
}

const textoPruebas = (pruebas) => (pruebas.length === 1 ? 'Pasó la prueba.' : `Pasaron las ${pruebas.length} pruebas.`);

/** Lo que hay que decir después de ejecutar: el error o un descuido que no da error. */
export const alEjecutar = (r, lenguaje) =>
  (r.error ? [tarjetaError(r.error, lenguaje)] : r.aviso ? [h('p.consejo', null, enLinea(r.aviso))] : []);

function tarjetaError(error, lenguaje) {
  const titulo = error.tipo === 'SalidaExcesiva' ? 'Demasiado texto' : error.tipo;
  return h('div.veredicto.mal', null, icono('no'),
    h('div', null,
      h('p.veredicto-titulo', null, error.linea ? `${titulo} en la línea ${error.linea}` : titulo),
      h('p', null, enLinea(error.explicacion)),
      error.detalle && h('p.original', null, `${lenguaje} dice: `, h('code', { lang: 'en' }, error.detalle))));
}

function detalleFallos(informe, error, lenguaje) {
  const { pruebas, revisiones } = informe;
  if (informe.error) return [tarjetaError(informe.error, lenguaje)];

  const pasan = pruebas.filter((p) => p.ok).length;
  const pendientes = revisiones.filter((r) => !r.ok);
  const partes = [];
  if (error) partes.push(tarjetaError(error, lenguaje));
  if (informe.aviso) partes.push(h('p.consejo', null, enLinea(informe.aviso)));

  const resumen = pasan < pruebas.length
    ? (pruebas.length === 1 ? 'El resultado todavía no es el esperado' : `Pasan ${pasan} de ${pruebas.length} pruebas`)
    : `El resultado está bien, pero falta ${plural(pendientes.length, 'condición', 'condiciones')}`;
  partes.push(h('h3.resumen', null, resumen));

  if (pasan === pruebas.length) {
    partes.push(h('ul.revisiones', null, revisiones.map((r) =>
      h('li', { clase: r.ok ? 'bien' : 'mal' }, icono(r.ok ? 'listo' : 'no'), h('span', null, enLinea(r.texto), h('span.oculto', null, r.ok ? ' (cumplida)' : ' (falta)'))))));
    return partes;
  }

  const primera = pruebas.findIndex((p) => !p.ok);
  partes.push(...pruebas.map((p, i) => h('details.prueba', { clase: p.ok ? 'bien' : 'mal', open: i === primera },
    h('summary', null, icono(p.ok ? 'listo' : 'no'), pruebas.length === 1 ? 'Comparación' : `Prueba ${i + 1}`, h('span.oculto', null, p.ok ? ' (pasa)' : ' (no pasa)')),
    p.entrada && salida(p.entrada, 'Datos que recibe'),
    Object.entries(p.archivos).filter(([nombre]) => !nombre.endsWith('.py')).map(([nombre, texto]) => archivo(nombre, texto || '(vacío)', `${nombre} al empezar`)),
    (p.esperada || p.obtenida) && comparar(p, 'Se espera', 'Tu programa muestra'),
    p.quedan.map(parejo).map((q) => comparar(q, `Se espera en ${q.nombre}`, q.obtenida === null ? `${q.nombre} no existe` : `Tu programa deja en ${q.nombre}`)),
    !p.ok && !p.error && !informe.aviso && consejo(p, lenguaje))));
  return partes;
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

const MOSTRAR = { Python: 'print', JavaScript: 'console.log' };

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
  else if (lenguaje === 'JavaScript' && sale('NaN')) texto = '`NaN` aparece al calcular con algo que no es un número. Revisa qué datos entran en la cuenta.';
  else if (lenguaje === 'JavaScript' && sale('undefined')) texto = '`undefined` aparece donde no hay ningún dato. Revisa el nombre, la posición o si a una función le falta el `return`.';
  else if (junto(una).toLowerCase() === junto(otra).toLowerCase()) texto = 'Solo cambian las mayúsculas y minúsculas.';
  else if (junto(una).replace(/\s/g, '') === junto(otra).replace(/\s/g, '')) texto = 'Solo cambian los espacios o los saltos de línea.';
  else if (una.length < otra.length && una.every((l, i) => l === otra[i])) texto = 'Vas bien: faltan líneas al final.';
  else if (una.length > otra.length && otra.every((l, i) => l === una[i])) texto = 'Sobran líneas al final.';
  return texto && h('p.consejo', null, enLinea(texto));
}
