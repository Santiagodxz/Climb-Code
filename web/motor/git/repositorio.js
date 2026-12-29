// Un repositorio: sus commits, sus ramas, lo preparado y lo que hay en la carpeta.
import { Almacen, porNombre, titulo } from './objetos.js';
import { unir } from './diferencias.js';
import { leerReglas, ignorado } from './ignorar.js';

/** Un error que Git muestra en la terminal. `codigo` es con el que termina. */
export class Fallo extends Error {
  constructor(texto, codigo = 128) {
    super(texto);
    this.codigo = codigo;
  }
}

export const corto = (hash) => hash.slice(0, 7);
const RAMAS = 'refs/heads/';
const REMOTAS = 'refs/remotes/';
const ETIQUETAS = 'refs/tags/';

export class Repo {
  /** `trabajo` es la carpeta del proyecto. Un repositorio de GitHub no tiene. */
  constructor(mundo, trabajo, principal = 'main') {
    Object.assign(this, { mundo, trabajo });
    this.almacen = new Almacen();
    this.refs = new Map();
    this.cabeza = { rama: principal };
    this.indice = new Map();
    this.conflictos = new Map(); // ruta → { base, nuestro, suyo }
    this.registros = new Map(); // ref → [{ antes, hash, texto, fecha }], lo más nuevo primero
    this.config = new Map();
    this.remotos = new Map(); // nombre → dirección
    this.sigue = new Map(); // rama → { remoto, rama }
    this.enCurso = null; // una unión, un rebase… que espera a la persona
    this.guardados = []; // git stash
  }

  // ------------------------------------------------------------- archivos

  leer(ruta) { return this.mundo.archivos.get(`${this.trabajo}/${ruta}`); }
  escribir(ruta, texto) { this.mundo.escribir(`${this.trabajo}/${ruta}`, texto); }
  borrar(ruta) { this.mundo.borrarArchivo(`${this.trabajo}/${ruta}`); }

  /** Los archivos de la carpeta, sin los de otro repositorio que esté adentro. */
  enCarpeta() {
    const antes = `${this.trabajo}/`;
    const ajenos = [...this.mundo.repos.keys()].filter((r) => r.startsWith(antes)).map((r) => `${r}/`);
    return [...this.mundo.archivos.keys()]
      .filter((r) => r.startsWith(antes) && !ajenos.some((a) => r.startsWith(a)))
      .map((r) => r.slice(antes.length)).sort(porNombre);
  }

  reglas() {
    return leerReglas(this.enCarpeta().filter((r) => r.split('/').at(-1) === '.gitignore').map((r) => [r, this.leer(r)]));
  }

  estaIgnorado(ruta, reglas = this.reglas()) { return ignorado(ruta, reglas); }

  // -------------------------------------------------------------- nombres

  get rama() { return this.cabeza.rama ?? null; }
  /** El commit donde está la persona, o null si todavía no hay ninguno. */
  get actual() { return this.cabeza.commit ?? this.refs.get(RAMAS + this.cabeza.rama) ?? null; }
  ramas() { return this.nombres(RAMAS); }
  remotas() { return this.nombres(REMOTAS); }
  etiquetas() { return this.nombres(ETIQUETAS); }
  nombres(antes) { return [...this.refs.keys()].filter((r) => r.startsWith(antes)).map((r) => r.slice(antes.length)).sort(porNombre); }
  ramaEn(nombre) { return this.refs.get(RAMAS + nombre); }

  commit(hash) {
    const objeto = this.almacen.leer(hash);
    return objeto?.tipo === 'tag' ? this.almacen.leer(objeto.commit) : objeto;
  }

  anotar(ref, antes, hash, texto) {
    if (!this.registros.has(ref)) this.registros.set(ref, []);
    this.registros.get(ref).unshift({ antes, hash, texto, fecha: this.mundo.ahora });
  }

  ponerRef(ref, hash, texto) {
    const antes = this.refs.get(ref) ?? null;
    if (hash) this.refs.set(ref, hash);
    else { this.refs.delete(ref); this.registros.delete(ref); }
    if (hash && hash !== antes && texto && !ref.startsWith(ETIQUETAS)) this.anotar(ref, antes, hash, texto);
  }

  /** Lleva la rama actual, o solo HEAD si no hay rama, a un commit. */
  mover(hash, texto) {
    const antes = this.actual;
    if (this.rama) this.ponerRef(RAMAS + this.rama, hash, texto);
    else this.cabeza = { commit: hash };
    this.anotar('HEAD', antes, hash, texto);
  }

  /** Busca una referencia como lo hace Git: rama, etiqueta o rama remota. */
  refDe(nombre) {
    return [nombre, `refs/${nombre}`, ETIQUETAS + nombre, RAMAS + nombre, REMOTAS + nombre, `${REMOTAS}${nombre}/HEAD`].find((r) => this.refs.has(r)) ?? null;
  }

