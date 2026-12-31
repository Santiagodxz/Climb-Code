// Lo abre verificar.py en varios navegadores sin ventana, y a cada uno le dice
// qué parte del trabajo le toca. Al terminar, cada uno envía lo que encontró.
import { informe } from './comun.js';
import { revisarAlgoritmia } from './algoritmia.js';
import { revisarGit } from './git.js';
import { revisarHtml } from './html.js';
import { revisarTodo } from './javascript.js';
import { revisarReact } from './react.js';

const enHilo = (archivo) => new Promise((resolver, rechazar) => {
  const hilo = new Worker(`/revisores/${archivo}`, { type: 'module' });
  hilo.onmessage = ({ data }) => resolver(data);
  hilo.onerror = (e) => rechazar(new Error(`${archivo}, línea ${e.lineno}: ${e.message}`));
});

const [parte, numero, de] = new URLSearchParams(location.search).get('parte').split('-');
const leToca = (_, i) => i % Number(de) === Number(numero);
const PARTES = {
  hilos: () => Promise.all(['sql.js', 'javascript.js', 'typescript.js'].map(enHilo)),
  // Las páginas necesitan un documento. Estas anotan en el informe compartido.
  paginas: () => revisarTodo().then(() => [informe]),
  // Además de lo que encontró, envía todo lo que se escribió en la terminal.
  git: () => revisarGit().then((guiones) => [{ ...informe, guiones }]),
  html: () => revisarHtml(leToca).then(() => [informe]),
  react: () => revisarReact(leToca).then(() => [informe]),
  algoritmia: () => revisarAlgoritmia().then(() => [informe]),
};
const informes = await PARTES[parte]();
const cuenta = {};
for (const i of informes) for (const [que, n] of Object.entries(i.cuenta)) cuenta[que] = (cuenta[que] ?? 0) + n;
await fetch('/informe', { method: 'POST', body: JSON.stringify({ fallos: informes.flatMap((i) => i.fallos), cuenta, guiones: informes.flatMap((i) => i.guiones ?? []) }) });
