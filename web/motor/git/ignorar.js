// Las reglas de los archivos .gitignore.

/** `archivos` es una lista de [ruta del .gitignore, texto]. */
export function leerReglas(archivos) {
  return archivos.flatMap(([donde, texto]) => texto.split('\n').flatMap((linea, i) => {
    let patron = linea.replace(/\r$/, '').replace(/(?<!\\)\s+$/, '');
    if (!patron || patron.startsWith('#')) return [];
    const original = patron;
    const excepto = patron.startsWith('!');
    if (excepto) patron = patron.slice(1);
    const soloCarpetas = patron.endsWith('/');
    if (soloCarpetas) patron = patron.slice(0, -1);
    const fijo = patron.includes('/'); // con una barra, se cuenta desde donde está el .gitignore
    const carpeta = donde.slice(0, -'.gitignore'.length);
    return [{ donde, linea: i + 1, original, excepto, soloCarpetas, fijo, carpeta, forma: comoExpresion(patron.replace(/^\//, '')) }];
  }));
}

export function comoExpresion(patron) {
  let sale = '';
  for (let i = 0; i < patron.length; i++) {
    const c = patron[i];
    if (c === '*' && patron[i + 1] === '*') {
      if (patron[i + 2] === '/') { sale += '(?:.*/)?'; i += 2; } else { sale += '.*'; i++; }
    } else if (c === '*') sale += '[^/]*';
    else if (c === '?') sale += '[^/]';
    else if (c === '[' && patron.indexOf(']', i + 2) > 0) {
      const fin = patron.indexOf(']', i + 2);
      sale += `[${patron.slice(i + 1, fin).replace(/^!/, '^')}]`;
      i = fin;
    } else sale += c.replace(/[.+^${}()|\\[\]]/, '\\$&');
  }
  return new RegExp(`^${sale}$`, 'u');
}

/** La regla que ignora un archivo, o null. Gana la última que lo nombra. */
export function ignorado(ruta, reglas) {
  const partes = ruta.split('/');
  // Si una carpeta está ignorada, lo de adentro también, aunque una regla lo exceptúe.
  for (let i = 1; i <= partes.length; i++) {
    const esta = partes.slice(0, i).join('/');
    const regla = reglas.findLast((r) => {
      if ((r.soloCarpetas && i === partes.length) || !esta.startsWith(r.carpeta)) return false;
      return r.forma.test(r.fijo ? esta.slice(r.carpeta.length) : partes[i - 1]);
    });
    if (regla && !regla.excepto) return regla;
  }
  return null;
}
