// Progreso de la persona. Vive en el almacenamiento local del navegador.
const CLAVE = 'climbcode:v1';
const CLAVE_ANTERIOR = 'vereda:v1'; // la aplicación se llamó Vereda al principio

export const PISOS = [
  { nombre: 'Valle', desde: 0 },
  { nombre: 'Ladera', desde: 150 },
  { nombre: 'Bosque de niebla', desde: 600 },
  { nombre: 'Subpáramo', desde: 1200 },
  { nombre: 'Páramo', desde: 1900 },
  { nombre: 'Nevado', desde: 2600 },
  { nombre: 'Glaciar', desde: 3300 },
  { nombre: 'Arista', desde: 4000 },
  { nombre: 'Antecima', desde: 4700 },
  { nombre: 'Cumbre', desde: 5400 },
];

export const VALOR = { reto: 30, extra: 40, pista: 5, minimo: 15, conSolucion: 10, cuestionario: 10, sinFallos: 5, repaso: 2, mision: 10 };

const MISIONES = [
  { id: 'reto', texto: 'Supera un reto', dato: 'retos', meta: 1 },
  { id: 'preguntas', texto: 'Acierta 5 preguntas', dato: 'preguntas', meta: 5 },
  { id: 'directo', texto: 'Supera un reto al primer intento y sin pistas', dato: 'directos', meta: 1 },
];

// Días de espera antes de volver a preguntar, según cuántas veces seguidas se acertó.
const ESPERAS = [0, 2, 5, 12, 30];

const vacio = () => ({
  version: 1,
  metros: 0,
  lecciones: {},
  dias: {},
  repaso: {},
  ajustes: { libre: false, tema: null, curso: null },
});

let datos = leer();
let sePuedeGuardar = true;

function leer() {
  let texto = null;
  try { texto = localStorage.getItem(CLAVE) ?? localStorage.getItem(CLAVE_ANTERIOR); } catch { /* almacenamiento bloqueado */ }
  if (texto === null) return vacio();
  let guardado = null;
  try { guardado = JSON.parse(texto); } catch { /* no es JSON: se trata como dañado */ }
  if (esValido(guardado)) return completar(guardado);
  // No se pudo entender: se aparta una copia antes de empezar de cero.
  try { localStorage.setItem(`${CLAVE}:ilegible`, texto); } catch { /* sin espacio para la copia */ }
  return vacio();
}

function completar(d) {
  return { ...vacio(), ...d, ajustes: { ...vacio().ajustes, ...d.ajustes } };
}

function esValido(d) {
  const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  return esObjeto(d) && d.version === 1 && Number.isFinite(d.metros)
    && [d.lecciones, d.dias, d.repaso].every(esObjeto);
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
    sePuedeGuardar = true;
  } catch {
    if (sePuedeGuardar) avisar('No pude guardar tu progreso: el navegador no deja usar su almacenamiento.');
    sePuedeGuardar = false;
  }
  document.dispatchEvent(new CustomEvent('progreso'));
}

const avisar = (texto) => document.dispatchEvent(new CustomEvent('aviso', { detail: texto }));

// ------------------------------------------------------------------- fechas

