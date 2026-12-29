// Lo abre verificar.py en un navegador sin ventana. Reparte el trabajo entre
// los revisores y le envía lo que encontraron.
import { revisarTodo } from './javascript.js';

const enHilo = (archivo) => new Promise((resolver, rechazar) => {
  const hilo = new Worker(`/revisores/${archivo}`, { type: 'module' });
  hilo.onmessage = ({ data }) => resolver(data);
  hilo.onerror = (e) => rechazar(new Error(`${archivo}, línea ${e.lineno}: ${e.message}`));
});

const informes = await Promise.all([enHilo('sql.js'), enHilo('javascript.js'), enHilo('typescript.js'), revisarTodo()]);
const cuenta = {};
for (const i of informes) for (const [que, n] of Object.entries(i.cuenta)) cuenta[que] = (cuenta[que] ?? 0) + n;
await fetch('/informe', { method: 'POST', body: JSON.stringify({ fallos: informes.flatMap((i) => i.fallos), cuenta }) });
