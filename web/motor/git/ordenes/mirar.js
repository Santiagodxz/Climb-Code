// Las órdenes que solo miran: log, show, diff, blame, reflog, shortlog y otras.
import { cambios, enLineas } from '../diferencias.js';
import { fechaCorta, fechaLarga, haceCuanto, porNombre } from '../objetos.js';
import { crearGrafo } from '../grafo.js';
import { combinado } from '../combinado.js';
import { Fallo, corto } from '../repositorio.js';
import { adornos, cambiosDe, cambiosEntre, encabezado, entreParentesis, estadistica, parche, resumenDeArchivos } from '../mostrar.js';
import { filtroDe, leerOpciones, rutaDesde } from '../opciones.js';

const desconocido = (nombre) => new Fallo(`fatal: ambiguous argument '${nombre}': unknown revision or path not in the working tree.
Use '--' to separate paths from revisions, like this:
'git <command> [<revision>...] -- [<file>...]'`);

/** Separa los commits de las rutas, como hace Git cuando no hay un `--`. */
function separar(repo, { sueltos, tras }) {
  const commits = [];
  const rutas = [...(tras ?? [])];
  for (const s of sueltos) {
    const partes = s.match(/^(.*?)(\.\.\.?)(.*)$/);
    const esCommit = partes ? repo.objeto(partes[1] || 'HEAD') && repo.objeto(partes[3] || 'HEAD') : repo.objeto(s);
    if (esCommit && !rutas.length) commits.push(s);
    else if (repo.mundo.existe(repo.mundo.completar(s)) || /[*?]/.test(s)) rutas.push(s);
    else throw desconocido(s);
  }
  return { commits, rutas };
}

/** De dónde sale una historia y qué se deja por fuera: `main`, `main..menu`, `^main menu`. */
function extremos(repo, commits) {
  const [desde, sin] = [[], []];
  for (const c of commits) {
    const partes = c.match(/^(.*?)(\.\.\.?)(.*)$/);
    if (!partes) { desde.push(repo.resolver(c)); continue; }
    const [uno, otro] = [partes[1], partes[3]].map((x) => repo.resolver(x || 'HEAD'));
    desde.push(otro);
    if (partes[2] === '..') sin.push(uno);
    else { desde.push(uno); sin.push(repo.comun(uno, otro)); }
  }
  return { desde, sin };
}

function pedirCommits(repo) {
  if (!repo.actual) throw new Fallo(`fatal: your current branch '${repo.rama}' does not have any commits yet`);
}

const FORMAS = {
  H: (c) => c.hash, h: (c) => corto(c.hash), s: (c, repo) => repo.tituloDe(c.hash), an: (c) => c.autor.nombre, ae: (c) => c.autor.correo,
  ad: (c) => fechaLarga(c.autor.fecha), as: (c) => fechaCorta(c.autor.fecha), ar: (c, repo) => haceCuanto(c.autor.fecha, repo.mundo.ahora), cn: (c) => c.quien.nombre,
  b: (c) => c.mensaje.split('\n\n').slice(1).join('\n\n'), d: (c, repo, nombres) => entreParentesis(nombres), D: (c, repo, nombres) => (nombres ?? []).join(', '), n: () => '\n', p: (c) => c.padres.map(corto).join(' '),
};
const conForma = (forma, c, repo, nombres) => forma.replace(/%(H|h|s|an|ae|ad|as|ar|cn|b|d|D|n|p)/g, (_, que) => FORMAS[que](c, repo, nombres));

const FILTROS = {
  una: ['--oneline'], numero: ['-n', '--max-count', true], grafo: ['--graph'], todas: ['--all'], parche: ['-p', '-u', '--patch'], stat: ['--stat'],
  autor: ['--author', true], busca: ['--grep', true], cadena: ['-S', true], desdeFecha: ['--since', '--after', true], hastaFecha: ['--until', '--before', true],
  sinUniones: ['--no-merges'], uniones: ['--merges'], alReves: ['--reverse'], forma: ['--format', '--pretty', true], decorar: ['--decorate'], sinDecorar: ['--no-decorate'],
  nombres: ['--name-only'], letras: ['--name-status'], primero: ['--first-parent'], fecha: ['--date', true], ramas: ['--branches'], seguir: ['--follow'], ignora: ['-i'], corto: ['--abbrev-commit'],
};

