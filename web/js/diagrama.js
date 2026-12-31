// Dibuja un pseudocódigo como diagrama de flujo, con los símbolos de siempre:
// óvalo para empezar y terminar, rectángulo para lo que se calcula,
// paralelogramo para lo que entra o sale y rombo para las preguntas.
import { h } from './formato.js';
import { leerPseudo } from './pseudo.js';

const LETRA = 8; // lo que ocupa cada letra
const RENGLON = 20;
const SEPARA = 26; // entre una figura y la siguiente
const LADO = 26; // lo que se abre una línea que rodea

const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Parte un texto largo en renglones, sin cortar palabras. */
function renglones(texto, maximo) {
  const lineas = [''];
  for (const palabra of texto.split(' ')) {
    if (lineas.at(-1) && lineas.at(-1).length + palabra.length + 1 > maximo) lineas.push(palabra);
    else lineas[lineas.length - 1] += `${lineas.at(-1) && ' '}${palabra}`;
  }
  return lineas;
}

/*
 * Cada parte del dibujo sabe cuánto ocupa a la izquierda y a la derecha de su
 * eje, y cuánto de alto. `pintar(x, y)` la dibuja con su eje en `x`.
 */

const linea = (d, clase = '') => `<path class="flujo ${clase}" d="${d}"/>`;
const flecha = (d) => linea(d, 'llega');
const letrero = (x, y, texto, lado) => `<text class="rama" x="${x}" y="${y}" text-anchor="${lado}">${texto}</text>`;

function figura(tipo, texto, numero) {
  const lineas = renglones(texto, tipo === 'pregunta' ? 20 : 30);
  const ancho = Math.max(...lineas.map((l) => l.length)) * LETRA;
  const alto = lineas.length * RENGLON;
  const [medio, total] = { extremo: [ancho / 2 + 24, alto + 16], proceso: [ancho / 2 + 16, alto + 18], datos: [ancho / 2 + 26, alto + 18], pregunta: [ancho / 2 + 38, alto * 1.5 + 32] }[tipo];
  return {
    izq: medio, der: medio, alto: total, medio,
    pintar(x, y) {
      const [i, d, b, m] = [x - medio, x + medio, y + total, y + total / 2];
      const forma = {
        extremo: () => `<rect x="${i}" y="${y}" width="${medio * 2}" height="${total}" rx="${total / 2}"/>`,
        proceso: () => `<rect x="${i}" y="${y}" width="${medio * 2}" height="${total}" rx="3"/>`,
        datos: () => `<path d="M${i + 12} ${y}H${d}L${d - 12} ${b}H${i}Z"/>`,
        pregunta: () => `<path d="M${x} ${y}L${d} ${m}L${x} ${b}L${i} ${m}Z"/>`,
      }[tipo]();
      const letras = lineas.map((l, n) => `<text x="${x}" y="${m + (n - (lineas.length - 1) / 2) * RENGLON}">${escapar(l)}</text>`).join('');
      return `<g class="figura ${tipo}"${numero ? ` data-linea="${numero}"` : ''}>${forma}${letras}</g>`;
    },
  };
}

function seguidas(partes) {
  if (!partes.length) return { izq: 0, der: 0, alto: 0, pintar: () => '' };
  return {
    izq: Math.max(...partes.map((p) => p.izq)),
    der: Math.max(...partes.map((p) => p.der)),
    alto: partes.reduce((suma, p) => suma + p.alto, 0) + SEPARA * (partes.length - 1),
    pintar(x, y) {
      let arriba = y;
      return partes.map((p, i) => {
        const trozo = (i ? flecha(`M${x} ${arriba - SEPARA}V${arriba}`) : '') + p.pintar(x, arriba);
        arriba += p.alto + SEPARA;
        return trozo;
      }).join('');
    },
  };
}

const armar = (nodos) => seguidas(nodos.map((n) => ARMAR[n.tipo](n)));

