// Lee el texto de una lección, sin dibujarlo: lo usan la página y los revisores.

const EJECUTABLES = ['python', 'javascript', 'sql', 'typescript'];
const DE_PAGINA = { html: 'html', css: 'css', javascript: 'js' };

const DE_GIT = {
  terminal(contenido) {
    const pasos = leerTerminal(contenido);
    return { pasos, guion: pasos.map((p) => `${p.orden}\n`).join('') };
  },
  edita: (contenido, nombre) => ({ guion: `edita ${nombre} <<FIN\n${contenido}FIN\n` }),
  github: (contenido) => {
    const frases = contenido.trim().split('\n').map((l) => l.match(/^(?:(\p{Lu}\p{L}+): )?(.+)$/u)).map(([, quien, frase]) => ({ quien, frase }));
    return { frases, guion: frases.map((f) => `En GitHub${f.quien ? `, ${f.quien}` : ''}: ${f.frase}\n`).join('') };
  },
  escena: (contenido) => ({ guion: contenido }),
  mapa: () => ({}),
  zonas: () => ({}),
  sitio: () => ({}),
};

/** Lo escrito en una terminal: cada orden empieza con `$ ` y lo demás es su respuesta. Con `> ` sigue la orden de arriba. */
export function leerTerminal(contenido) {
  const pasos = [];
  for (const linea of contenido.replace(/\n$/, '').split('\n')) {
    const ultimo = pasos.at(-1);
    if (linea.startsWith('$ ')) pasos.push({ orden: linea.slice(2), salida: '' });
    else if (ultimo && linea.startsWith('> ') && !ultimo.salida) ultimo.orden += `\n${linea.slice(2)}`;
    else if (ultimo) ultimo.salida += `${linea}\n`;
  }
  return pasos;
}

const sinUltimoSalto = (texto) => texto.replace(/\n$/, '');

/**
 * Separa el texto en bloques, según su `tipo`:
 * - texto: párrafos, títulos y listas.
 * - programa: un ejemplo con lo que recibe y muestra (null si no se dice), los
 *   archivos que encuentra y los que deja. En SQL muestra tablas, una por cada
 *   consulta. `marca` es lo escrito junto al lenguaje.
 * - pagina: bloques html, css y javascript seguidos de uno `pagina`. Trae todas
 *   sus partes, cuáles se muestran y los pasos que la comprueban. El HTML y el
 *   CSS que falten son los de la página anterior.
 * - codigo: HTML o CSS suelto, que solo se lee.
 * - tablas: los nombres de las que se dibujan, uno por línea.
 * - terminal: órdenes de Git con su respuesta, en `pasos`. Junto con `edita` (un archivo
 *   que se cambia), `github` (algo que se hace en esa página) y `escena` (quién está y
 *   cuánto tiempo pasa) cuenta una historia seguida: `guion` es lo que hace cada bloque y
 *   `antes`, todo lo que ya pasó. `mapa`, `zonas` y `sitio` dibujan cómo está todo ahí.
 * - archivo, queda, salida, tabla y error: tal como están escritos.
 */
export function leerBloques(texto) {
  const partes = texto.trim().split(/^```(\w+)(?: ([\w.-]+))?\n([\s\S]*?)^```$/m);
  const bloques = [];
  const archivos = {}; // los que ya se mostraron sirven para todos los ejemplos que siguen
  let pagina = { html: '', css: '', js: '' };
  let antes = ''; // lo que ha pasado en la historia de Git
  for (let i = 0; i < partes.length; i += 4) {
    if (partes[i].trim()) bloques.push({ tipo: 'texto', texto: partes[i] });
    if (i + 1 >= partes.length) break;
    const [lenguaje, marca, contenido] = partes.slice(i + 1, i + 4);
    const codigo = sinUltimoSalto(contenido);
    const suya = paginaDesde(partes, i);
    if (suya) {
      pagina = { ...pagina, js: '', ...suya.partes };
      bloques.push({ tipo: 'pagina', pagina, mostradas: Object.keys(suya.partes), pasos: suya.pasos, archivos: { ...archivos } });
      i = suya.fin;
    } else if (EJECUTABLES.includes(lenguaje)) {
      // Un ejemplo, los datos que recibe y la salida que le siguen forman un solo bloque.
      const siguiente = (tipo) => {
        if (partes[i + 5] !== tipo || partes[i + 4].trim()) return null;
        i += 4;
        return sinUltimoSalto(partes[i + 3]);
      };
      const entrada = siguiente('entrada');
      const muestra = siguiente('salida');
      const quedan = {};
      for (let q; (q = siguiente('queda')) !== null;) quedan[partes[i + 2]] = q;
      const tablas = [];
      for (let t; (t = siguiente('tabla')) !== null;) tablas.push(t);
      bloques.push({ tipo: 'programa', codigo, lenguaje, marca, entrada, muestra, quedan, tablas, archivos: { ...archivos } });
    } else if (lenguaje in DE_PAGINA) bloques.push({ tipo: 'codigo', codigo, lenguaje });
    else if (lenguaje in DE_GIT) {
      const bloque = { tipo: lenguaje, nombre: marca, contenido, antes, ...DE_GIT[lenguaje](contenido, marca) };
      antes += bloque.guion ?? '';
      bloques.push(bloque);
    }
    else {
      if (lenguaje === 'archivo') archivos[marca] = contenido;
      bloques.push({ tipo: lenguaje, nombre: marca, contenido });
    }
  }
  return bloques;
}

/** Los bloques html, css y javascript que empiezan aquí, si terminan en uno `pagina`. */
function paginaDesde(texto, i) {
  const partes = {};
  for (; texto[i + 1] in DE_PAGINA; i += 4) {
    partes[DE_PAGINA[texto[i + 1]]] = sinUltimoSalto(texto[i + 3]);
    if (texto[i + 4].trim()) return null;
  }
  return texto[i + 1] === 'pagina' ? { partes, pasos: texto[i + 3], fin: i } : null;
}
