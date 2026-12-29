// Compara dos textos línea por línea y une cambios de dos lados. Sigue los pasos
// de Git, para que los resultados salgan igual que en un equipo.

/** Las líneas de un texto, cada una con su salto. La última puede no tenerlo. */
export const enLineas = (texto) => texto.match(/[^\n]*\n|[^\n]+$/g) ?? [];

/** Qué líneas de cada lado no están en el otro. */
function marcar(a, b) {
  const deA = new Array(a.length).fill(false);
  const deB = new Array(b.length).fill(false);
  let inicio = 0;
  while (inicio < a.length && inicio < b.length && a[inicio] === b[inicio]) inicio++;
  let fin = 0;
  while (fin < a.length - inicio && fin < b.length - inicio && a[a.length - 1 - fin] === b[b.length - 1 - fin]) fin++;
  // Las líneas que no pueden coincidir se marcan de una vez, y se comparan solo las demás.
  const quedanA = lasQueCuentan(a, b, inicio, a.length - fin, deA);
  const quedanB = lasQueCuentan(b, a, inicio, b.length - fin, deB);
  partir({ a: quedanA.map((i) => a[i]), b: quedanB.map((i) => b[i]), enA: (i) => { deA[quedanA[i]] = true; }, enB: (i) => { deB[quedanB[i]] = true; } }, 0, quedanA.length, 0, quedanB.length);
  return [deA, deB];
}

/** Aparta las líneas que no están en el otro texto, y las muy repetidas que quedan entre ellas. */
function lasQueCuentan(lineas, otras, desde, hasta, marcas) {
  let limite = 1;
  for (let n = lineas.length; n > 0; n >>= 2) limite *= 2;
  const veces = new Map();
  for (const l of otras) veces.set(l, (veces.get(l) ?? 0) + 1);
  const clase = lineas.map((l) => { const n = veces.get(l) ?? 0; return !n ? 0 : n >= limite ? 2 : 1; });
  const sobra = (i) => {
    const seguidas = (paso) => {
      let [solas, repetidas] = [0, 1];
      for (let j = i + paso; j >= desde && j < hasta && Math.abs(j - i) <= 100 && clase[j] !== 1; j += paso) { if (clase[j]) repetidas++; else solas++; }
      return [solas, repetidas];
    };
    const [[s1, r1], [s2, r2]] = [seguidas(-1), seguidas(1)];
    return s1 > 0 && s2 > 0 && (r1 + r2) * 4 < r1 + r2 + s1 + s2;
  };
  const quedan = [];
  for (let i = desde; i < hasta; i++) {
    if (clase[i] === 1 || (clase[i] === 2 && !sobra(i))) quedan.push(i);
    else marcas[i] = true;
  }
  return quedan;
}

/** Busca el camino más corto de un texto al otro (Myers): parte el problema en dos y sigue con cada mitad. */
function partir(t, a1, a2, b1, b2) {
  while (a1 < a2 && b1 < b2 && t.a[a1] === t.b[b1]) { a1++; b1++; }
  while (a1 < a2 && b1 < b2 && t.a[a2 - 1] === t.b[b2 - 1]) { a2--; b2--; }
  if (a1 === a2) { for (; b1 < b2; b1++) t.enB(b1); return; }
  if (b1 === b2) { for (; a1 < a2; a1++) t.enA(a1); return; }
  const [i, j] = mitad(t, a1, a2, b1, b2);
  partir(t, a1, i, b1, j);
  partir(t, i, a2, j, b2);
}

