// Editor de código. Usa CodeMirror y, si no cargó, un cuadro de texto simple.
import { h } from './formato.js';

const SANGRIA = { python: 4, javascript: 2 };

export function crearEditor({ valor, lenguaje, etiqueta, alCambiar, alEnviar, alSalir }) {
  const caja = h('div.editor');
  if (!window.CodeMirror) return editorSimple(caja, { valor, etiqueta, alCambiar, alEnviar });

  const cm = window.CodeMirror(caja, {
    value: valor,
    mode: lenguaje,
    theme: 'climbcode',
    lineNumbers: true,
    indentUnit: SANGRIA[lenguaje],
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

  return {
    caja,
    leer: () => cm.getValue(),
    poner: (texto) => cm.setValue(texto),
    enfocar: () => cm.focus(),
    marcarLinea(n) {
      desmarcar();
      if (n && n <= cm.lineCount()) marcada = cm.addLineClass(n - 1, 'background', 'linea-con-error');
    },
  };
}

function editorSimple(caja, { valor, etiqueta, alCambiar, alEnviar }) {
  const area = h('textarea.editor-simple', {
    'aria-label': etiqueta, spellcheck: 'false', autocapitalize: 'off', rows: '14',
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
    marcarLinea() {},
  };
}