export function log({ repo, args, decir }) {
  const numeros = args.filter((a) => /^-\d+$/.test(a));
  const o = leerOpciones(args.filter((a) => !numeros.includes(a)), FILTROS);
  const { commits, rutas } = separar(repo, o);
  const partida = commits.length ? commits : o.todas || o.ramas ? [] : ['HEAD'];
  if (partida.includes('HEAD')) pedirCommits(repo);
  const { desde, sin } = extremos(repo, partida);
  if (o.todas || o.ramas) {
    if (o.todas && repo.actual) desde.unshift(repo.actual);
    for (const [ref, h] of [...repo.refs].sort(([a], [b]) => porNombre(a, b))) if (o.todas || ref.startsWith('refs/heads/')) desde.push(repo.commit(h).hash);
    if (o.todas && repo.guardados.length) desde.push(repo.guardados[0].hash);
  }
  const filtro = rutas.length ? filtroDe(repo, rutas) : null;
  let lista = repo.historia(desde, sin, { ramificada: Boolean(o.grafo) });
  if (o.primero) lista = lista.filter((h) => primeros(repo, desde).has(h));
  const contiene = (texto, que) => (o.ignora ? texto.toLowerCase().includes(que.toLowerCase()) : new RegExp(que.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(texto));
  const pasa = (h) => {
    const c = repo.commit(h);
    if (o.autor && !o.autor.some((a) => contiene(`${c.autor.nombre} <${c.autor.correo}>`, a))) return false;
    if (o.busca && !o.busca.some((b) => contiene(c.mensaje, b))) return false;
    if (o.sinUniones && c.padres.length > 1) return false;
    if (o.uniones && c.padres.length < 2) return false;
    if (o.desdeFecha && c.quien.fecha < leerFecha(o.desdeFecha.at(-1), repo.mundo.ahora)) return false;
    if (o.hastaFecha && c.quien.fecha > leerFecha(o.hastaFecha.at(-1), repo.mundo.ahora)) return false;
    if (filtro && (c.padres.length > 1 || !cambiosDe(repo, h, { rutas: filtro }).length)) return false;
    if (o.cadena && !cambiosDe(repo, h).some((x) => cuantas(repo.almacen.texto(x.antes), o.cadena[0]) !== cuantas(repo.almacen.texto(x.despues), o.cadena[0]))) return false;
    return true;
  };
  const visibles = new Set(o.seguir && rutas.length === 1 ? siguiendo(repo, lista, rutaDesde(repo, rutas[0])) : lista.filter(pasa));
  lista = lista.filter((h) => visibles.has(h));
  const maximo = numeros.length ? Number(numeros.at(-1).slice(1)) : o.numero ? Number(o.numero.at(-1)) : Infinity;
  const mostrados = lista.slice(0, maximo);
  if (o.alReves) mostrados.reverse();
  escribirHistoria(repo, mostrados, o, decir, { visibles, filtro });
  return 0;
}

/** `--follow`: si el archivo tenía otro nombre, su historia sigue con ese. */
function siguiendo(repo, lista, ruta) {
  let nombre = ruta;
  return lista.filter((h) => {
    if (repo.commit(h).padres.length > 1) return false;
    const suyo = cambiosDe(repo, h).find((c) => c.ruta === nombre);
    if (suyo?.desde) nombre = suyo.desde;
    return Boolean(suyo);
  });
}

const cuantas = (texto, que) => texto.split(que).length - 1;

function primeros(repo, desde) {
  const vistos = new Set();
  for (let h of desde) for (; h && !vistos.has(h); h = repo.commit(h).padres[0]) vistos.add(h);
  return vistos;
}

function leerFecha(texto, ahora) {
  const hace = texto.match(/^(\d+)[ .](minute|hour|day|week|month|year)s?(?:[ .]ago)?$/);
  const SEGUNDOS = { minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 };
  if (hace) return ahora - Number(hace[1]) * SEGUNDOS[hace[2]];
  if (texto === 'yesterday') return ahora - 86400;
  const dia = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!dia) throw new Fallo(`fatal: invalid date: ${texto}`);
  const [, a, m, d, h, min] = dia.map((x) => (x === undefined ? undefined : Number(x)));
  // Sin hora, Git toma la de este momento.
  const deHoy = (ahora - 5 * 3600) % 86400;
  return Date.UTC(a, m - 1, d) / 1000 + 5 * 3600 + (h === undefined ? deHoy : h * 3600 + min * 60);
}

