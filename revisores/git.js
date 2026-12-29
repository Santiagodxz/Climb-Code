// Revisa las lecciones de Git. Además anota todo lo que se escribió en la terminal de
// práctica y lo que respondió, para que verificar.py lo repita en el Git de verdad.
import { exigir, informe, ordenes, cargarCurso, revisarOpciones } from '/revisores/comun.js';
import { leerBloques, leerTerminal } from '/js/bloques.js';
import { revisar, revisarTodas } from '/motor/git/condiciones.js';
import { enAcciones, enTexto, hacer, preparado } from '/motor/git/guion.js';
import { calificar, crearSesion, logra } from '/motor/git/motor.js';
import { Mundo } from '/motor/git/mundo.js';

/** Hace una acción y anota lo que pasó. */
export function anotada(mundo, accion) {
  const enviados = (mundo.enviados ??= new Set());
  const r = hacer(mundo, accion);
  const nota = {
    accion, salida: enTexto(r.partes), codigo: r.codigo, ahora: mundo.ahora, aviso: r.nota ?? null,
    aparte: Boolean(mundo.aparte || r.nota), quien: mundo.persona.id,
  };
  if (r.escena) {
    nota.escena = true;
    if (accion.github) {
      const nuevos = [];
      for (const s of mundo.sitios.values()) for (const [h, o] of s.repo.almacen.objetos) if (!enviados.has(h)) { enviados.add(h); nuevos.push(o); }
      nota.github = { objetos: nuevos, sitios: Object.fromEntries([...mundo.sitios].map(([n, s]) => [n, { cabeza: s.repo.cabeza.rama, refs: Object.fromEntries(s.repo.refs) }])) };
    }
  }
  return nota;
}

/** Cómo quedó todo: ramas, lo preparado y los archivos de cada repositorio. */
export function comoQuedo(mundo) {
  const de = (repo) => ({
    refs: { ...Object.fromEntries(repo.refs), ...(repo.guardados.length && { 'refs/stash': repo.guardados[0].hash }) },
    cabeza: repo.rama ?? repo.actual, indice: Object.fromEntries(repo.indice), conflictos: [...repo.conflictos.keys()],
    archivos: Object.fromEntries(repo.enCarpeta().map((r) => [r, repo.leer(r)])),
  });
  return {
    repos: Object.fromEntries([...mundo.repos].map(([ruta, repo]) => [ruta, de(repo)])),
    sitios: Object.fromEntries([...mundo.sitios].map(([n, s]) => [n, { refs: Object.fromEntries(s.repo.refs) }])),
  };
}

export function transcribir(donde, guion, mundo = new Mundo()) {
  const acciones = enAcciones(guion).map((a) => anotada(mundo, a));
  return { donde, acciones, final: comoQuedo(mundo) };
}