/** Avanza desde el comienzo y desde el final a la vez, hasta que los dos caminos se encuentran. */
function mitad({ a, b }, a1, a2, b1, b2) {
  const [menor, mayor] = [a1 - b2, a2 - b1];
  const [alFrente, atras] = [a1 - b1, a2 - b2];
  const impar = (alFrente - atras) & 1;
  let [f1, f2, r1, r2] = [alFrente, alFrente, atras, atras];
  const va = new Map([[alFrente, a1]]);
  const viene = new Map([[atras, a2]]);
  for (;;) {
    if (f1 > menor) va.set(--f1 - 1, -1); else f1++;
    if (f2 < mayor) va.set(++f2 + 1, -1); else f2--;
    for (let d = f2; d >= f1; d -= 2) {
      let i = va.get(d - 1) >= va.get(d + 1) ? va.get(d - 1) + 1 : va.get(d + 1);
      while (i < a2 && i - d < b2 && a[i] === b[i - d]) i++;
      va.set(d, i);
      if (impar && r1 <= d && d <= r2 && viene.get(d) <= i) return [i, i - d];
    }
    if (r1 > menor) viene.set(--r1 - 1, Infinity); else r1++;
    if (r2 < mayor) viene.set(++r2 + 1, Infinity); else r2--;
    for (let d = r2; d >= r1; d -= 2) {
      let i = viene.get(d - 1) < viene.get(d + 1) ? viene.get(d - 1) : viene.get(d + 1) - 1;
      while (i > a1 && i - d > b1 && a[i - 1] === b[i - d - 1]) i--;
      viene.set(d, i);
      if (!impar && f1 <= d && d <= f2 && i <= va.get(d)) return [i, i - d];
    }
  }
}

// Cuando un bloque de líneas puede ir en varios lugares con el mismo resultado,
// Git escoge el que se lee mejor, según la sangría y las líneas en blanco.

const MAX_BLANCAS = 20;

function sangria(linea) {
  let n = 0;
  for (const c of linea) {
    if (c === ' ') n++;
    else if (c === '\t') n += 8 - (n % 8);
    else if (!/\s/.test(c)) return n;
  }
  return -1; // en blanco
}

function medirCorte(lineas, corte) {
  const buscar = (desde, paso) => {
    let blancas = 0;
    for (let i = desde; i >= 0 && i < lineas.length; i += paso) {
      const s = sangria(lineas[i]);
      if (s !== -1) return [s, blancas];
      if (++blancas === MAX_BLANCAS) return [0, blancas];
    }
    return [-1, blancas];
  };
  const alFinal = corte >= lineas.length;
  const suya = alFinal ? -1 : sangria(lineas[corte]);
  const [antes, blancasAntes] = buscar(corte - 1, -1);
  const [despues, blancasDespues] = buscar(corte + 1, 1);
  let castigo = 0;
  if (antes === -1 && blancasAntes === 0) castigo += 1;
  if (alFinal) castigo += 21;
  const siguen = suya === -1 ? 1 + blancasDespues : 0;
  const blancas = blancasAntes + siguen;
  castigo += -30 * blancas + 6 * siguen;
  const efectiva = suya !== -1 ? suya : despues;
  if (efectiva !== -1 && antes !== -1) {
    if (efectiva > antes) castigo += blancas ? 10 : -4;
    else if (efectiva < antes) castigo += despues !== -1 && despues > efectiva ? (blancas ? 17 : 24) : (blancas ? 17 : 23);
  }
  return { sangria: efectiva, castigo };
}

function acomodar(lineas, marcas, otras, alUnir) {
  const grupo = (de) => {
    let inicio = 0;
    let fin = 0;
    while (de[fin]) fin++;
    return {
      get inicio() { return inicio; },
      get fin() { return fin; },
      siguiente() {
        if (fin === de.length) return false;
        inicio = fin + 1;
        for (fin = inicio; de[fin]; fin++);
        return true;
      },
      anterior() {
        if (inicio === 0) return false;
        fin = inicio - 1;
        for (inicio = fin; de[inicio - 1]; inicio--);
        return true;
      },
      bajar() {
        if (fin >= lineas.length || lineas[inicio] !== lineas[fin]) return false;
        de[inicio++] = false;
        de[fin++] = true;
        while (de[fin]) fin++;
        return true;
      },
      subir() {
        if (inicio === 0 || lineas[inicio - 1] !== lineas[fin - 1]) return false;
        de[--inicio] = true;
        de[--fin] = false;
        while (de[inicio - 1]) inicio--;
        return true;
      },
    };
  };
  const g = grupo(marcas);
  const o = grupo(otras);
  do {
    if (g.fin === g.inicio) continue;
    let tamano;
    let primero;
    let junto;
    do {
      tamano = g.fin - g.inicio;
      junto = -1;
      while (g.subir()) o.anterior();
      primero = g.fin;
      if (o.fin > o.inicio) junto = g.fin;
      while (g.bajar()) {
        o.siguiente();
        if (o.fin > o.inicio) junto = g.fin;
      }
    } while (tamano !== g.fin - g.inicio);
    if (g.fin === primero) continue;
    if (junto !== -1) {
      while (o.fin === o.inicio) { g.subir(); o.anterior(); }
      continue;
    }
    if (alUnir) continue; // al unir no se fija en la sangría: lo deja lo más abajo posible
    let mejor = null;
    let lugar = -1;
    for (let corte = Math.max(primero, g.fin - tamano - 1, g.fin - 100); corte <= g.fin; corte++) {
      const partes = [medirCorte(lineas, corte), medirCorte(lineas, corte - tamano)];
      const nota = { sangria: partes[0].sangria + partes[1].sangria, castigo: partes[0].castigo + partes[1].castigo };
      if (!mejor || 60 * Math.sign(nota.sangria - mejor.sangria) + nota.castigo - mejor.castigo <= 0) { mejor = nota; lugar = corte; }
    }
    while (g.fin > lugar) { g.subir(); o.anterior(); }
  } while (g.siguiente() && (o.siguiente() || true));
}