/** Lo que se ve de cada commit, con el dibujo de las ramas al lado si se pidió. */
function escribirHistoria(repo, lista, o, decir, { visibles, filtro }) {
  const nombres = o.sinDecorar ? new Map() : adornos(repo);
  const forma = o.forma?.at(-1);
  const una = o.una || forma === 'oneline';
  const libre = forma && !['oneline', 'medium', 'short', 'full'].includes(forma) ? forma.replace(/^t?format:/, '') : null;
  const grafo = o.grafo ? crearGrafo() : null;
  const enUna = una || libre !== null;
  lista.forEach((h, i) => {
    const c = repo.commit(h);
    const suyos = nombres.get(h);
    const lineas = una ? [`${corto(h)}${entreParentesis(suyos)} ${repo.tituloDe(h)}`]
      : libre !== null ? conForma(libre, c, repo, suyos).split('\n')
        : encabezado(repo, h, suyos).map((l) => (o.fecha && l.startsWith('Date:') ? `Date:   ${fechaCorta(c.autor.fecha, o.fecha[0] === 'iso')}` : l));
    const detalle = c.padres.length > 1 ? [] : detalleDe(repo, h, o, filtro);
    if (detalle.length) { if (!enUna) lineas.push(''); lineas.push(...detalle); }
    if (!grafo) {
      if (i && !enUna) decir('');
      lineas.forEach((l) => decir(l));
      return;
    }
    if (i && !enUna) decir(grafo.linea().trimEnd());
    grafo.poner(h, padresVisibles(repo, h, visibles));
    lineas.forEach((l) => decir((grafo.linea() + l).trimEnd()));
    while (!grafo.termino) decir(grafo.linea().trimEnd());
  });
}

/** Si un commit no se muestra, el dibujo une a sus hijos con sus padres. */
function padresVisibles(repo, h, visibles) {
  const buscar = (p) => (visibles.has(p) ? [p] : repo.commit(p).padres.length ? buscar(repo.commit(p).padres[0]) : []);
  return [...new Set(repo.commit(h).padres.flatMap(buscar))].filter((p) => p !== h);
}

function detalleDe(repo, h, o, filtro) {
  if (!o.parche && !o.stat && !o.nombres && !o.letras) return [];
  const lista = cambiosDe(repo, h, { rutas: filtro });
  return comoDiferencia(repo, lista, o);
}

function comoDiferencia(repo, lista, o) {
  if (o.nombres) return lista.map((c) => c.ruta);
  if (o.letras) return lista.map((c) => `${{ nuevo: 'A', borrado: 'D', cambiado: 'M', renombrado: `R${String(c.igual).padStart(3, '0')}` }[c.tipo]}\t${c.desde ? `${c.desde}\t` : ''}${c.ruta}`);
  if (o.stat) return [...estadistica(repo, lista), ...(o.resumen ? resumenDeArchivos(lista) : []), ...(o.parche ? ['', ...lista.flatMap((c) => parche(repo, c))] : [])];
  return lista.flatMap((c) => parche(repo, c));
}

// ------------------------------------------------------------------- diff

export function diff({ repo, args, decir }) {
  const o = leerOpciones(args, { preparado: ['--staged', '--cached'], stat: ['--stat'], nombres: ['--name-only'], letras: ['--name-status'], palabras: ['--word-diff'], parche: ['-p', '-u'], solo: ['--shortstat'], revisar: ['--check'] });
  const { commits, rutas } = separar(repo, o);
  const filtro = rutas.length ? filtroDe(repo, rutas) : null;
  const [antes, despues] = losDos(repo, commits, o.preparado);
  const lista = cambiosEntre(repo, antes, despues, { rutas: filtro });
  const enCarpeta = !commits.length && !o.preparado;
  if (enCarpeta && repo.conflictos.size && !o.stat && !o.nombres) {
    for (const ruta of [...repo.conflictos.keys()].sort(porNombre)) if (!filtro || filtro(ruta)) for (const l of parcheDeConflicto(repo, ruta)) decir(l);
  }
  for (const l of comoDiferencia(repo, lista.filter((c) => !enCarpeta || !repo.conflictos.has(c.ruta)), o)) decir(l);
}

function losDos(repo, commits, preparado) {
  const de = (texto) => repo.enCommit(repo.resolver(texto || 'HEAD'));
  if (preparado) return [commits.length ? de(commits[0]) : repo.enCommit(), repo.indice];
  if (!commits.length) return [repo.indice, repo.seguidos()];
  const partes = commits[0].match(/^(.*?)(\.\.\.?)(.*)$/);
  if (partes) return partes[2] === '..' ? [de(partes[1]), de(partes[3])] : [repo.enCommit(repo.comun(repo.resolver(partes[1] || 'HEAD'), repo.resolver(partes[3] || 'HEAD'))), de(partes[3])];
  return [de(commits[0]), commits[1] ? de(commits[1]) : repo.seguidos()];
}

