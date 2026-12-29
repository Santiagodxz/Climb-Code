// La terminal: entiende lo que se escribe (comillas, `&&`, `|`, `>`, `*`…) y tiene las órdenes
// de carpetas y archivos que hacen falta para trabajar con Git.
import { git } from './git.js';
import { comoExpresion } from './ignorar.js';
import { porNombre } from './objetos.js';
import { SoloEnTuEquipo } from './opciones.js';
import { Fallo } from './repositorio.js';

// ------------------------------------------------------------- leer la línea

const OPERADORES = ['&&', '||', ';', '|', '\n'];

/** Las piezas de una línea: palabras (con sus partes entre comillas aparte) y operadores. */
function enPiezas(texto) {
  const piezas = [];
  let palabra = null;
  const agregar = (letra, citada) => { palabra ??= { texto: '', formas: '' }; palabra.texto += letra; palabra.formas += citada ? 'x' : letra === '*' || letra === '?' || letra === '[' ? '*' : '.'; };
  const cerrar = () => { if (palabra) piezas.push(palabra); palabra = null; };
  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    if (c === "'" || c === '"') {
      palabra ??= { texto: '', formas: '' };
      for (i++; texto[i] !== c; i++) {
        if (i >= texto.length) throw new Fallo('bash: unexpected EOF while looking for matching `' + c + "'", 2);
        if (c === '"' && texto[i] === '\\' && '"\\$`'.includes(texto[i + 1])) i++;
        else if (c === '"' && (texto[i] === '`' || (texto[i] === '$' && /[\w({]/.test(texto[i + 1] ?? '')))) throw new SoloEnTuEquipo('Entre comillas dobles, `$` y `` ` `` tienen un significado especial. Aquí usa comillas sencillas: `\'...\'`.');
        agregar(texto[i], true);
      }
      i++;
      continue;
    }
    if (c === '\\') { if (texto[i + 1] !== '\n') agregar(texto[i + 1] ?? '\\', true); i += 2; continue; }
    if (c === '#' && !palabra) { while (i < texto.length && texto[i] !== '\n') i++; continue; }
    if (c === ' ' || c === '\t') { cerrar(); i++; continue; }
    const doble = texto.slice(i, i + 2);
    if (doble === '<<') {
      cerrar();
      const m = texto.slice(i).match(/^<<-?\s*(['"]?)(\w+)\1/);
      if (!m) throw new Fallo("bash: syntax error near unexpected token `newline'", 2);
      const finDeLinea = texto.indexOf('\n', i);
      const despues = finDeLinea < 0 ? '' : texto.slice(finDeLinea + 1);
      const final = despues.match(new RegExp(`(^|\\n)${m[2]}(\\n|$)`));
      piezas.push({ entrada: final ? despues.slice(0, final.index + final[1].length) : despues });
      texto = texto.slice(0, finDeLinea < 0 ? texto.length : finDeLinea) + (final ? despues.slice(final.index + final[0].length - final[2].length) : '');
      i += m[0].length;
      continue;
    }
    if (/^2>(&1|\/dev\/null)/.test(texto.slice(i)) && !palabra) { i += texto.slice(i).match(/^2>(&1|\/dev\/null)/)[0].length; continue; }
    const operador = OPERADORES.find((o) => texto.startsWith(o, i));
    if (operador) { cerrar(); piezas.push({ operador: operador === '\n' ? ';' : operador }); i += operador.length; continue; }
    if (c === '>') { cerrar(); const dos = doble === '>>'; piezas.push({ hacia: dos ? 'agregar' : 'escribir' }); i += dos ? 2 : 1; continue; }
    if (c === '&' || c === '<' || c === '`' || c === '(' || c === ')') throw new SoloEnTuEquipo(`Esta terminal de práctica no entiende \`${c}\`.`);
    if (c === '$' && /[\w({]/.test(texto[i + 1] ?? '')) throw new SoloEnTuEquipo('Esta terminal de práctica no tiene variables con `$`.');
    agregar(c, false);
    i++;
  }
  cerrar();
  return piezas;
}

/** De las piezas a las órdenes: [{ si, tubos: [{ palabras, archivo, agregar, entrada }] }]. */
function enOrdenes(piezas) {
  const lista = [];
  let actual = null;
  let tubo = null;
  let si = ';';
  const nueva = () => { tubo = { palabras: [], archivo: null, agregar: false, entrada: null }; if (actual) actual.tubos.push(tubo); else { actual = { si, tubos: [tubo] }; lista.push(actual); } };
  for (let i = 0; i < piezas.length; i++) {
    const p = piezas[i];
    if (p.operador) {
      if (!tubo) { if (p.operador === ';') continue; throw new Fallo(`bash: syntax error near unexpected token \`${p.operador}'`, 2); }
      if (p.operador !== '|') { si = p.operador; actual = null; }
      tubo = null;
      if (p.operador === '|') nueva();
      continue;
    }
    if (!tubo) nueva();
    if (p.hacia) {
      const destino = piezas[++i];
      if (destino?.texto === undefined) throw new Fallo("bash: syntax error near unexpected token `newline'", 2);
      Object.assign(tubo, { archivo: destino.texto, agregar: p.hacia === 'agregar' });
    } else if (p.entrada !== undefined) tubo.entrada = p.entrada;
    else tubo.palabras.push(p);
  }
  return lista;
}

/** Cambia `*.txt` por los archivos que hay. Si no hay ninguno, la palabra queda igual. */
function abrirPatron(mundo, { texto, formas }) {
  if (formas.startsWith('.') && (texto === '~' || texto.startsWith('~/'))) return [mundo.persona.casa + texto.slice(1)];
  if (!formas.includes('*')) return [texto];
  const partes = texto.split('/');
  let rutas = [texto.startsWith('/') ? '' : null];
  for (const parte of partes.filter((p, i) => p || i)) {
    rutas = rutas.flatMap((r) => {
      const junto = (n) => (r === null ? n : `${r}/${n}`);
      if (!/[*?[]/.test(parte)) return mundo.existe(mundo.completar(junto(parte))) ? [junto(parte)] : [];
      const forma = comoExpresion(parte);
      return (mundo.listar(mundo.completar(r ?? '.')) ?? []).filter((x) => forma.test(x.nombre) && (parte.startsWith('.') || !x.nombre.startsWith('.'))).map((x) => junto(x.nombre));
    });
  }
  return rutas.length && rutas[0] !== null ? rutas.sort(porNombre) : [texto];
}

// ------------------------------------------------- carpetas y archivos

const NO_ESTA = 'No such file or directory';
const letras = (args, validas, orden) => {
  const puestas = new Set();
  const sueltos = [];
  for (const a of args) {
    if (!/^-./.test(a)) { sueltos.push(a); continue; }
    if (a === '--') continue;
    for (const l of a.slice(1)) {
      if (!validas.includes(l)) throw new SoloEnTuEquipo(`Esta terminal de práctica no tiene la opción \`${a}\` de \`${orden}\`.`);
      puestas.add(l);
    }
  }
  return { puestas, sueltos };
};

/** Los textos de unos archivos, o lo que llega por el tubo si no se nombra ninguno. */
function leerTodo({ mundo, fallar, entrada }, rutas, orden) {
  if (!rutas.length) return [{ nombre: null, texto: entrada ?? '' }];
  return rutas.flatMap((nombre) => {
    const ruta = mundo.completar(nombre);
    if (mundo.archivos.has(ruta)) return [{ nombre, texto: mundo.archivos.get(ruta) }];
    if (/(^|\/)\.git(\/|$)/.test(ruta)) throw new SoloEnTuEquipo('Dentro de `.git` está la historia del proyecto. Git la cuida, y casi nunca hace falta mirarla por dentro.');
    fallar(`${orden}: ${nombre}: ${mundo.carpetas.has(ruta) ? 'Is a directory' : NO_ESTA}`);
    return [];
  });
}

const enRenglones = (texto) => (texto ? texto.replace(/\n$/, '').split('\n') : []);

/** Los nombres en columnas, de arriba hacia abajo, en 80 letras de ancho. */
function enColumnas(nombres) {
  const ancho = (n) => [...n].length;
  for (let filas = 1; ; filas++) {
    const columnas = [];
    for (let i = 0; i < nombres.length; i += filas) columnas.push(nombres.slice(i, i + filas));
    const anchos = columnas.map((c) => Math.max(...c.map(ancho)) + 2);
    if (filas < nombres.length && anchos.reduce((a, b) => a + b, 0) - 2 >= 80) continue;
    return Array.from({ length: Math.min(filas, nombres.length) }, (_, f) => columnas.map((c, i) => (c[f] === undefined ? '' : i === columnas.length - 1 || columnas[i + 1][f] === undefined ? c[f] : c[f] + ' '.repeat(anchos[i] - ancho(c[f])))).join(''));
  }
}

const padreDe = (ruta) => ruta.slice(0, ruta.lastIndexOf('/')) || '/';
const nombreDe = (ruta) => ruta.replace(/\/$/, '').split('/').at(-1);

function borrarCarpeta(mundo, ruta) {
  for (const r of [...mundo.archivos.keys()]) if (r.startsWith(`${ruta}/`)) mundo.archivos.delete(r);
  for (const r of [...mundo.carpetas]) if (r === ruta || r.startsWith(`${ruta}/`)) mundo.carpetas.delete(r);
  for (const r of [...mundo.repos.keys()]) if (r === ruta || r.startsWith(`${ruta}/`)) mundo.repos.delete(r);
}

function pasar(orden) {
  return ({ mundo, args, fallar }) => {
    const { puestas, sueltos } = letras(args, orden === 'cp' ? 'rR' : 'f', orden);
    if (sueltos.length < 2) return fallar(sueltos.length ? `${orden}: missing destination file operand after '${sueltos[0]}'\nTry '${orden} --help' for more information.` : `${orden}: missing file operand\nTry '${orden} --help' for more information.`);
    const destino = sueltos.pop();
    const aCarpeta = mundo.carpetas.has(mundo.completar(destino));
    if (sueltos.length > 1 && !aCarpeta) return fallar(`${orden}: target '${destino}': ${NO_ESTA}`);
    for (const nombre of sueltos) {
      const de = mundo.completar(nombre);
      const a = aCarpeta ? mundo.completar(`${destino}/${nombreDe(nombre)}`) : mundo.completar(destino);
      const esCarpeta = mundo.carpetas.has(de);
      if (!mundo.existe(de)) { fallar(`${orden}: cannot stat '${nombre}': ${NO_ESTA}`); continue; }
      if (de === a) { fallar(`${orden}: '${nombre}' and '${aCarpeta ? `${destino.replace(/\/$/, '')}/${nombreDe(nombre)}` : destino}' are the same file`); continue; }
      if (esCarpeta && orden === 'cp' && !puestas.size) { fallar(`cp: -r not specified; omitting directory '${nombre}'`); continue; }
      if (!mundo.carpetas.has(padreDe(a))) { fallar(`${orden}: cannot ${orden === 'cp' ? 'create regular file' : `move '${nombre}' to`} '${destino}': ${NO_ESTA}`); continue; }
      const texto = (r) => mundo.archivos.get(r);
      if (!esCarpeta) { mundo.escribir(a, texto(de)); if (orden === 'mv') mundo.archivos.delete(de); continue; }
      for (const r of [...mundo.carpetas]) if (r === de || r.startsWith(`${de}/`)) mundo.crearCarpeta(a + r.slice(de.length));
      for (const r of [...mundo.archivos.keys()]) if (r.startsWith(`${de}/`)) mundo.archivos.set(a + r.slice(de.length), texto(r));
      if (orden === 'mv') {
        for (const [r, repo] of [...mundo.repos]) if (r === de || r.startsWith(`${de}/`)) { repo.trabajo = a + r.slice(de.length); mundo.repos.set(repo.trabajo, repo); }
        borrarCarpeta(mundo, de);
      }
    }
    return undefined;
  };
}

const EDITORES = ['nano', 'code', 'vim', 'vi', 'notepad', 'emacs'];

function editar({ mundo, args }) {
  const [nombre] = args.filter((a) => !a.startsWith('-'));
  mundo.aparte = true;
  mundo.abrir = nombre && nombre !== '.' ? mundo.completar(nombre) : mundo.carpeta;
}

const cuantas = (args) => {
  const n = args.findIndex((a) => /^-n?\d+$/.test(a) || a === '-n');
  if (n < 0) return [10, args];
  const valor = args[n] === '-n' ? args[n + 1] : args[n].replace(/^-n?/, '');
  return [Number(valor), args.filter((_, i) => i !== n && !(args[n] === '-n' && i === n + 1))];
};

const COMANDOS = {
  pwd: ({ mundo, decir }) => decir(mundo.carpeta),
  whoami: ({ mundo, decir }) => { mundo.aparte = true; decir(mundo.persona.id); },
  cd({ mundo, args, fallar }) {
    const ruta = args[0] === '-' ? mundo.antes ?? mundo.carpeta : mundo.completar(args[0] ?? '~');
    if (!mundo.carpetas.has(ruta)) return fallar(`bash: cd: ${args[0]}: ${mundo.archivos.has(ruta) ? 'Not a directory' : NO_ESTA}`);
    [mundo.antes, mundo.carpeta] = [mundo.carpeta, ruta];
    return undefined;
  },
  ls({ mundo, args, decir, fallar }) {
    const { puestas, sueltos } = letras(args, 'aAl1F', 'ls');
    const [archivos, carpetas] = [[], []];
    for (const s of sueltos.length ? sueltos : ['.']) {
      const ruta = mundo.completar(s);
      if (mundo.carpetas.has(ruta)) carpetas.push([s, ruta]);
      else if (mundo.archivos.has(ruta)) archivos.push(s);
      else fallar(`ls: cannot access '${s}': ${NO_ESTA}`, 2);
    }
    const mostrar = (nombres) => {
      if (puestas.has('l') || puestas.has('1')) { if (puestas.has('l')) mundo.aparte = true; nombres.forEach((n) => decir(n)); } else if (nombres.length) enColumnas(nombres).forEach((l) => decir(l));
    };
    mostrar(archivos.sort(porNombre));
    carpetas.forEach(([s, ruta], i) => {
      if (sueltos.length > 1) { if (i || archivos.length) decir(''); decir(`${s}:`); }
      const todo = mundo.listar(ruta).filter((x) => puestas.has('a') || puestas.has('A') || !x.nombre.startsWith('.')).map((x) => x.nombre + (x.esCarpeta ? '/' : ''));
      mostrar(puestas.has('a') ? ['./', '../', ...todo] : todo);
    });
  },
  mkdir({ mundo, args, fallar }) {
    const { puestas, sueltos } = letras(args, 'p', 'mkdir');
    if (!sueltos.length) return fallar("mkdir: missing operand\nTry 'mkdir --help' for more information.");
    for (const s of sueltos) {
      const ruta = mundo.completar(s);
      if (mundo.existe(ruta)) { if (!puestas.has('p') || mundo.archivos.has(ruta)) fallar(`mkdir: cannot create directory ‘${s}’: File exists`); } else if (!puestas.has('p') && !mundo.carpetas.has(padreDe(ruta))) fallar(`mkdir: cannot create directory ‘${s}’: ${NO_ESTA}`);
      else mundo.crearCarpeta(ruta);
    }
    return undefined;
  },
  touch({ mundo, args, fallar }) {
    if (!args.length) return fallar("touch: missing file operand\nTry 'touch --help' for more information.");
    for (const s of args) {
      const ruta = mundo.completar(s);
      if (mundo.existe(ruta)) continue;
      if (!mundo.carpetas.has(padreDe(ruta))) fallar(`touch: cannot touch '${s}': ${NO_ESTA}`);
      else mundo.escribir(ruta, '');
    }
    return undefined;
  },
  cat(c) {
    const { puestas, sueltos } = letras(c.args, 'n', 'cat');
    const todo = leerTodo(c, sueltos, 'cat').map((x) => x.texto).join('');
    c.escribir(puestas.has('n') ? enRenglones(todo).map((l, i) => `${String(i + 1).padStart(6)}\t${l}\n`).join('') : todo);
  },
  echo({ args, escribir }) {
    const sinFin = args[0] === '-n';
    escribir(args.slice(sinFin ? 1 : 0).join(' ') + (sinFin ? '' : '\n'));
  },
  printf({ args, escribir }) {
    let i = 1;
    escribir((args[0] ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/%s/g, () => args[i++] ?? ''));
  },
  rm({ mundo, args, fallar }) {
    const { puestas, sueltos } = letras(args, 'rRfi', 'rm');
    if (!sueltos.length && !puestas.has('f')) return fallar("rm: missing operand\nTry 'rm --help' for more information.");
    for (const s of sueltos) {
      const ruta = mundo.completar(s);
      if (mundo.archivos.has(ruta)) mundo.archivos.delete(ruta);
      else if (nombreDe(ruta) === '.git' && mundo.repos.has(padreDe(ruta)) && puestas.has('r')) mundo.repos.delete(padreDe(ruta));
      else if (!mundo.carpetas.has(ruta)) { if (!puestas.has('f')) fallar(`rm: cannot remove '${s}': ${NO_ESTA}`); } else if (!puestas.has('r') && !puestas.has('R')) fallar(`rm: cannot remove '${s}': Is a directory`);
      else if (mundo.carpeta === ruta || mundo.carpeta.startsWith(`${ruta}/`)) throw new SoloEnTuEquipo('Estás dentro de esa carpeta. Sal primero con `cd ..`.');
      else borrarCarpeta(mundo, ruta);
    }
    return undefined;
  },
  rmdir({ mundo, args, fallar }) {
    for (const s of args) {
      const ruta = mundo.completar(s);
      if (!mundo.carpetas.has(ruta)) fallar(`rmdir: failed to remove '${s}': ${NO_ESTA}`);
      else if (mundo.listar(ruta).length) fallar(`rmdir: failed to remove '${s}': Directory not empty`);
      else mundo.carpetas.delete(ruta);
    }
  },
  mv: pasar('mv'),
  cp: pasar('cp'),
  head(c) { const [n, rutas] = cuantas(c.args); trozoDe(c, rutas, 'head', (l) => l.slice(0, n)); },
  tail(c) { const [n, rutas] = cuantas(c.args); trozoDe(c, rutas, 'tail', (l) => (n ? l.slice(-n) : [])); },
  wc(c) {
    const { puestas, sueltos } = letras(c.args, 'l', 'wc');
    if (!puestas.has('l')) throw new SoloEnTuEquipo('En esta terminal, `wc` solo cuenta líneas: `wc -l`.');
    const textos = leerTodo(c, sueltos, 'wc');
    const suyos = textos.map((x) => [x.texto.split('\n').length - 1, x.nombre]);
    if (sueltos.length > 1) suyos.push([suyos.reduce((n, [x]) => n + x, 0), 'total']);
    // Con varios archivos, los números se alinean según lo que pesan todos juntos.
    const ancho = sueltos.length > 1 ? String(new TextEncoder().encode(textos.map((x) => x.texto).join('')).length).length : 0;
    suyos.forEach(([n, nombre]) => c.decir(`${String(n).padStart(ancho)}${nombre ? ` ${nombre}` : ''}`));
  },
  sort(c) { const { sueltos } = letras(c.args, '', 'sort'); leerTodo(c, sueltos, 'sort').flatMap((x) => enRenglones(x.texto)).sort(porNombre).forEach((l) => c.decir(l)); },
  grep(c) {
    const { puestas, sueltos: [que, ...rutas] } = letras(c.args, 'nicrlv', 'grep');
    if (que === undefined) return c.fallar("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", 2);
    const forma = new RegExp(que, puestas.has('i') ? 'i' : '');
    const donde = puestas.has('r') ? [...c.mundo.archivos.keys()].filter((r) => (rutas.length ? rutas : ['.']).some((x) => r.startsWith(`${c.mundo.completar(x)}/`))).sort(porNombre).map((r) => r.slice(c.mundo.carpeta.length + 1)) : rutas;
    const textos = leerTodo(c, donde, 'grep');
    let alguna = false;
    for (const { nombre, texto } of textos) {
      const suyas = enRenglones(texto).map((l, i) => [l, i + 1]).filter(([l]) => forma.test(l) !== puestas.has('v'));
      alguna ||= suyas.length > 0;
      const antes = textos.length > 1 || puestas.has('r') ? `${nombre}:` : '';
      if (puestas.has('l')) { if (suyas.length) c.decir(nombre); } else if (puestas.has('c')) c.decir(antes + suyas.length);
      else suyas.forEach(([l, n]) => c.decir(`${antes}${puestas.has('n') ? `${n}:` : ''}${l}`));
    }
    return alguna ? 0 : c.codigo || 1;
  },
  clear({ mundo }) { mundo.aparte = true; mundo.limpiar = true; },
  responde({ mundo, args }) { mundo.respuesta = args.join(' '); },
  help({ mundo, decir }) { mundo.aparte = true; decir(`Aquí puedes usar git, ${Object.keys(COMANDOS).filter((c) => !['help', 'printf', 'responde', 'whoami'].includes(c)).join(', ')} y nano.`); },
  ...Object.fromEntries(EDITORES.map((e) => [e, editar])),
};

function trozoDe(c, rutas, orden, elegir) {
  const textos = leerTodo(c, rutas, orden);
  textos.forEach(({ nombre, texto }, i) => {
    if (rutas.length > 1) { if (i) c.decir(''); c.decir(`==> ${nombre} <==`); }
    elegir(enRenglones(texto)).forEach((l) => c.decir(l));
  });
}

const DE_OTRA_PARTE = {
  sudo: 'Con Git no hace falta `sudo`.', gh: '`gh` es el programa de GitHub para la terminal. Aquí, lo de GitHub se hace en el panel **GitHub**.',
  dir: 'En esta terminal se usa `ls` para ver los archivos.', cls: 'En esta terminal se usa `clear`.', copy: 'En esta terminal se usa `cp`.', del: 'En esta terminal se usa `rm`.', type: 'En esta terminal se usa `cat`.', less: 'Aquí se usa `cat`: muestra todo el archivo.',
};

/**
 * Ejecuta lo escrito en la terminal. Responde { partes: [{ texto, error }], codigo, nota }:
 * lo que se ve, el código con que terminó y, si hace falta, un aviso para la persona.
 */
export function correr(mundo, escrito) {
  const partes = [];
  const decirError = (texto) => partes.push({ texto: texto.endsWith('\n') ? texto : `${texto}\n`, error: true });
  let codigo = 0;
  try {
    for (const { si, tubos } of enOrdenes(enPiezas(escrito))) {
      if ((si === '&&' && codigo) || (si === '||' && !codigo)) continue;
      let entrada = null;
      for (const [i, tubo] of tubos.entries()) {
        let sale = '';
        let sobro = 0;
        const ultimo = i === tubos.length - 1 && !tubo.archivo;
        const escribir = (t) => { if (ultimo) { if (t) partes.push({ texto: t }); } else sale += t; };
        const c = { mundo, entrada: tubo.entrada ?? entrada, codigo: 0, escribir, decir: (l) => escribir(`${l}\n`), fallar: (t, cual = 1) => { decirError(t); c.codigo = cual; } };
        const [nombre, ...args] = tubo.palabras.flatMap((p) => abrirPatron(mundo, p));
        c.args = args;
        if (nombre !== undefined) mundo.usadas.push([nombre, ...args].join(' '));
        try {
          if (nombre === undefined) codigo = 0;
          else if (nombre === 'git') codigo = git(mundo, args, c.decir);
          else if (Object.hasOwn(COMANDOS, nombre)) codigo = COMANDOS[nombre](c) || c.codigo;
          else {
            if (DE_OTRA_PARTE[nombre]) throw new SoloEnTuEquipo(DE_OTRA_PARTE[nombre]);
            decirError(`bash: ${nombre}: ${nombre.includes('/') ? NO_ESTA : 'command not found'}`);
            codigo = 127;
          }
        } catch (e) {
          if (!(e instanceof Fallo)) throw e;
          decirError(e.message);
          codigo = sobro = e.codigo;
        }
        if (tubo.archivo) {
          const ruta = mundo.completar(tubo.archivo);
          if (mundo.carpetas.has(ruta)) { decirError(`bash: ${tubo.archivo}: Is a directory`); codigo = 1; } else if (!mundo.carpetas.has(padreDe(ruta))) { decirError(`bash: ${tubo.archivo}: ${NO_ESTA}`); codigo = 1; } else mundo.escribir(ruta, (tubo.agregar ? mundo.archivos.get(ruta) ?? '' : '') + sale);
          sale = '';
        }
        entrada = sale;
        if (sobro) entrada = '';
      }
    }
  } catch (e) {
    if (e instanceof Fallo) { decirError(e.message); return { partes, codigo: e.codigo }; }
    if (e instanceof SoloEnTuEquipo) return { partes, codigo, nota: e.message };
    throw e;
  }
  return { partes, codigo };
}