const ARMAR = {
  proceso: (n) => figura('proceso', n.texto, n.linea),
  datos: (n) => figura('datos', n.texto, n.linea),

  si(n) {
    const rombo = figura('pregunta', n.texto, n.linea);
    const si = armar(n.si);
    if (!n.no.length) {
      const der = Math.max(rombo.der, si.der) + LADO;
      const alto = rombo.alto + SEPARA + si.alto + SEPARA;
      return {
        izq: Math.max(rombo.izq, si.izq), der, alto,
        pintar(x, y) {
          const abajo = y + rombo.alto;
          const medio = y + rombo.alto / 2;
          return rombo.pintar(x, y) + flecha(`M${x} ${abajo}V${abajo + SEPARA}`) + letrero(x + 8, abajo + 17, 'Sí', 'start') + si.pintar(x, abajo + SEPARA)
            + linea(`M${x} ${y + alto - SEPARA}V${y + alto}`) + linea(`M${x + rombo.medio} ${medio}H${x + der}V${y + alto}H${x}`) + letrero(x + rombo.medio + 4, medio - 7, 'No', 'start');
        },
      };
    }
    // Con dos caminos, el del sí va a la izquierda y el del no a la derecha.
    const no = armar(n.no);
    const aSi = Math.max(si.der + 14, rombo.medio * 0.75);
    const aNo = Math.max(no.izq + 14, rombo.medio * 0.75);
    const baja = rombo.alto / 2 + SEPARA;
    const alto = rombo.alto / 2 + baja + Math.max(si.alto, no.alto) + SEPARA;
    return {
      izq: Math.max(rombo.izq, aSi + si.izq), der: Math.max(rombo.der, aNo + no.der), alto,
      pintar(x, y) {
        const medio = y + rombo.alto / 2;
        const inicio = medio + baja;
        const lado = (signo, parte, lejos, texto) => {
          const eje = x + signo * lejos;
          const orilla = x + signo * Math.min(rombo.medio, lejos);
          const altura = lejos >= rombo.medio ? medio : medio + (rombo.alto / 2) * (1 - lejos / rombo.medio);
          return flecha(lejos >= rombo.medio ? `M${orilla} ${medio}H${eje}V${inicio}` : `M${eje} ${altura}V${inicio}`)
            + letrero(eje + signo * 8, inicio - 14, texto, signo < 0 ? 'end' : 'start') + parte.pintar(eje, inicio) + linea(`M${eje} ${inicio + parte.alto}V${y + alto}H${x}`);
        };
        return rombo.pintar(x, y) + lado(-1, si, aSi, 'Sí') + lado(1, no, aNo, 'No');
      },
    };
  },

  mientras(n) {
    const rombo = figura('pregunta', n.texto, n.linea);
    const cuerpo = armar(n.cuerpo);
    const izq = Math.max(rombo.izq, cuerpo.izq) + LADO;
    const der = Math.max(rombo.der, cuerpo.der) + LADO;
    const entra = 14;
    const alto = entra + rombo.alto + SEPARA + cuerpo.alto + SEPARA * 1.6;
    return {
      izq, der, alto,
      pintar(x, y) {
        const arriba = y + entra;
        const abajo = arriba + rombo.alto;
        const medio = arriba + rombo.alto / 2;
        const fin = abajo + SEPARA + cuerpo.alto;
        const sale = y + alto;
        return flecha(`M${x} ${y}V${arriba}`) + rombo.pintar(x, arriba) + flecha(`M${x} ${abajo}V${abajo + SEPARA}`) + letrero(x + 8, abajo + 17, 'Sí', 'start') + cuerpo.pintar(x, abajo + SEPARA)
          + flecha(`M${x} ${fin}V${fin + 12}H${x - izq}V${medio}H${x - rombo.medio}`)
          + linea(`M${x + rombo.medio} ${medio}H${x + der}V${sale}H${x}`) + letrero(x + rombo.medio + 4, medio - 7, 'No', 'start');
      },
    };
  },

  repetir(n) {
    const rombo = figura('pregunta', n.texto, n.linea);
    const cuerpo = armar(n.cuerpo);
    const izq = Math.max(rombo.izq, cuerpo.izq) + LADO;
    const entra = 20;
    const alto = entra + cuerpo.alto + SEPARA + rombo.alto + 20;
    return {
      izq, der: Math.max(rombo.der, cuerpo.der), alto,
      pintar(x, y) {
        const arriba = y + entra + cuerpo.alto + SEPARA;
        const medio = arriba + rombo.alto / 2;
        return flecha(`M${x} ${y}V${y + entra}`) + cuerpo.pintar(x, y + entra) + flecha(`M${x} ${arriba - SEPARA}V${arriba}`) + rombo.pintar(x, arriba)
          + flecha(`M${x - rombo.medio} ${medio}H${x - izq}V${y + 6}H${x - 1}`) + letrero(x - rombo.medio - 4, medio - 7, 'No', 'end')
          + linea(`M${x} ${arriba + rombo.alto}V${y + alto}`) + letrero(x + 8, arriba + rombo.alto + 16, 'Sí', 'start');
      },
    };
  },
};

let cuantos = 0;

/** El diagrama de un pseudocódigo. Cada figura lleva en `data-linea` la línea de donde sale. */
export function dibujarDiagrama(codigo) {
  const todo = seguidas([figura('extremo', 'Inicio'), ...leerPseudo(codigo).map((n) => ARMAR[n.tipo](n)), figura('extremo', 'Fin')]);
  const [ancho, alto] = [Math.ceil(todo.izq + todo.der + 8), Math.ceil(todo.alto + 8)];
  const punta = `punta-${++cuantos}`;
  const plantilla = document.createElement('template');
  plantilla.innerHTML = `<svg class="diagrama" style="--punta: url(#${punta})" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Diagrama de flujo">
    <defs><marker id="${punta}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0.500L7.500 4L0 7.500Z"/></marker></defs>${todo.pintar(todo.izq + 4, 4)}</svg>`;
  return h('div.diagrama-marco', { tabindex: '0', 'aria-label': 'Diagrama' }, plantilla.content.firstChild);
}