/** Con un conflicto, `git diff` compara la carpeta con los dos lados a la vez. */
function parcheDeConflicto(repo, ruta) {
  const { nuestro, suyo } = repo.conflictos.get(ruta);
  if (!nuestro || !suyo) return [`* Unmerged path ${ruta}`];
  return combinado(repo, ruta, [nuestro, suyo], repo.leer(ruta));
}

/** Lo que una unión tiene distinto de sus dos lados: casi siempre, los conflictos resueltos. */
function parcheDeUnion(repo, c) {
  const [uno, otro, queda] = [...c.padres, c.hash].map((h) => repo.enCommit(h));
  return [...new Set([...uno.keys(), ...otro.keys(), ...queda.keys()])].sort(porNombre)
    .filter((r) => queda.get(r) !== uno.get(r) && queda.get(r) !== otro.get(r))
    .flatMap((r) => combinado(repo, r, [uno.get(r), otro.get(r)], queda.has(r) ? repo.almacen.texto(queda.get(r)) : undefined, queda.get(r)));
}

export function show({ repo, args, decir }) {
  const o = leerOpciones(args, { stat: ['--stat'], nombres: ['--name-only'], letras: ['--name-status'], una: ['--oneline'], parche: ['-p'], callado: ['-s', '--no-patch'], forma: ['--format', '--pretty', true] });
  const pedidos = o.sueltos.length ? o.sueltos : ['HEAD'];
  if (!o.sueltos.length) pedirCommits(repo);
  const nombres = adornos(repo);
  const filtro = o.tras?.length ? filtroDe(repo, o.tras) : null;
  pedidos.forEach((pedido, i) => {
    if (i) decir('');
    const conRuta = pedido.match(/^([^:]*):(.+)$/);
    if (conRuta) { for (const l of enLineas(archivoEn(repo, conRuta[1], conRuta[2]))) decir(l.replace(/\n$/, '')); return; }
    let hash = repo.objeto(pedido);
    if (!hash) throw desconocido(pedido);
    const objeto = repo.almacen.leer(hash);
    if (objeto.tipo === 'tag') {
      decir(`tag ${objeto.nombre}`);
      decir(`Tagger: ${objeto.quien.nombre} <${objeto.quien.correo}>`);
      decir(`Date:   ${fechaLarga(objeto.quien.fecha)}`);
      decir('');
      objeto.mensaje.trimEnd().split('\n').forEach((l) => decir(l));
      decir('');
      hash = objeto.commit;
    } else if (objeto.tipo === 'blob') { for (const l of enLineas(objeto.texto)) decir(l.replace(/\n$/, '')); return; }
    const c = repo.commit(hash);
    const libre = o.forma?.at(-1).replace(/^t?format:/, '');
    if (libre) conForma(libre, c, repo, nombres.get(hash)).split('\n').forEach((l) => decir(l));
    else (o.una ? [`${corto(hash)}${entreParentesis(nombres.get(hash))} ${repo.tituloDe(hash)}`] : encabezado(repo, hash, nombres.get(hash))).forEach((l) => decir(l));
    if (o.callado) return;
    const detalle = c.padres.length > 1 ? (o.stat ? comoDiferencia(repo, cambiosDe(repo, hash), o) : parcheDeUnion(repo, c)) : comoDiferencia(repo, cambiosDe(repo, hash, { rutas: filtro }), o);
    if (!o.una && (detalle.length || c.padres.length > 1)) decir('');
    detalle.forEach((l) => decir(l));
  });
}

function archivoEn(repo, commit, ruta) {
  const archivos = commit ? repo.resolver(commit) && repo.enCommit(repo.resolver(commit)) : repo.indice;
  if (!archivos) throw new Fallo(`fatal: invalid object name '${commit}'.`);
  if (!archivos.has(ruta)) {
    if (!commit) throw new Fallo(`fatal: path '${ruta}' does not exist (neither on disk nor in the index)`);
    throw new Fallo(repo.leer(ruta) === undefined ? `fatal: path '${ruta}' does not exist in '${commit}'` : `fatal: path '${ruta}' exists on disk, but not in '${commit}'`);
  }
  return repo.almacen.texto(archivos.get(ruta));
}

