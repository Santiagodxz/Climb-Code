// Lo que comparten los motores que corren en JavaScript: el de JavaScript, el de páginas y el de SQL.

/** Una condición de un reto, escrita como código. `nombres` son las ayudas que puede usar. */
export function cumple(revision, nombres) {
  try {
    return Boolean(new Function(...Object.keys(nombres), `return (${revision.codigo});`)(...Object.values(nombres)));
  } catch {
    return false;
  }
}

/** El nombre conocido más cercano, o null si ninguno se parece. */
export function parecido(nombre, conocidos) {
  const igual = conocidos.find((c) => c !== nombre && c.toLowerCase() === nombre.toLowerCase());
  if (igual) return igual;
  const maximo = nombre.length < 4 ? 1 : 2;
  let mejor = null;
  let menor = maximo + 1;
  for (const c of conocidos) {
    if (c === nombre || c.length < 3 || Math.abs(c.length - nombre.length) > maximo) continue;
    const d = distancia(nombre, c);
    if (d < menor) { mejor = c; menor = d; }
  }
  return mejor;
}

/** Cuántas letras hay que cambiar, poner, quitar o intercambiar para ir de una palabra a otra. */
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
