// Lo que TypeScript va diciendo mientras se escribe: subraya los errores y
// cuenta qué sabe del nombre donde está el cursor.
import { h, enLinea, plural, codigoPintado } from './formato.js';
import { motorDe } from './ejecutor.js';

/** Llama a `f` cuando pasa un momento sin que la vuelvan a pedir. */
function alParar(f, espera) {
  let cita;
  return () => { clearTimeout(cita); cita = setTimeout(f, espera); };
}

export function acompanar(cm, caja) {
  const motor = motorDe('typescript');
  const pie = h('div.tipos', { hidden: true });
  caja.append(pie);
  let errores = null; // null: todavía no se ha revisado este código
  let nombre = null;
  let marcas = [];

  const donde = () => cm.indexFromPos(cm.getCursor());

  function pintar() {
    const aqui = donde();
    const renglon = cm.getCursor().line + 1;
    const suyo = cm.hasFocus() && errores?.find((e) => (e.desde <= aqui && aqui <= e.hasta) || e.linea === renglon);
    pie.hidden = !errores;
    if (!errores) return;
    pie.classList.toggle('mal', errores.length > 0);
    if (suyo) pie.replaceChildren(h('p', null, enLinea(suyo.explicacion)));
    else if (nombre && cm.hasFocus()) pie.replaceChildren(codigoPintado(nombre.texto, 'typescript'));
    else if (errores.length) pie.replaceChildren(h('p', null, `${plural(errores.length, 'error', 'errores')} antes de ejecutar. Pon el cursor en lo subrayado.`));
    else pie.replaceChildren(h('p', null, 'Los tipos encajan. Pon el cursor sobre un nombre para ver el suyo.'));
  }

  function subrayar() {
    marcas.forEach((m) => m.clear());
    marcas = errores.map(({ desde, hasta, explicacion }) =>
      cm.markText(cm.posFromIndex(desde), cm.posFromIndex(Math.max(hasta, desde + 1)), { className: 'subrayado', title: explicacion.replace(/`/g, '') }));
  }

  // Si el código cambió mientras se revisaba, la respuesta ya no sirve: viene otra en camino.
  async function preguntar(tarea) {
    const codigo = cm.getValue();
    try {
      const respuesta = await tarea(codigo);
      return codigo === cm.getValue() && caja.isConnected ? { respuesta } : null;
    } catch {
      return null; // sin conexión: al ejecutar se dirá
    }
  }

  async function revisar() {
    const r = await preguntar((codigo) => motor.revisar(codigo));
    if (!r) return;
    errores = r.respuesta;
    subrayar();
    pintar();
  }

  async function mirarNombre() {
    const r = await preguntar((codigo) => motor.nombreEn(codigo, donde()));
    if (!r) return;
    nombre = r.respuesta;
    pintar();
  }

  const luegoRevisar = alParar(revisar, 450);
  const luegoMirar = alParar(mirarNombre, 120);
  cm.on('change', () => { nombre = null; luegoRevisar(); });
  cm.on('cursorActivity', luegoMirar);
  cm.on('focus', luegoMirar);
  cm.on('blur', pintar);
  luegoRevisar();
}