// ------------------------------------------------------------ quién y cuándo

/** Quién escribió cada línea: se sigue cada una hacia atrás hasta el commit que la puso. */
export function quienEscribio(repo, hash, ruta) {
  const lineas = enLineas(repo.almacen.texto(repo.enCommit(hash).get(ruta)));
  const dueno = new Array(lineas.length).fill(null);
  const seguir = (h, r, donde) => {
    if (!donde.size) return;
    const c = repo.commit(h);
    const pendientes = new Map(donde);
    for (const p of c.padres) {
      const suyos = repo.enCommit(p);
      const antes = suyos.has(r) ? r : cambiosDe(repo, h).find((x) => x.ruta === r)?.desde;
      if (!antes) continue;
      const [a, b] = [suyos.get(antes), repo.enCommit(h).get(r)].map((x) => enLineas(repo.almacen.texto(x)));
      const iguales = new Map();
      let i = 0;
      let j = 0;
      for (const x of [...cambios(a, b), { a: a.length, b: b.length, quita: 0, pone: 0 }]) {
        for (; j < x.b; i++, j++) if (pendientes.has(j)) { iguales.set(i, pendientes.get(j)); pendientes.delete(j); }
        i = x.a + x.quita;
        j = x.b + x.pone;
      }
      seguir(p, antes, iguales);
    }
    for (const final of pendientes.values()) dueno[final] = h;
  };
  seguir(hash, ruta, new Map(lineas.map((_, i) => [i, i])));
  return lineas.map((texto, i) => ({ texto, hash: dueno[i] }));
}

/** Las líneas de la carpeta que todavía no están en ningún commit no tienen dueño. */
function conLoNuevo(lineas, ahora) {
  const deAhora = ahora.map((texto) => ({ texto }));
  let [i, j] = [0, 0];
  for (const x of [...cambios(lineas.map((l) => l.texto), ahora), { a: lineas.length, b: ahora.length }]) {
    while (i < x.a) deAhora[j++] = lineas[i++];
    i = x.a + x.quita;
    j = x.b + x.pone;
  }
  return deAhora;
}

export function blame({ repo, args, decir }) {
  const o = leerOpciones(args, { rango: ['-L', true] });
  const ruta = [...o.sueltos, ...(o.tras ?? [])].at(-1);
  if (!ruta) throw new Fallo('usage: git blame [<options>] [<rev-opts>] [<rev>] [--] <file>', 129);
  const commit = o.sueltos.length > 1 ? repo.resolver(o.sueltos[0]) : repo.actual;
  if (!repo.enCommit(commit).has(ruta)) throw new Fallo(`fatal: no such path '${ruta}' in HEAD`);
  const enCarpeta = o.sueltos.length < 2;
  const ahora = repo.leer(ruta);
  if (enCarpeta && ahora === undefined) throw new Fallo(`fatal: Cannot lstat '${ruta}': No such file or directory`);
  let lineas = quienEscribio(repo, commit, ruta);
  if (enCarpeta) lineas = conLoNuevo(lineas, enLineas(ahora));
  lineas = lineas.map((l, i) => ({ ...l, n: i + 1 }));
  const total = String(lineas.length).length;
  if (o.rango) { const [a, b] = o.rango[0].split(',').map(Number); lineas = lineas.filter((l) => l.n >= a && l.n <= b); }
  // El primer commit se marca con ^, y los demás se alargan para quedar parejos.
  const deQuien = (hash) => (hash ? repo.commit(hash) : { padres: [null], autor: { nombre: 'Not Committed Yet', fecha: repo.mundo.ahora } });
  const conMarca = lineas.some((l) => !deQuien(l.hash).padres.length);
  const largo = Math.max(...lineas.map((l) => [...deQuien(l.hash).autor.nombre].length));
  for (const { texto, hash = '00000000', n } of lineas) {
    const c = deQuien(hash === '00000000' ? null : hash);
    const nombre = c.autor.nombre + ' '.repeat(largo - [...c.autor.nombre].length);
    decir(`${c.padres.length ? hash.slice(0, conMarca ? 8 : 7) : `^${hash.slice(0, 7)}`} (${nombre} ${fechaCorta(c.autor.fecha, true)} ${String(n).padStart(total)}) ${texto.replace(/\n$/, '')}`);
  }
}

