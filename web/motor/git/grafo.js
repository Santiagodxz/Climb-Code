// El dibujo de `git log --graph`: qué líneas acompañan a cada commit. Sigue los
// mismos pasos que Git, porque de ellos depende cómo se cruzan las ramas.

export function crearGrafo() {
  let commit = null;
  let padres = [];
  let ancho = 0;
  let estado = 'relleno';
  let previo = 'relleno';
  let lugar = 0;
  let lugarAntes = 0;
  let forma = 0; // 0: el primer padre queda a la izquierda; 1: queda debajo
  let agregados = 0;
  let agregadosAntes = 0;
  let columnas = [];
  let nuevas = [];
  let mapa = [];
  let mapaViejo = [];

  const pasar = (nuevo) => { previo = estado; estado = nuevo; };
  const enSuLugar = () => mapa.every((destino, i) => destino < 0 || destino === i >> 1);

  function agregar(quien, desde) {
    let i = nuevas.indexOf(quien);
    if (i < 0) i = nuevas.push(quien) - 1;
    let punto;
    if (padres.length > 1 && desde > -1 && forma === -1) {
      const distancia = desde - i;
      const corre = distancia > 1 ? 2 * distancia - 3 : 1;
      forma = distancia > 0 ? 0 : 1;
      agregados = padres.length + forma - 2;
      punto = ancho + (forma - 1) * corre;
      ancho += 2 * forma;
    } else if (agregados > 0 && i === mapa[ancho - 2]) {
      punto = ancho - 2;
      agregados = -1;
    } else {
      punto = ancho;
      ancho += 2;
    }
    mapa[punto] = i;
  }

  function poner(hash, susPadres) {
    commit = hash;
    padres = susPadres;
    lugarAntes = lugar;
    columnas = nuevas;
    nuevas = [];
    mapa = new Array(2 * (columnas.length + padres.length)).fill(-1);
    ancho = 0;
    agregadosAntes = agregados;
    agregados = 0;
    let visto = false;
    for (let i = 0; i <= columnas.length; i++) {
      if (i === columnas.length && visto) break;
      const suyo = columnas[i] ?? commit;
      if (suyo !== commit) { agregar(suyo, -1); continue; }
      visto = true;
      lugar = i;
      forma = -1;
      for (const p of padres) agregar(p, i);
      if (!padres.length) ancho += 2;
    }
    while (mapa.length > 1 && mapa.at(-1) < 0) mapa.pop();
    estado = 'commit';
  }

  /** Recorre las columnas de antes; la del commit puede ser una nueva, al final. */
  function porColumna(hacer) {
    let visto = false;
    for (let i = 0; i <= columnas.length; i++) {
      if (i === columnas.length && visto) break;
      const suyo = columnas[i] ?? commit;
      hacer(suyo, i, visto);
      if (suyo === commit) visto = true;
    }
  }

  function lineaDelCommit() {
    let linea = '';
    porColumna((suyo, i, visto) => {
      if (suyo === commit) linea += '*';
      else if (visto && agregados > 1) linea += '\\';
      else if (visto && agregados === 1) linea += previo === 'union' && agregadosAntes > 0 && lugarAntes < i ? '\\' : '|';
      else if (previo === 'juntar' && mapaViejo[2 * i + 1] === i && mapa[2 * i] < i) linea += '/';
      else linea += '|';
      linea += ' ';
    });
    pasar(padres.length > 1 ? 'union' : enSuLugar() ? 'relleno' : 'juntar');
    return linea;
  }

  function lineaDeUnion() {
    let linea = '';
    let delPadre = false;
    porColumna((suyo, i, visto) => {
      if (suyo === commit) {
        let trazo = forma;
        padres.forEach((_, j) => {
          linea += '/|\\'[trazo];
          if (trazo < 2) trazo++;
          else if (agregados > 0 || j < padres.length - 1) linea += ' ';
        });
        if (agregados === 0) linea += ' ';
      } else if (visto) linea += agregados > 0 ? '\\ ' : '| ';
      else {
        linea += '|';
        if (forma !== 0 || i !== lugar - 1) linea += delPadre ? '_' : ' ';
      }
      if (suyo === padres[0]) delPadre = true;
    });
    pasar(enSuLugar() ? 'relleno' : 'juntar');
    return linea;
  }

  function lineaQueJunta() {
    mapaViejo = mapa;
    mapa = new Array(mapaViejo.length).fill(-1);
    let horizontal = -1;
    let destinoHorizontal = -1;
    const acostar = (destino, i, borde) => {
      if (horizontal !== -1) return;
      horizontal = borde;
      destinoHorizontal = destino;
      for (let j = destino * 2 + 3; j < i - 2; j += 2) mapa[j] = destino;
    };
    mapaViejo.forEach((destino, i) => {
      if (destino < 0) return;
      if (destino * 2 === i) mapa[i] = destino;
      else if (mapa[i - 1] < 0) { mapa[i - 1] = destino; acostar(destino, i, i); } else if (mapa[i - 1] !== destino) { mapa[i - 2] = destino; acostar(destino, i, i - 1); }
    });
    mapaViejo = [...mapa];
    if (mapa.at(-1) < 0) mapa.pop();
    let usado = false;
    let linea = '';
    for (let i = 0; i < mapa.length; i++) {
      const destino = mapa[i];
      if (destino < 0) linea += ' ';
      else if (destino * 2 === i) linea += '|';
      else if (destino === destinoHorizontal && i !== horizontal - 1) {
        if (i !== destino * 2 + 3) mapa[i] = -1;
        usado = true;
        linea += '_';
      } else {
        if (usado && i < horizontal) mapa[i] = -1;
        linea += '/';
      }
    }
    pasar(enSuLugar() ? 'relleno' : 'juntar');
    return linea;
  }

  const LINEAS = {
    commit: lineaDelCommit,
    union: lineaDeUnion,
    juntar: lineaQueJunta,
    relleno: () => '| '.repeat(nuevas.length),
  };

  return {
    poner,
    /** La línea que sigue, con su ancho completo. */
    linea: () => LINEAS[estado]().padEnd(ancho),
    get termino() { return estado === 'relleno'; },
  };
}