const MUY_REPETIDA = 64;

/**
 * Las líneas que cambian, buscando primero el parecido más largo que tenga
 * líneas poco repetidas. Así compara Git cuando une (lo llama «histogram»).
 */
function marcarAlUnir(a, b) {
  const [deA, deB] = [new Array(a.length).fill(false), new Array(b.length).fill(false)];
  const [veces, sigue] = [new Array(a.length), new Array(a.length)];

  /** El mejor parecido entre dos partes: null si no hay, false si todo se repite demasiado. */
  function parecido(a1, a2, b1, b2) {
    const donde = new Map();
    for (let i = a2 - 1; i >= a1; i--) {
      const de = donde.get(a[i]) ?? { primera: undefined, cuantas: 0 };
      sigue[i] = de.primera;
      de.primera = i;
      de.cuantas++;
      veces[i] = de;
      donde.set(a[i], de);
    }
    let mejor = null;
    let menos = MUY_REPETIDA + 1;
    let algo = false;
    for (let j = b1; j < b2;) {
      let otra = j + 1;
      const de = donde.get(b[j]);
      if (de) algo = true;
      if (de && de.cuantas <= menos) {
        for (let i = de.primera; i !== undefined;) {
          let [desdeA, desdeB, hastaA, hastaB, pocas] = [i, j, i, j, de.cuantas];
          while (desdeA > a1 && desdeB > b1 && a[desdeA - 1] === b[desdeB - 1]) { desdeA--; desdeB--; pocas = Math.min(pocas, veces[desdeA].cuantas); }
          while (hastaA < a2 - 1 && hastaB < b2 - 1 && a[hastaA + 1] === b[hastaB + 1]) { hastaA++; hastaB++; pocas = Math.min(pocas, veces[hastaA].cuantas); }
          otra = Math.max(otra, hastaB + 1);
          if (pocas < menos || (mejor && mejor.hastaA - mejor.desdeA < hastaA - desdeA)) { mejor = { desdeA, desdeB, hastaA, hastaB }; menos = pocas; }
          for (i = sigue[i]; i !== undefined && i <= hastaA;) i = sigue[i];
        }
      }
      j = otra;
    }
    return mejor ?? (algo ? false : null);
  }

  function comparar(a1, a2, b1, b2) {
    const igual = a1 < a2 && b1 < b2 && parecido(a1, a2, b1, b2);
    if (igual) {
      comparar(a1, igual.desdeA, b1, igual.desdeB);
      comparar(igual.hastaA + 1, a2, igual.hastaB + 1, b2);
    } else if (igual === false && a1 < a2 && b1 < b2) {
      const [x, y] = marcar(a.slice(a1, a2), b.slice(b1, b2));
      x.forEach((si, i) => { deA[a1 + i] = si; });
      y.forEach((si, i) => { deB[b1 + i] = si; });
    } else {
      deA.fill(true, a1, a2);
      deB.fill(true, b1, b2);
    }
  }
  comparar(0, a.length, 0, b.length);
  return [deA, deB];
}

