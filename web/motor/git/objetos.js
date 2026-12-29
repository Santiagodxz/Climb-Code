// Lo que Git guarda: textos, carpetas, commits y etiquetas. Cada uno se llama
// según su contenido, con la misma cuenta (SHA-1) que hace Git: por eso aquí
// los códigos de los commits son los mismos que saldrían en un equipo.

const codificador = new TextEncoder();
const enBytes = (texto) => codificador.encode(texto);

function juntar(...trozos) {
  const todo = new Uint8Array(trozos.reduce((n, t) => n + t.length, 0));
  let lugar = 0;
  for (const t of trozos) { todo.set(t, lugar); lugar += t.length; }
  return todo;
}

const girar = (n, veces) => (n << veces) | (n >>> (32 - veces));

function sha1(datos) {
  const largo = datos.length;
  const bloques = new Uint8Array((((largo + 8) >> 6) + 1) * 64);
  bloques.set(datos);
  bloques[largo] = 0x80;
  const vista = new DataView(bloques.buffer);
  vista.setUint32(bloques.length - 4, largo * 8);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Int32Array(80);
  for (let b = 0; b < bloques.length; b += 64) {
    for (let i = 0; i < 80; i++) w[i] = i < 16 ? vista.getInt32(b + i * 4) : girar(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, c, d, e, f] = h;
    for (let i = 0; i < 80; i++) {
      const [mezcla, k] = i < 20 ? [(c & d) | (~c & e), 0x5a827999]
        : i < 40 ? [c ^ d ^ e, 0x6ed9eba1]
          : i < 60 ? [(c & d) | (c & e) | (d & e), 0x8f1bbcdc]
            : [c ^ d ^ e, 0xca62c1d6];
      const nuevo = (girar(a, 5) + mezcla + f + k + w[i]) | 0;
      [a, c, d, e, f] = [nuevo, a, girar(c, 30), d, e];
    }
    [a, c, d, e, f].forEach((n, i) => { h[i] = (h[i] + n) | 0; });
  }
  return h.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

const deHex = (hash) => Uint8Array.from(hash.match(/../g), (par) => parseInt(par, 16));

export const porNombre = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Una persona y su hora, como quedan en un commit. */
const firma = ({ nombre, correo, fecha }) => `${nombre} <${correo}> ${fecha} -0500`;

/** Los objetos de un repositorio. Una vez guardados, no cambian. */
export class Almacen {
  constructor() { this.objetos = new Map(); }

  guardar(tipo, cuerpo, datos) {
    const hash = sha1(juntar(enBytes(`${tipo} ${cuerpo.length}\0`), cuerpo));
    if (!this.objetos.has(hash)) this.objetos.set(hash, { tipo, hash, ...datos });
    return hash;
  }

  leer(hash) { return this.objetos.get(hash); }
  commit(hash) { return this.objetos.get(hash); }
  texto(hash) { return this.objetos.get(hash)?.texto ?? ''; }

  guardarTexto(texto) { return this.guardar('blob', enBytes(texto), { texto }); }

  /** `archivos` es un Map de ruta a código. Las carpetas de adentro se guardan aparte, como hace Git. */
  guardarArbol(archivos) {
    const entradas = new Map();
    for (const [ruta, hash] of archivos) {
      const [primero, ...resto] = ruta.split('/');
      if (!resto.length) entradas.set(primero, hash);
      else {
        if (!(entradas.get(primero) instanceof Map)) entradas.set(primero, new Map());
        entradas.get(primero).set(resto.join('/'), hash);
      }
    }
    const partes = [...entradas].map(([nombre, que]) => (que instanceof Map
      ? { orden: `${nombre}/`, nombre, modo: '40000', hash: this.guardarArbol(que) }
      : { orden: nombre, nombre, modo: '100644', hash: que })).sort((a, b) => porNombre(a.orden, b.orden));
    const cuerpo = juntar(...partes.flatMap((p) => [enBytes(`${p.modo} ${p.nombre}\0`), deHex(p.hash)]));
    return this.guardar('tree', cuerpo, { partes });
  }

  /** Todos los archivos de un árbol: Map de ruta a código. */
  leerArbol(hash, antes = '') {
    const archivos = new Map();
    for (const p of this.leer(hash)?.partes ?? []) {
      if (p.modo === '40000') for (const [ruta, h] of this.leerArbol(p.hash, `${antes}${p.nombre}/`)) archivos.set(ruta, h);
      else archivos.set(antes + p.nombre, p.hash);
    }
    return antes ? archivos : new Map([...archivos].sort(([a], [b]) => porNombre(a, b)));
  }

  archivosDe(commit) { return commit ? this.leerArbol(this.commit(commit).arbol) : new Map(); }

  guardarCommit({ arbol, padres, autor, quien, mensaje }) {
    const texto = `tree ${arbol}\n${padres.map((p) => `parent ${p}\n`).join('')}author ${firma(autor)}\ncommitter ${firma(quien)}\n\n${mensaje}`;
    return this.guardar('commit', enBytes(texto), { arbol, padres, autor, quien, mensaje });
  }

  guardarEtiqueta({ commit, nombre, quien, mensaje }) {
    const texto = `object ${commit}\ntype commit\ntag ${nombre}\ntagger ${firma(quien)}\n\n${mensaje}`;
    return this.guardar('tag', enBytes(texto), { commit, nombre, quien, mensaje });
  }
}

export const titulo = (commit) => commit.mensaje.split('\n\n')[0].replace(/\n/g, ' ').trim();

const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dos = (n) => String(n).padStart(2, '0');

/** Todo ocurre con la hora de Colombia, que no cambia en el año. */
export function fechaLarga(segundos) {
  const d = new Date((segundos - 5 * 3600) * 1000);
  return `${DIAS[d.getUTCDay()]} ${MESES[d.getUTCMonth()]} ${d.getUTCDate()} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())} ${d.getUTCFullYear()} -0500`;
}

export function fechaCorta(segundos, conHora = false) {
  const d = new Date((segundos - 5 * 3600) * 1000);
  const dia = `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
  return conHora ? `${dia} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())} -0500` : dia;
}

/** Hace cuánto pasó algo, como lo dice Git. */
export function haceCuanto(segundos, ahora) {
  const s = ahora - segundos;
  const decir = (n, que) => `${n} ${que}${n === 1 ? '' : 's'} ago`;
  if (s < 90) return decir(s, 'second');
  const min = Math.floor((s + 30) / 60);
  if (min < 90) return decir(min, 'minute');
  const horas = Math.floor((min + 30) / 60);
  if (horas < 36) return decir(horas, 'hour');
  const dias = Math.floor((horas + 12) / 24);
  if (dias < 14) return decir(dias, 'day');
  if (dias < 70) return decir(Math.floor((dias + 3) / 7), 'week');
  return decir(Math.floor((dias + 15) / 30), 'month');
}