  /** El objeto que nombra un texto: `main`, `HEAD~2`, `a1b2c3d`, `v1.0^`, `stash@{0}`… o null. */
  objeto(texto) {
    const deTipo = texto.match(/^(.+)\^\{(tree|commit)\}$/);
    if (deTipo) { const hash = this.resolver(deTipo[1]); return hash && deTipo[2] === 'tree' ? this.commit(hash).arbol : hash; }
    const m = texto.match(/^(.*?)((?:[~^]\d*)*)$/);
    if (!m) return null;
    let hash = this.base(m[1] || 'HEAD');
    for (const [, signo, n] of m[2].matchAll(/([~^])(\d*)/g)) {
      if (!hash) return null;
      const cuantos = n === '' ? 1 : Number(n);
      if (signo === '~') for (let i = 0; i < cuantos && hash; i++) hash = this.commit(hash).padres[0] ?? null;
      else if (cuantos) hash = this.commit(hash).padres[cuantos - 1] ?? null;
    }
    return hash;
  }

  base(nombre) {
    const pasado = nombre.match(/^(.*)@\{(\d+)\}$/);
    if (pasado) {
      const [, de, n] = pasado;
      if (de === 'stash') return this.guardados[n]?.hash ?? null;
      const lista = this.registros.get(!de || de === 'HEAD' ? (de ? 'HEAD' : this.rama ? RAMAS + this.rama : 'HEAD') : this.refDe(de)) ?? [];
      return lista[n]?.hash ?? null;
    }
    const arriba = nombre.match(/^(.*)@\{(?:u|upstream)\}$/);
    if (arriba) {
      const s = this.sigue.get(arriba[1] || this.rama);
      return s ? this.refs.get(`${REMOTAS}${s.remoto}/${s.rama}`) ?? null : null;
    }
    if (nombre === 'HEAD' || nombre === '@') return this.actual;
    if (nombre === 'stash') return this.guardados[0]?.hash ?? null;
    if (nombre === 'ORIG_HEAD') return this.original ?? null;
    if (nombre === 'MERGE_HEAD') return this.enCurso?.tipo === 'merge' ? this.enCurso.otro : null;
    if (nombre === 'FETCH_HEAD') return this.traido ?? null;
    const ref = this.refDe(nombre);
    if (ref) return this.refs.get(ref);
    if (!/^[0-9a-f]{4,40}$/.test(nombre)) return null;
    const hashes = [...this.almacen.objetos.keys()].filter((h) => h.startsWith(nombre));
    return hashes.length === 1 ? hashes[0] : hashes.find((h) => ['commit', 'tag'].includes(this.almacen.leer(h).tipo)) ?? null;
  }

  /** Como `objeto`, pero siempre un commit. */
  resolver(texto) {
    const hash = this.objeto(texto);
    const objeto = hash && this.commit(hash);
    return objeto?.tipo === 'commit' ? objeto.hash : null;
  }

  // -------------------------------------------------------------- historia

  ancestros(hashes) {
    const vistos = new Set();
    const cola = [hashes].flat().filter(Boolean);
    while (cola.length) {
      const h = cola.pop();
      if (vistos.has(h)) continue;
      vistos.add(h);
      cola.push(...this.commit(h).padres);
    }
    return vistos;
  }

  esAncestro(uno, otro) { return this.ancestros(otro).has(uno); }

  /** Los commits a los que se llega desde `desde` y no desde `sin`, del más nuevo al más viejo. */
  historia(desde, sin = [], { ramificada = false } = {}) {
    const fuera = this.ancestros(sin);
    const cola = [];
    const vistos = new Set();
    const agregar = (h) => {
      if (vistos.has(h) || fuera.has(h)) return;
      vistos.add(h);
      const { fecha } = this.commit(h).quien;
      const lugar = cola.findIndex((c) => c.fecha < fecha);
      cola.splice(lugar < 0 ? cola.length : lugar, 0, { h, fecha });
    };
    desde.forEach(agregar);
    const lista = [];
    while (cola.length) {
      const { h } = cola.shift();
      lista.push(h);
      this.commit(h).padres.forEach(agregar);
    }
    return ramificada ? this.porRamas(lista) : lista;
  }