function fecha(diasDesdeHoy = 0) {
  const d = new Date();
  d.setDate(d.getDate() + diasDesdeHoy);
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

function hoy() {
  return (datos.dias[fecha()] ??= { retos: 0, preguntas: 0, directos: 0, cumplidas: [] });
}

/** Días seguidos con actividad. Si hoy aún no hay, cuenta hasta ayer. */
export function racha() {
  let dias = 0;
  let i = datos.dias[fecha()] ? 0 : -1;
  while (datos.dias[fecha(i)]) { dias++; i--; }
  return dias;
}

// ------------------------------------------------------------------- altura

export const metros = () => datos.metros;

export function piso(m = datos.metros) {
  const i = PISOS.findLastIndex((p) => m >= p.desde);
  return { ...PISOS[i], numero: i, siguiente: PISOS[i + 1] ?? null };
}

/** Parte de la montaña ya subida, de 0 a 1. Cada piso ocupa el mismo tramo. */
export function ascenso() {
  const { numero, desde, siguiente } = piso();
  if (!siguiente) return 1;
  return (numero + (datos.metros - desde) / (siguiente.desde - desde)) / (PISOS.length - 1);
}

function subir(cantidad) {
  const antes = piso().numero;
  datos.metros += cantidad;
  if (piso().numero > antes) avisar(`Llegaste a un nuevo piso: ${piso().nombre}.`);
}

export function misiones() {
  const d = datos.dias[fecha()] ?? {};
  return MISIONES.map((m) => ({ ...m, lleva: Math.min(d[m.dato] ?? 0, m.meta) }));
}

function revisarMisiones() {
  const d = hoy();
  for (const m of MISIONES) {
    if (d[m.dato] >= m.meta && !d.cumplidas.includes(m.id)) {
      d.cumplidas.push(m.id);
      subir(VALOR.mision);
      avisar(`Misión cumplida: ${m.texto.toLowerCase()}. +${VALOR.mision}\u00a0m`);
    }
  }
}

// ---------------------------------------------------------------- lecciones

const leccion = (id) => (datos.lecciones[id] ??= {});

const retoVacio = { hecho: false, pistas: 0, solucion: false, codigo: null, deNuevo: false };

export const verReto = (id, cual) => ({ ...retoVacio, ...datos.lecciones[id]?.[cual] });

export function cambiarReto(id, cual, cambios) {
  leccion(id)[cual] = { ...verReto(id, cual), ...cambios };
  guardar();
}

export const estaHecha = (id) => verReto(id, 'reto').hecho;
export const cuestionarioHecho = (id) => Boolean(datos.lecciones[id]?.cuestionario);

export function valorReto(id, cual) {
  const r = verReto(id, cual);
  if (r.solucion) return VALOR.conSolucion;
  return Math.max(VALOR[cual] - r.pistas * VALOR.pista, VALOR.minimo);
}

/** Registra un reto superado y devuelve los metros ganados (0 si se repite). */
export function superarReto(id, cual, { directo }) {
  const r = verReto(id, cual);
  const ganados = r.hecho ? 0 : valorReto(id, cual);
  // Repetir un reto cuenta para las misiones solo si se empezó de nuevo.
  if (!r.hecho || r.deNuevo) {
    hoy().retos++;
    if (directo) hoy().directos++;
  }
  leccion(id)[cual] = { ...r, hecho: true, deNuevo: false };
  if (ganados) subir(ganados);
  revisarMisiones();
  guardar();
  return ganados;
}

export function terminarCuestionario(id, sinFallos) {
  const l = leccion(id);
  const ganados = l.cuestionario ? 0 : VALOR.cuestionario + (sinFallos ? VALOR.sinFallos : 0);
  l.cuestionario = true;
  if (ganados) subir(ganados);
  guardar();
  return ganados;
}

// ------------------------------------------------------------------- repaso

/** Anota una respuesta y decide cuándo volver a hacer la pregunta. */
export function anotarRespuesta(clave, acierto, { enRepaso = false } = {}) {
  const antes = datos.repaso[clave] ?? { nivel: 0 };
  const nivel = acierto ? Math.min(antes.nivel + 1, ESPERAS.length - 1) : 0;
  datos.repaso[clave] = { nivel, vence: fecha(ESPERAS[nivel]) };
  const d = hoy();
  if (acierto) {
    d.preguntas++;
    if (enRepaso) subir(VALOR.repaso);
  }
  revisarMisiones();
  guardar();
}

export const pendientesDeRepaso = () =>
  Object.keys(datos.repaso).filter((clave) => datos.repaso[clave].vence <= fecha());

export const preguntasVistas = () => Object.keys(datos.repaso);

// ------------------------------------------------------------------ ajustes

export const ajuste = (nombre) => datos.ajustes[nombre];

export function cambiarAjuste(nombre, valor) {
  datos.ajustes[nombre] = valor;
  guardar();
}

export const exportar = () => JSON.stringify(datos, null, 2);

export function importar(texto) {
  const nuevo = JSON.parse(texto);
  if (!esValido(nuevo)) throw new Error('Formato desconocido');
  datos = completar(nuevo);
  guardar();
}

export function borrarTodo() {
  const { ajustes } = datos;
  datos = { ...vacio(), ajustes };
  guardar();
}

// Si el progreso cambia en otra pestaña, esta se pone al día.
addEventListener('storage', (e) => {
  if (e.key !== CLAVE) return;
  datos = leer();
  document.dispatchEvent(new CustomEvent('progreso'));
});
