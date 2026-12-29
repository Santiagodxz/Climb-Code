// El Git de práctica, visto desde la página: una sesión de terminal, los retos y las preguntas.
import { enFrases, revisarTodas } from './condiciones.js';
import { explicar } from './explicar.js';
import { NoSePuede } from './github.js';
import { enAcciones, enTexto, hacer, preparado } from './guion.js';

export { enAcciones, enTexto, hacer, preparado } from './guion.js';
export { revisar, revisarTodas } from './condiciones.js';
export { NOMBRES, VERSION } from './git.js';
export { verPull } from './github.js';
export { cambiosEntre, parche } from './mostrar.js';

/**
 * Lo que hace una persona desde que empieza un reto. Cada acción es un texto (una
 * orden), `{ archivo, texto }` (algo que guardó en el editor) o `{ github }` (algo
 * que hizo en la página de GitHub). Repetirlas en orden deja todo igual, y por eso
 * basta con guardar la lista. `sucesos` son cosas que hacen otras personas cuando
 * pasa algo: [{ cuando, hace, dice }].
 */
export function crearSesion({ antes = '', sucesos = [] } = {}, acciones = []) {
  let mundo;
  let hechas;
  let pendientes;
  const reiniciar = () => { mundo = preparado(antes); hechas = []; pendientes = [...sucesos]; };

  /** Lo que hacen las demás personas, si ya pasó lo que esperaban. */
  function reaccionar() {
    const avisos = [];
    while (pendientes.length && revisarTodas(mundo, pendientes[0].cuando).ok) {
      const { hace, dice } = pendientes.shift();
      const { persona, sitio, usadas, respuesta } = mundo;
      for (const a of enAcciones(hace)) hacer(mundo, a);
      mundo.ser(persona.id);
      Object.assign(mundo, { sitio, usadas, respuesta });
      avisos.push(dice);
    }
    return avisos;
  }

  function actuar(accion) {
    let r;
    try { r = hacer(mundo, accion); } catch (e) {
      if (!(e instanceof NoSePuede)) throw e;
      r = { partes: [], codigo: 1, nota: e.message };
    }
    const { abrir, limpiar } = mundo;
    hechas.push(accion);
    return { ...r, nota: r.nota ?? explicar(enTexto(r.partes), r.codigo), abrir, limpiar, avisos: reaccionar() };
  }

  reiniciar();
  const respuestas = [];
  for (const a of acciones) respuestas.push([a, actuar(a)]);
  return {
    get mundo() { return mundo; },
    get acciones() { return hechas; },
    respuestas,
    actuar,
    reiniciar,
  };
}

/** Revisa un reto. `pruebas` son [{ texto, si }], y cada `si` tiene una condición por línea. */
export function calificar(mundo, { pruebas }) {
  const vistas = pruebas.map(({ texto, si }) => ({ texto, ...revisarTodas(mundo, si) }));
  return { ok: vistas.every((v) => v.ok), pruebas: vistas };
}

/** Deja un mundo como queda después de `antes` y de unas acciones más. */
export function despuesDe(antes, acciones = []) {
  const { mundo, respuestas } = crearSesion({ antes }, acciones);
  return { mundo, respuestas };
}

const DE_LA_SALIDA = /^la salida es la de "(.+)"$/;

/** ¿Una orden logra lo que pide una pregunta? Si Git la rechaza, no. También se le puede pedir que muestre lo mismo que otra. */
export function logra(antes, orden, condiciones) {
  const { mundo, respuestas } = despuesDe(antes, enAcciones(orden));
  const [, ultima] = respuestas.at(-1) ?? [null, { codigo: 1 }];
  if (ultima.codigo && !enFrases(condiciones).some((f) => /conflicto|curso/.test(f))) return { ok: false, ahora: ultima.nota ?? 'Git no la acepta.' };
  if (ultima.codigo === 0 && ultima.nota) return { ok: false, ahora: ultima.nota };
  const frases = enFrases(condiciones);
  for (const [, otra] of frases.map((f) => f.match(DE_LA_SALIDA)).filter(Boolean)) {
    if (enTexto(ultima.partes) !== enTexto(hacer(preparado(antes), otra).partes)) return { ok: false, ahora: 'Muestra otra cosa.' };
  }
  return revisarTodas(mundo, frases.filter((f) => !DE_LA_SALIDA.test(f)).join('\n'));
}