  /** El orden de `git log --graph`: cada rama junta, y ningún commit antes que sus hijos. */
  porRamas(lista) {
    const hijos = new Map(lista.map((h) => [h, 0]));
    const padres = (h) => this.commit(h).padres.filter((p) => hijos.has(p));
    for (const h of lista) for (const p of padres(h)) hijos.set(p, hijos.get(p) + 1);
    const pila = lista.filter((h) => !hijos.get(h)).reverse();
    const orden = [];
    while (pila.length) {
      const h = pila.pop();
      orden.push(h);
      for (const p of padres(h)) {
        hijos.set(p, hijos.get(p) - 1);
        if (!hijos.get(p)) pila.push(p);
      }
    }
    return orden;
  }

  /** El commit más nuevo que tienen en común dos historias. */
  comun(uno, otro) {
    const de = this.ancestros(uno);
    const comunes = [...this.ancestros(otro)].filter((h) => de.has(h));
    const mejores = comunes.filter((h) => !comunes.some((c) => c !== h && this.esAncestro(h, c)));
    return mejores.sort((a, b) => this.commit(b).quien.fecha - this.commit(a).quien.fecha)[0] ?? null;
  }

  // ------------------------------------------------- comparar y cambiar la carpeta

  enCommit(hash = this.actual) { return this.almacen.archivosDe(hash); }

  /** Los archivos de la carpeta que Git ya conoce, con su código de ahora. Los borrados no están. */
  seguidos() {
    const mapa = new Map();
    for (const ruta of [...new Set([...this.indice.keys(), ...this.conflictos.keys()])].sort(porNombre)) {
      const texto = this.leer(ruta);
      if (texto !== undefined) mapa.set(ruta, this.almacen.guardarTexto(texto));
    }
    return mapa;
  }

  /** En qué se diferencian la historia, lo preparado y la carpeta. */
  estado() {
    const preparado = compararMapas(this.enCommit(), this.indice).filter((c) => !this.conflictos.has(c.ruta));
    const sinPreparar = compararMapas(this.indice, this.seguidos()).filter((c) => !this.conflictos.has(c.ruta));
    const reglas = this.reglas();
    const nuevos = [];
    const ignorados = [];
    for (const ruta of this.enCarpeta()) {
      if (this.indice.has(ruta) || this.conflictos.has(ruta)) continue;
      (this.estaIgnorado(ruta, reglas) ? ignorados : nuevos).push(ruta);
    }
    return { preparado, sinPreparar, nuevos, ignorados, conflictos: [...this.conflictos.keys()].sort(porNombre) };
  }

  /** Una carpeta donde todo es nuevo se nombra una sola vez, como hace Git. `otras` son rutas que lo impiden. */
  agrupar(rutas, otras = []) {
    const seguidas = [...this.indice.keys(), ...this.conflictos.keys(), ...otras];
    return [...new Set(rutas.map((ruta) => {
      const partes = ruta.split('/');
      for (let i = 1; i < partes.length; i++) {
        const carpeta = `${partes.slice(0, i).join('/')}/`;
        if (!seguidas.some((s) => s.startsWith(carpeta))) return carpeta;
      }
      return ruta;
    }))].sort(porNombre);
  }

  get limpio() {
    const e = this.estado();
    return !e.preparado.length && !e.sinPreparar.length && !e.conflictos.length;
  }

  /**
   * Pasa de un commit a otro sin perder lo que no está guardado. Si algo se
   * perdería, no toca nada y responde qué archivos estorban.
   */
  pasarA(destino, desde = this.enCommit()) {
    const [viejos, nuevos] = [desde, destino instanceof Map ? destino : this.enCommit(destino)];
    const carpeta = this.seguidos();
    const estorban = [];
    const pisados = [];
    const cambian = compararMapas(viejos, nuevos).map((c) => c.ruta);
    for (const ruta of cambian) {
      const [indice, viejo, nuevo] = [this.indice.get(ruta), viejos.get(ruta), nuevos.get(ruta)];
      if (indice === undefined && viejo === undefined) {
        const suelto = this.leer(ruta);
        if (suelto !== undefined && this.almacen.guardarTexto(suelto) !== nuevo && !this.estaIgnorado(ruta)) pisados.push(ruta);
      } else if (indice !== nuevo && (indice !== viejo || (carpeta.get(ruta) !== viejo && carpeta.get(ruta) !== undefined))) estorban.push(ruta);
      else if (indice === nuevo && carpeta.get(ruta) !== indice && carpeta.get(ruta) !== viejo) estorban.push(ruta);
    }
    if (estorban.length || pisados.length) return { estorban, pisados };
    for (const ruta of cambian) this.poner(ruta, nuevos.get(ruta));
    return null;
  }

  /** Deja un archivo igual en la carpeta y en lo preparado. Sin código, lo quita. */
  poner(ruta, hash) {
    if (hash) { this.indice.set(ruta, hash); this.escribir(ruta, this.almacen.texto(hash)); } else { this.indice.delete(ruta); this.borrar(ruta); }
    this.ordenarIndice();
  }

