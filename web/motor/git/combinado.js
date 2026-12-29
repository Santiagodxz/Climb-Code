// Los cambios de una unión, comparada con sus dos lados a la vez (`diff --cc`).
import { cambios, enLineas } from './diferencias.js';
import { corto } from './repositorio.js';

const CONTEXTO = 3;

/**
 * Cada línea del resultado, con los lados que no la tienen, y antes de ella las que
 * se quitaron: { texto, falta: Set, quitadas: [{ texto, de: Set }] }.
 */
function filasDe(lados, ahora) {
  const filas = [...ahora.map((texto) => ({ texto, falta: new Set(), quitadas: [] })), { texto: null, falta: new Set(), quitadas: [] }];
  lados.forEach((lado, n) => {
    for (const c of cambios(lado, ahora)) {
      for (let j = c.b; j < c.b + c.pone; j++) filas[j].falta.add(n);
      const suyas = lado.slice(c.a, c.a + c.quita);
      filas[c.b].quitadas = juntarQuitadas(filas[c.b].quitadas, suyas, n);
    }
  });
  return filas;
}

/** Las líneas que se quitaron de los dos lados se muestran una sola vez. */
function juntarQuitadas(antes, suyas, n) {
  const igual = (i, j) => antes[i - 1].texto.trimEnd() === suyas[j - 1].trimEnd();
  const largo = Array.from({ length: antes.length + 1 }, () => new Array(suyas.length + 1).fill(0));
  for (let i = 1; i <= antes.length; i++) for (let j = 1; j <= suyas.length; j++) largo[i][j] = igual(i, j) ? largo[i - 1][j - 1] + 1 : Math.max(largo[i][j - 1], largo[i - 1][j]);
  const lista = [];
  let [i, j] = [antes.length, suyas.length];
  while (i || j) {
    if (i && j && igual(i, j)) { lista.unshift({ texto: suyas[j - 1], de: new Set([...antes[i - 1].de, n]) }); i--; j--; } else if (j && (!i || largo[i][j - 1] >= largo[i - 1][j])) lista.unshift({ texto: suyas[--j], de: new Set([n]) });
    else lista.unshift(antes[--i]);
  }
  return lista;
}

const cambia = (f) => f.falta.size > 0 || f.quitadas.length > 0;

/**
 * Marca las líneas que se muestran: los trozos donde el resultado es distinto de
 * los dos lados, con tres líneas antes y tres después.
 */
function marcarLasQueImportan(filas) {
  const total = filas.length;
  const marcas = filas.map(cambia);
  const siguiente = (desde, valor) => { let i = desde; while (i < total && marcas[i] !== valor) i++; return i; };
  // Si la última línea de un trozo solo tiene algo quitado antes, ella ya cuenta como línea de después.
  const recortado = (inicio, fin) => (inicio + 1 <= fin && !filas[fin - 1].falta.size ? fin - 1 : fin);
  for (let i = siguiente(0, true); i < total; i = siguiente(i, true)) {
    let fin = i + 1;
    for (; fin < total; fin++) {
      if (marcas[fin]) continue;
      let hasta = Math.min(recortado(i, fin) + CONTEXTO, total) - 1;
      while (hasta >= fin && !marcas[hasta]) hasta--;
      if (hasta < fin) break;
      fin = hasta;
    }
    const formas = new Set(filas.slice(i, fin).flatMap((f) => [f.falta, ...f.quitadas.map((q) => q.de)]).filter((s) => s.size).map((s) => [...s].sort().join()));
    if (formas.size < 2 && !formas.has('0,1')) marcas.fill(false, i, fin);
    i = fin;
  }
  const sinQuitadas = new Set();
  let i = siguiente(0, true);
  if (i >= total) return null;
  while (i < total) {
    for (let j = Math.max(0, i - CONTEXTO); j < i; j++) { if (!marcas[j]) sinQuitadas.add(j); marcas[j] = true; }
    for (;;) {
      let j = siguiente(i, false);
      if (j >= total) return { marcas, sinQuitadas };
      const k = siguiente(j, true);
      j = recortado(i, j);
      if (k < j + CONTEXTO) { marcas.fill(true, j, k); i = k; continue; }
      marcas.fill(true, j, Math.min(j + CONTEXTO, total));
      i = k;
      break;
    }
  }
  return { marcas, sinQuitadas };
}

/** `resultado` es un código, o null si lo que hay está solo en la carpeta. */
export function combinado(repo, ruta, codigos, texto, resultado = null) {
  const existe = texto !== undefined;
  const ahora = enLineas(texto ?? '');
  const lados = codigos.map((h) => enLineas(repo.almacen.texto(h)));
  const filas = filasDe(lados, ahora);
  const importan = marcarLasQueImportan(filas);
  if (!importan) return [];
  const lineas = [`diff --cc ${ruta}`, `index ${codigos.map((h) => (h ? corto(h) : '0000000')).join(',')}..${resultado ? corto(resultado) : '0000000'}`];
  if (!existe) lineas.push('deleted file mode 100644,100644');
  else if (codigos.every((h) => !h)) lineas.push('new file mode 100644');
  else if (codigos.some((h) => !h)) lineas.push(`mode ${codigos.map((h) => (h ? '100644' : '000000')).join(',')}..100644`);
  lineas.push(codigos.every((h) => !h) ? '--- /dev/null' : `--- a/${ruta}`, existe ? `+++ b/${ruta}` : '+++ /dev/null');
  const trozos = [];
  importan.marcas.forEach((si, i) => { if (si && importan.marcas[i - 1]) trozos.at(-1)[1] = i + 1; else if (si) trozos.push([i, i + 1]); });
  const cuantas = (desde, hasta, n) => filas.slice(desde, hasta).reduce((s, f) => s + (n === 2 ? (f.texto === null ? 0 : 1) : (f.texto !== null && !f.falta.has(n) ? 1 : 0) + f.quitadas.filter((q) => q.de.has(n)).length), 0);
  for (const [a, b] of trozos) {
    const rango = (n) => `${cuantas(0, a, n) + 1},${cuantas(a, b, n)}`;
    lineas.push(`@@@ -${rango(0)} -${rango(1)} +${rango(2)} @@@${titular(filas, a)}`);
    for (let i = a; i < b; i++) {
      const f = filas[i];
      if (!importan.sinQuitadas.has(i)) for (const q of f.quitadas) lineas.push(`${q.de.has(0) ? '-' : ' '}${q.de.has(1) ? '-' : ' '}${q.texto.replace(/\n$/, '')}`);
      if (f.texto !== null) lineas.push(`${f.falta.has(0) ? '+' : ' '}${f.falta.has(1) ? '+' : ' '}${f.texto.replace(/\n$/, '')}`);
    }
  }
  return lineas;
}

/** La última línea de antes que empieza con una letra: ayuda a saber dónde está el trozo. */
function titular(filas, hasta) {
  for (let i = hasta - 1; i >= 0; i--) if (/^[\p{L}_$]/u.test(filas[i].texto)) return ` ${filas[i].texto.slice(0, 40).trimEnd().slice(0, -1)}`; // a Git se le queda la última letra
  return '';
}