/** Los cambios de un texto a otro: { a, quita, b, pone }, con líneas contadas desde 0. */
export function cambios(a, b, { alUnir = false } = {}) {
  const [deA, deB] = alUnir ? marcarAlUnir(a, b) : marcar(a, b);
  acomodar(a, deA, deB, alUnir);
  acomodar(b, deB, deA, alUnir);
  const lista = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (!deA[i] && !deB[j]) { i++; j++; continue; }
    const cambio = { a: i, b: j };
    while (deA[i]) i++;
    while (deB[j]) j++;
    lista.push({ ...cambio, quita: i - cambio.a, pone: j - cambio.b });
  }
  return lista;
}

const CONTEXTO = 3;

/** Los trozos de una diferencia, como los muestra `git diff`. */
export function trozos(antes, despues) {
  const [a, b] = [enLineas(antes), enLineas(despues)];
  const grupos = [];
  for (const c of cambios(a, b)) {
    const ultimo = grupos.at(-1)?.at(-1);
    if (ultimo && c.a - (ultimo.a + ultimo.quita) <= CONTEXTO * 2) grupos.at(-1).push(c);
    else grupos.push([c]);
  }
  const sinSalto = '\\ No newline at end of file';
  const poner = (sale, signo, linea) => sale.push(signo + linea.replace(/\n$/, ''), ...(linea.endsWith('\n') ? [] : [sinSalto]));
  const cuantas = (desde, n) => (n === 1 ? `${desde + 1}` : `${n ? desde + 1 : desde},${n}`);
  return grupos.map((grupo) => {
    const [primero, ultimo] = [grupo[0], grupo.at(-1)];
    const antesDe = Math.min(CONTEXTO, primero.a);
    const finA = Math.min(a.length, ultimo.a + ultimo.quita + CONTEXTO);
    const finB = Math.min(b.length, ultimo.b + ultimo.pone + CONTEXTO);
    const [inicioA, inicioB] = [primero.a - antesDe, primero.b - antesDe];
    const lineas = [];
    let i = inicioA;
    for (const c of grupo) {
      for (; i < c.a; i++) poner(lineas, ' ', a[i]);
      for (; i < c.a + c.quita; i++) poner(lineas, '-', a[i]);
      for (let j = c.b; j < c.b + c.pone; j++) poner(lineas, '+', b[j]);
    }
    for (; i < finA; i++) poner(lineas, ' ', a[i]);
    // Junto a los números va la última línea de más arriba que empieza con una letra.
    const donde = a.slice(0, inicioA).findLast((l) => /^[A-Za-z_$]/.test(l));
    const cabeza = `@@ -${cuantas(inicioA, finA - inicioA)} +${cuantas(inicioB, finB - inicioB)} @@${donde ? ` ${recortar(donde.trimEnd())}` : ''}`;
    return [cabeza, ...lineas];
  });
}

/** Git recorta ese texto a 80 bytes. */
function recortar(texto) {
  let bytes = 0;
  let corto = '';
  for (const c of texto) {
    bytes += new TextEncoder().encode(c).length;
    if (bytes > 80) break;
    corto += c;
  }
  return corto.trimEnd();
}

export function contar(antes, despues) {
  return cambios(enLineas(antes), enLineas(despues)).reduce((t, c) => ({ mas: t.mas + c.pone, menos: t.menos + c.quita }), { mas: 0, menos: 0 });
}

/** Qué parte de un archivo se conserva en otro, de 0 a 100. Sirve para reconocer un cambio de nombre. */
export function parecidos(antes, despues) {
  if (antes === despues) return 100;
  const largo = (t) => new TextEncoder().encode(t).length;
  const hay = new Map();
  for (const l of enLineas(antes)) hay.set(l, (hay.get(l) ?? 0) + 1);
  let iguales = 0;
  for (const l of enLineas(despues)) {
    if (!hay.get(l)) continue;
    hay.set(l, hay.get(l) - 1);
    iguales += largo(l);
  }
  const mayor = Math.max(largo(antes), largo(despues));
  return mayor ? Math.floor((Math.floor((iguales * 60000) / mayor) * 100) / 60000) : 0;
}