  ordenarIndice() { this.indice = new Map([...this.indice].sort(([a], [b]) => porNombre(a, b))); }

  /** Deja todo como en un commit y pierde lo demás. */
  forzar(hash) {
    const nuevos = this.enCommit(hash);
    for (const ruta of [...this.indice.keys(), ...this.conflictos.keys()]) if (!nuevos.has(ruta)) this.borrar(ruta);
    for (const [ruta, h] of nuevos) this.escribir(ruta, this.almacen.texto(h));
    this.indice = nuevos;
    this.conflictos.clear();
  }

  // --------------------------------------------------------------- unir

  /**
   * Une tres versiones de todos los archivos. Responde cómo queda cada uno y
   * qué decir en la terminal, sin tocar nada todavía.
   */
  mezclar(base, nuestro, suyo, nombres) {
    const mapas = [base, nuestro, suyo].map((x) => (x instanceof Map ? x : this.almacen.archivosDe(x)));
    seguirNombres(this, mapas);
    const [o, a, b] = mapas;
    const queda = new Map();
    const conflictos = new Map();
    const textos = new Map();
    const dice = [];
    for (const ruta of [...new Set([...o.keys(), ...a.keys(), ...b.keys()])].sort(porNombre)) {
      const [x, y, z] = [o.get(ruta), a.get(ruta), b.get(ruta)];
      if (y === z || z === x) { if (y) queda.set(ruta, y); continue; }
      if (y === x) { if (z) queda.set(ruta, z); continue; }
      const versiones = { base: x, nuestro: y, suyo: z };
      if (!y || !z) {
        const [quien, otro] = y ? [nombres.suya, nombres.nuestra] : [nombres.nuestra, nombres.suya];
        dice.push(`CONFLICT (modify/delete): ${ruta} deleted in ${quien} and modified in ${otro}.  Version ${otro} of ${ruta} left in tree.`);
        conflictos.set(ruta, versiones);
        textos.set(ruta, this.almacen.texto(y ?? z));
        continue;
      }
      const r = unir(this.almacen.texto(x), this.almacen.texto(y), this.almacen.texto(z), nombres);
      dice.push(`Auto-merging ${ruta}`);
      if (r.conflicto) {
        dice.push(`CONFLICT (${x ? 'content' : 'add/add'}): Merge conflict in ${ruta}`);
        conflictos.set(ruta, versiones);
        textos.set(ruta, r.texto);
      } else queda.set(ruta, this.almacen.guardarTexto(r.texto));
    }
    return { queda, conflictos, textos, dice };
  }

  /** Pone en la carpeta el resultado de `mezclar`. */
  aplicar({ queda, conflictos, textos }) {
    const conMarcas = new Map(queda);
    for (const [ruta, texto] of textos) conMarcas.set(ruta, this.almacen.guardarTexto(texto));
    const problema = this.pasarA(conMarcas);
    if (problema) return problema;
    for (const [ruta, versiones] of conflictos) {
      this.indice.delete(ruta);
      this.conflictos.set(ruta, versiones);
    }
    return null;
  }

  // -------------------------------------------------------------- guardar

  arbolPreparado() { return this.almacen.guardarArbol(this.indice); }

  nuevoCommit({ arbol = this.arbolPreparado(), padres = this.actual ? [this.actual] : [], autor, quien = this.mundo.firma(this), mensaje }) {
    return this.almacen.guardarCommit({ arbol, padres, autor: autor ?? quien, quien, mensaje });
  }

  tituloDe(hash) { return titulo(this.commit(hash)); }
}

/** Compara dos Map de ruta a código: { ruta, tipo, antes, despues }. */
export function compararMapas(antes, despues) {
  const cambios = [];
  for (const ruta of [...new Set([...antes.keys(), ...despues.keys()])].sort(porNombre)) {
    const [a, b] = [antes.get(ruta), despues.get(ruta)];
    if (a !== b) cambios.push({ ruta, tipo: !a ? 'nuevo' : !b ? 'borrado' : 'cambiado', antes: a, despues: b });
  }
  return cambios;
}

/** Si un lado solo le cambió el nombre a un archivo, el otro lado se compara con el nombre nuevo. */
function seguirNombres(repo, [o, a, b]) {
  for (const [uno, otro] of [[a, b], [b, a]]) {
    for (const [ruta, hash] of [...o]) {
      if (uno.has(ruta) || !otro.has(ruta)) continue;
      const nueva = [...uno].find(([r, h]) => h === hash && !o.has(r))?.[0];
      if (!nueva || otro.has(nueva)) continue;
      o.delete(ruta);
      o.set(nueva, hash);
      otro.set(nueva, otro.get(ruta));
      otro.delete(ruta);
    }
  }
}
