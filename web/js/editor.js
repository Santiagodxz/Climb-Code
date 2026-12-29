// Editor de código. Usa CodeMirror y, si no cargó, un cuadro de texto simple.
import { h, MODOS } from './formato.js';
import { acompanar } from './tipos.js';

export function crearEditor({ valor, lenguaje, etiqueta, soloLectura = false, alCambiar, alEnviar, alSalir }) {
  const caja = h('div.editor');
  if (!window.CodeMirror) return editorSimple(caja, { valor, etiqueta, soloLectura, alCambiar, alEnviar });

  const cm = window.CodeMirror(caja, {
    value: valor,
    mode: MODOS[lenguaje] ?? lenguaje,
    theme: 'climbcode',
    readOnly: soloLectura,
    lineNumbers: true,
    indentUnit: lenguaje === 'python' ? 4 : 2,
    matchBrackets: true,
    autoCloseBrackets: true,
    lineWrapping: true,
    viewportMargin: Infinity,
    screenReaderLabel: etiqueta,
    extraKeys: {
      Tab: (c) => c.execCommand(c.somethingSelected() ? 'indentMore' : 'insertSoftTab'),
      'Shift-Tab': 'indentLess',
      'Ctrl-Enter': () => alEnviar?.(),
      'Cmd-Enter': () => alEnviar?.(),
      'Ctrl-/': 'toggleComment',
      'Cmd-/': 'toggleComment',
      // Tab escribe espacios, así que Esc es la salida para quien usa teclado.
      Esc: (c) => (alSalir ? alSalir() : c.getInputField().blur()),
    },
  });
  let marcada = null;
  const desmarcar = () => {
    if (marcada) cm.removeLineClass(marcada, 'background', 'linea-con-error');
    marcada = null;
  };
  cm.on('change', () => { desmarcar(); alCambiar?.(cm.getValue()); });
  // CodeMirror mide el texto al mostrarse; aquí todavía no está en la página.
  requestAnimationFrame(() => cm.refresh());
  document.fonts?.ready.then(() => cm.refresh());
  if (lenguaje === 'typescript') acompanar(cm, caja);

  return {
    caja,
    leer: () => cm.getValue(),
    poner: (texto) => cm.setValue(texto),
    enfocar: () => cm.focus(),
    /** Hay que llamarlo si el editor estaba oculto: CodeMirror no puede medir lo que no se ve. */
    refrescar: () => cm.refresh(),
    marcarLinea(n) {
      desmarcar();
      if (n && n <= cm.lineCount()) marcada = cm.addLineClass(n - 1, 'background', 'linea-con-error');
    },
  };
}

function editorSimple(caja, { valor, etiqueta, soloLectura, alCambiar, alEnviar }) {
  const area = h('textarea.editor-simple', {
    'aria-label': etiqueta, spellcheck: 'false', autocapitalize: 'off', rows: '14', readonly: soloLectura,
    oninput: () => alCambiar?.(area.value),
    onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); alEnviar?.(); } },
  });
  area.value = valor;
  caja.append(area);
  return {
    caja,
    leer: () => area.value,
    poner: (texto) => { area.value = texto; alCambiar?.(texto); },
    enfocar: () => area.focus(),
    refrescar() {},
    marcarLinea() {},
  };
}