/** Lo que muestra una terminal en la lección. Un renglón con `…` reemplaza a los que no hace falta leer. */
export function coincide(escrita, real) {
  const forma = escrita.trimEnd().split('\n').map((l) => l.trimEnd()).map((l) => (l === '…' ? '[\\s\\S]*' : l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('\n');
  return new RegExp(`^${forma}$`).test(real.split('\n').map((l) => l.trimEnd()).join('\n').trimEnd());
}

const guiones = [];

function revisarTeoria(donde, leccion) {
  const mundo = new Mundo();
  const acciones = enAcciones(leccion.antes ?? '').map((a) => anotada(mundo, a));
  for (const [i, a] of acciones.entries()) exigir(!a.aviso, donde, `antes, acción ${i + 1}: ${a.aviso}`);
  for (const b of leerBloques(leccion.teoria)) {
    if (b.guion) informe.cuenta.ejemplos++;
    if (b.tipo === 'terminal') {
      for (const { orden, salida } of b.pasos) {
        const a = anotada(mundo, orden);
        acciones.push(a);
        exigir(!a.aviso, donde, `«${orden}»: ${a.aviso}`);
        exigir(coincide(salida, a.salida), donde, `«${orden}» muestra otra cosa:\n${a.salida}`);
      }
    } else if (b.guion) for (const accion of enAcciones(b.guion)) acciones.push(anotada(mundo, accion));
    else if (b.tipo === 'archivo') exigir((mundo.archivos.get(mundo.completar(b.nombre)) ?? null) === b.contenido, donde, `${b.nombre} no dice eso, sino ${JSON.stringify(mundo.archivos.get(mundo.completar(b.nombre)))}`);
    else if (['mapa', 'zonas'].includes(b.tipo)) exigir(mundo.repoActual() ?? mundo.repos.size, donde, `no hay un repositorio para el bloque ${b.tipo}`);
    else if (b.tipo === 'sitio') exigir(mundo.sitio, donde, 'no hay nada en GitHub para el bloque sitio');
    else exigir(['texto', 'codigo', 'salida'].includes(b.tipo), donde, `bloque desconocido «${b.tipo}»`);
  }
  // Los códigos de commits que nombra el texto son los que se ven en los ejemplos.
  const vistos = acciones.map((a) => `${a.accion} ${a.salida}`).join('\n');
  for (const [codigo] of leccion.teoria.matchAll(/\b(?=[0-9a-f]*\d)(?=\d*[a-f])[0-9a-f]{7}\b/g)) exigir(vistos.includes(codigo), donde, `el texto nombra el commit ${codigo}, que no existe`);
  guiones.push({ donde, acciones, final: comoQuedo(mundo) });
}

const sinMarcas = (opcion) => opcion.replace(/^`([\s\S]*)`$/, '$1');

/** Si una pregunta muestra una terminal, lo que se ve es verdad. Responde cómo queda todo y lo último que salió. */
function revisarCodigo(donde, p) {
  const mundo = preparado(p.antes);
  let ultima = '';
  for (const [i, { orden, salida }] of leerTerminal(p.codigo).entries()) {
    const r = hacer(mundo, orden);
    ultima = enTexto(r.partes);
    exigir(!r.nota, donde, `«${orden}»: ${r.nota}`);
    exigir(!salida || coincide(salida, ultima), donde, `«${orden}», la orden ${i + 1}, muestra otra cosa:\n${ultima}`);
  }
  guiones.push(transcribir(donde, `${p.antes ?? ''}\n${leerTerminal(p.codigo).map((x) => x.orden).join('\n')}`));
  return { mundo, ultima };
}

function revisarPregunta(donde, p) {
  informe.cuenta.preguntas++;
  exigir(p.explica, donde, 'falta la explicación');
  const visto = p.codigo?.startsWith('$ ') ? revisarCodigo(donde, p) : null;
  if (p.tipo === 'opcion') {
    revisarOpciones(donde, p);
    if (p.comprobar) exigir(coincide(p.opciones[p.correcta], visto.ultima), donde, `la correcta no es lo que muestra: ${JSON.stringify(visto.ultima)}`);
    if (p.logra) {
      p.opciones.forEach((opcion, i) => {
        const r = logra(p.antes, sinMarcas(opcion), p.logra);
        exigir(r.ok === (i === p.correcta), donde, i === p.correcta ? `la correcta no lo logra: ${r.ahora}` : `también lo logra ${opcion}`);
      });
      guiones.push(transcribir(donde, `${p.antes ?? ''}\n${sinMarcas(p.opciones[p.correcta])}`));
    }
  } else if (p.tipo === 'escribe') {
    exigir(!p.respuesta.includes('\n'), donde, 'la respuesta tiene varias líneas y la casilla solo admite una');
    if (p.mide === 'orden') {
      const r = logra(p.antes, p.respuesta, p.logra);
      exigir(r.ok, donde, `la respuesta no lo logra: ${r.ahora}`);
      exigir(/^la salida/m.test(p.logra) || !revisarTodas(preparado(p.antes), p.logra).ok, donde, 'ya está logrado antes de responder');
      guiones.push(transcribir(donde, `${p.antes ?? ''}\n${p.respuesta}`));
    } else exigir(visto.ultima.trim() === p.respuesta, donde, `la respuesta no es lo que muestra: ${JSON.stringify(visto.ultima)}`);
  } else if (p.tipo === 'ordena') {
    exigir(new Set(p.lineas).size === p.lineas.length, donde, 'líneas repetidas');
    const sirve = (lineas) => {
      const mundo = preparado(p.antes);
      return lineas.every((l) => { const r = hacer(mundo, l); return !r.codigo && !r.nota; }) && revisarTodas(mundo, p.logra).ok;
    };
    exigir(sirve(p.lineas), donde, 'el orden correcto no lo logra');
    const otro = [...ordenes(p.lineas)].find((o) => o.join('\n') !== p.lineas.join('\n') && sirve(o));
    exigir(!otro, donde, `otro orden también lo logra:\n${otro?.join('\n')}`);
    guiones.push(transcribir(donde, `${p.antes ?? ''}\n${p.lineas.join('\n')}`));
  } else exigir(false, donde, `tipo de pregunta desconocido: ${p.tipo}`);
}

function revisarReto(donde, reto) {
  informe.cuenta.pruebas += reto.pruebas.length;
  exigir(reto.pruebas.length && reto.pistas.length, donde, 'faltan pruebas o pistas');
  const alEmpezar = calificar(preparado(reto.antes), reto);
  exigir(!alEmpezar.ok, donde, 'ya está superado antes de empezar');
  const sesion = crearSesion(reto, enAcciones(reto.solucion));
  for (const [accion, r] of sesion.respuestas) exigir(!r.nota || r.codigo, donde, `«${accion.github ?? accion}»: ${r.nota}`);
  for (const p of calificar(sesion.mundo, reto).pruebas) exigir(p.ok, donde, `la solución no pasa «${p.texto}»: ${p.ahora}`);
  for (const s of reto.sucesos ?? []) for (const f of s.cuando.trim().split('\n')) exigir(revisar(sesion.mundo, f), donde, 'el suceso no se entiende');
  // Lo que hacen las demás personas ocurre en medio de la solución, y así se repite también en Git.
  guiones.push(transcribirSesion(donde, reto));
}

/** Como `transcribir`, con los sucesos del reto en el momento en que ocurren. */
function transcribirSesion(donde, { antes, solucion, sucesos = [] }) {
  const mundo = new Mundo();
  const acciones = enAcciones(antes ?? '').map((a) => anotada(mundo, a));
  const pendientes = [...sucesos];
  for (const accion of enAcciones(solucion)) {
    acciones.push(anotada(mundo, accion));
    while (pendientes.length && revisarTodas(mundo, pendientes[0].cuando).ok) {
      const { persona, sitio } = mundo;
      for (const a of enAcciones(pendientes.shift().hace)) acciones.push(anotada(mundo, a));
      if (mundo.persona !== persona) acciones.push(anotada(mundo, `soy ${persona.nombre.split(' ')[0]}`));
      mundo.sitio = sitio;
    }
  }
  return { donde, acciones, final: comoQuedo(mundo) };
}

/** Revisa los capítulos que elija `toca` y responde lo que hay que comparar con el Git de verdad. */
export async function revisarGit(toca = () => true) {
  const { capitulos } = await cargarCurso('git');
  const intentar = (donde, hacerlo) => { try { hacerlo(); } catch (e) { informe.fallos.push(`${donde}: ${e.stack ?? e}`); } };
  for (const capitulo of capitulos.filter((_, i) => toca(i))) {
    for (const leccion of capitulo.lecciones) {
      informe.cuenta.lecciones++;
      const donde = `${capitulo.id}/${leccion.id}`;
      intentar(donde, () => revisarTeoria(donde, leccion));
      leccion.preguntas.forEach((p, i) => intentar(`${donde} pregunta ${i + 1}`, () => revisarPregunta(`${donde} pregunta ${i + 1}`, p)));
      informe.cuenta.retos++;
      intentar(`${donde} reto`, () => revisarReto(`${donde} reto`, leccion.reto));
      if (!leccion.extra) continue;
      informe.cuenta.extras++;
      intentar(`${donde} extra`, () => revisarReto(`${donde} extra`, leccion.extra));
    }
  }
  return guiones;
}