/**
 * Une dos versiones que salieron de la misma. Donde las dos cambiaron lo mismo
 * de forma distinta, deja las marcas de conflicto.
 */
export function unir(base, nuestro, suyo, { nuestra = 'HEAD', suya = 'suya' } = {}) {
  const [o, a, b] = [base, nuestro, suyo].map(enLineas);
  const deA = cambios(o, a, { alUnir: true });
  const deB = cambios(o, b, { alUnir: true });
  let partes = [];
  const agregar = (modo, i1, n1, i2, n2) => {
    const m = partes.at(-1);
    if (m && (i1 <= m.i1 + m.n1 || i2 <= m.i2 + m.n2)) {
      if (modo !== m.modo) m.modo = 0;
      m.n1 = i1 + n1 - m.i1;
      m.n2 = i2 + n2 - m.i2;
    } else partes.push({ modo, i1, n1, i2, n2 });
  };
  const iguales = (x, y) => x.pone === y.pone && a.slice(x.b, x.b + x.pone).every((l, i) => l === b[y.b + i]);
  let [i, j] = [0, 0];
  while (i < deA.length && j < deB.length) {
    const [x, y] = [deA[i], deB[j]];
    if (x.a + x.quita < y.a) { agregar(1, x.b, x.pone, y.b - y.a + x.a, x.quita); i++; continue; }
    if (y.a + y.quita < x.a) { agregar(2, x.b - x.a + y.a, y.quita, y.b, y.pone); j++; continue; }
    if (x.a !== y.a || x.quita !== y.quita || !iguales(x, y)) {
      const corre = x.a - y.a;
      const sobra = corre + x.quita - y.quita;
      const i1 = x.b - Math.max(0, corre);
      const i2 = y.b + Math.min(0, corre);
      agregar(0, i1, x.b + x.pone - i1 + Math.max(0, -sobra), i2, y.b + y.pone - i2 + Math.max(0, sobra));
    }
    const [finX, finY] = [x.a + x.quita, y.a + y.quita];
    if (finX >= finY) j++;
    if (finY >= finX) i++;
  }
  for (; i < deA.length; i++) agregar(1, deA[i].b, deA[i].pone, deA[i].a + b.length - o.length, deA[i].quita);
  for (; j < deB.length; j++) agregar(2, deB[j].a + a.length - o.length, deB[j].quita, deB[j].b, deB[j].pone);

  // Lo que es igual en los dos lados de un conflicto queda por fuera de las marcas.
  partes = partes.flatMap((m) => {
    if (m.modo !== 0 || !m.n1 || !m.n2) return [m];
    return cambios(a.slice(m.i1, m.i1 + m.n1), b.slice(m.i2, m.i2 + m.n2), { alUnir: true })
      .map((c) => ({ modo: 0, i1: m.i1 + c.a, n1: c.quita, i2: m.i2 + c.b, n2: c.pone }));
  });
  // Y dos conflictos casi pegados se muestran como uno solo.
  for (let k = 0; k + 1 < partes.length;) {
    const [m, otro] = [partes[k], partes[k + 1]];
    if (m.modo !== 0 || otro.modo !== 0 || otro.i1 - (m.i1 + m.n1) > 3) { k++; continue; }
    m.n1 = otro.i1 + otro.n1 - m.i1;
    m.n2 = otro.i2 + otro.n2 - m.i2;
    partes.splice(k + 1, 1);
  }

  const sale = [];
  const conSalto = (lineas) => lineas.map((l) => (l.endsWith('\n') ? l : `${l}\n`));
  let hasta = 0;
  for (const m of partes) {
    sale.push(...a.slice(hasta, m.i1));
    const mias = a.slice(m.i1, m.i1 + m.n1);
    const suyas = b.slice(m.i2, m.i2 + m.n2);
    if (m.modo === 0) sale.push(`<<<<<<< ${nuestra}\n`, ...conSalto(mias), '=======\n', ...conSalto(suyas), `>>>>>>> ${suya}\n`);
    else sale.push(...(m.modo === 1 ? mias : suyas));
    hasta = m.i1 + m.n1;
  }
  sale.push(...a.slice(hasta));
  return { texto: sale.join(''), conflicto: partes.some((m) => m.modo === 0) };
}