export function reflog({ repo, args, decir }) {
  const numeros = args.filter((a) => /^-\d+$/.test(a));
  const [de = 'HEAD'] = args.filter((a) => !a.startsWith('-') && a !== 'show');
  const lista = repo.registros.get(de === 'HEAD' ? 'HEAD' : repo.refDe(de)) ?? [];
  if (!lista.length) pedirCommits(repo);
  const nombres = adornos(repo);
  lista.map((r, i) => [r, i]).filter(([r]) => r.hash).slice(0, numeros.length ? Number(numeros[0].slice(1)) : undefined)
    .forEach(([r, i]) => decir(`${corto(r.hash)}${entreParentesis(nombres.get(r.hash))} ${de}@{${i}}: ${r.texto}`));
}

export function shortlog({ repo, args, decir }) {
  const o = leerOpciones(args, { suma: ['-s', '--summary'], orden: ['-n', '--numbered'], correo: ['-e', '--email'] });
  const de = new Map();
  for (const h of repo.historia([repo.resolver(o.sueltos[0] ?? 'HEAD')]).reverse()) {
    const { nombre, correo } = repo.commit(h).autor;
    const quien = o.correo ? `${nombre} <${correo}>` : nombre;
    de.set(quien, [...(de.get(quien) ?? []), repo.tituloDe(h)]);
  }
  const lista = [...de].sort((a, b) => (o.orden ? b[1].length - a[1].length : 0) || porNombre(a[0], b[0]));
  for (const [quien, titulos] of lista) {
    if (o.suma) { decir(`${String(titulos.length).padStart(6)}\t${quien}`); continue; }
    decir(`${quien} (${titulos.length}):`);
    titulos.forEach((t) => decir(`      ${t}`));
    decir('');
  }
}

export function lsFiles({ repo, args, decir }) {
  const o = leerOpciones(args, { otros: ['-o', '--others'], normales: ['--exclude-standard'] });
  (o.otros ? repo.estado().nuevos : [...repo.indice.keys()]).forEach((r) => decir(r));
}

export function revParse({ repo, args, decir }) {
  const o = leerOpciones(args, { corto: ['--short'], rama: ['--abbrev-ref'], raiz: ['--show-toplevel'] });
  if (o.raiz) return decir(repo.trabajo);
  for (const s of o.sueltos) {
    const hash = repo.objeto(s);
    if (!hash) throw desconocido(s);
    decir(o.rama ? (s === 'HEAD' ? repo.rama ?? 'HEAD' : s) : o.corto ? corto(hash) : hash);
  }
  return 0;
}

export function checkIgnore({ repo, args, decir }) {
  const o = leerOpciones(args, { hablar: ['-v', '--verbose'] });
  let alguno = false;
  for (const ruta of o.sueltos) {
    if (repo.indice.has(ruta)) continue;
    const regla = repo.estaIgnorado(ruta);
    if (!regla) continue;
    alguno = true;
    decir(o.hablar ? `${regla.donde}:${regla.linea}:${regla.original}\t${ruta}` : ruta);
  }
  return alguno ? 0 : 1;
}

/** Enseña lo que hay por dentro: `cat-file -t` y `cat-file -p`. */
export function catFile({ repo, args, decir }) {
  const o = leerOpciones(args, { tipo: ['-t'], ver: ['-p'] });
  const hash = repo.objeto(o.sueltos[0] ?? '');
  if (!hash) throw new Fallo(`fatal: Not a valid object name ${o.sueltos[0] ?? ''}`);
  const x = repo.almacen.leer(hash);
  if (o.tipo) return decir(x.tipo);
  const firma = ({ nombre, correo, fecha }) => `${nombre} <${correo}> ${fecha} -0500`;
  const VER = {
    blob: () => enLineas(x.texto).map((l) => l.replace(/\n$/, '')),
    tree: () => x.partes.map((p) => `${p.modo.padStart(6, '0')} ${p.modo === '40000' ? 'tree' : 'blob'} ${p.hash}\t${p.nombre}`),
    commit: () => [`tree ${x.arbol}`, ...x.padres.map((p) => `parent ${p}`), `author ${firma(x.autor)}`, `committer ${firma(x.quien)}`, '', ...x.mensaje.trimEnd().split('\n')],
    tag: () => [`object ${x.commit}`, 'type commit', `tag ${x.nombre}`, `tagger ${firma(x.quien)}`, '', ...x.mensaje.trimEnd().split('\n')],
  };
  VER[x.tipo]().forEach((l) => decir(l));
  return 0;
}
