// La montaña y las huellas. Dan profundidad y, a la vez, muestran cuánto has subido.

// Una suela vista desde arriba, con la punta hacia arriba: planta y tacón.
const SUELA = 'M-3.4 -1.4C-4.8 -5 -3.8 -10 0.2 -10C3.9 -10 4.6 -5.4 3.1 -1.2C2.6 -0.2 -2.8 -0.2 -3.4 -1.4Z'
  + 'M-2.7 1.8C-2.6 1.1 2.4 1.1 2.6 1.8L2.6 5.4C2.4 8.8 -2.2 8.8 -2.5 5.4Z';

function dibujo(texto) {
  const plantilla = document.createElement('template');
  plantilla.innerHTML = texto;
  return plantilla.content.firstElementChild;
}

const trazo = (puntos) => puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** Transformación de una huella: pie derecho (1) o izquierdo (-1), a un lado del camino. */
function pisar({ x = 0, y = 0, angulo, pie, tamano }) {
  const lado = pie * 4.6 * tamano;
  const px = x - Math.sin(angulo) * lado;
  const py = y + Math.cos(angulo) * lado;
  const giro = (angulo * 180) / Math.PI + 90;
  return `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${giro.toFixed(1)}) scale(${(pie * tamano).toFixed(2)} ${tamano.toFixed(2)})`;
}

/** Las huellas aparecen una tras otra; `parte` va de 0 a 1 y `total` está en segundos. */
const turno = (parte, total) => `style="--turno:${(parte * total).toFixed(2)}s"`;

/** Reparte huellas a lo largo de un camino. `tamano(y)` permite que se achiquen con la distancia. */
function caminar(camino, separacion, tamano) {
  const huellas = [];
  let falta = 0;
  for (let i = 1; i < camino.length; i++) {
    const [ax, ay] = camino[i - 1];
    const [bx, by] = camino[i];
    const largo = Math.hypot(bx - ax, by - ay);
    const angulo = Math.atan2(by - ay, bx - ax);
    let d = falta;
    while (d < largo) {
      const y = ay + ((by - ay) * d) / largo;
      huellas.push({ x: ax + ((bx - ax) * d) / largo, y, angulo, pie: huellas.length % 2 ? 1 : -1, tamano: tamano(y) });
      d += separacion * tamano(y);
    }
    falta = d - largo;
  }
  return huellas;
}

/** Redondea las esquinas de un camino (dos pasadas de Chaikin). */
function suavizar(puntos, pasadas = 2) {
  if (!pasadas) return puntos;
  const nuevos = [puntos[0]];
  for (let i = 1; i < puntos.length; i++) {
    const [ax, ay] = puntos[i - 1];
    const [bx, by] = puntos[i];
    nuevos.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
  }
  nuevos.push(puntos.at(-1));
  return suavizar(nuevos, pasadas - 1);
}

// ------------------------------------------------------- la montaña del ascenso

const CIMA = [372, 40];
const LADO_CLARO = [[36, 400], [92, 344], [132, 326], [184, 264], [214, 250], [264, 180], [294, 156], [328, 94], [346, 78], CIMA];
const LADO_OSCURO = [CIMA, [392, 68], [406, 94], [440, 130], [458, 168], [500, 208], [526, 252], [568, 290], [596, 334], [660, 400]];
const ARISTA = [CIMA, [365, 84], [384, 122], [370, 170], [398, 216], [382, 264], [412, 314], [398, 358], [424, 400]];
const LEJANAS = [[0, 400], [0, 292], [44, 252], [78, 270], [132, 204], [166, 230], [206, 186], [262, 244], [470, 250], [508, 164], [540, 194], [582, 142], [616, 184], [640, 168], [640, 400]];
const SENDERO = suavizar([[96, 366], [326, 346], [190, 292], [350, 250], [264, 200], [356, 168], [322, 130], [360, 104], [368, 54]]);
// Las huellas se ven más pequeñas cuanto más arriba están.
const HUELLAS = caminar(SENDERO, 23, (y) => 0.36 + 0.9 * (y / 400));

/** Una montaña con el sendero hasta la cima. `avance` va de 0 a 1. */
export function escena(avance) {
  const dadas = avance > 0 ? Math.max(2, Math.round(avance * HUELLAS.length)) : 0;
  const huellas = HUELLAS.map((p, i) => (i < dadas
    ? `<path class="huella dada" d="${SUELA}" transform="${pisar(p)}" ${turno(i / dadas, Math.min(1.4, dadas * 0.12))}/>`
    : `<path class="huella" d="${SUELA}" transform="${pisar(p)}"/>`));
  return dibujo(`<svg class="escena" viewBox="0 0 640 400" aria-hidden="true">
    <path class="monte-lejos" d="${trazo(LEJANAS)}Z"/>
    <path class="monte-sombra" d="${trazo([...LADO_OSCURO, ...ARISTA.slice(1).reverse()])}Z"/>
    <path class="monte-luz" d="${trazo([...LADO_CLARO, ...ARISTA.slice(1)])}Z"/>
    ${huellas.join('')}
    <g class="bandera ${avance >= 1 ? 'dada' : ''}"><path d="M372 42V12"/><path class="tela" d="M372 12L391 19 372 26Z"/></g>
  </svg>`);
}

// ----------------------------------------------------- el terreno de un capítulo

/** Cordillera lejana y ladera bajo la línea de la ruta. `curva` es el trazo de esa línea. */
export function terreno(curva, nodos, alto, semilla) {
  const ancho = nodos.length * 100;
  const [primero, ultimo] = [nodos[0], nodos.at(-1)];
  const lejos = [[0, alto], [0, primero.y - 30]];
  for (let x = 30, i = 0; x < ancho; x += 34 + 22 * Math.abs(Math.sin(i * 2.3 + semilla)), i++) {
    const suelo = primero.y + ((ultimo.y - primero.y) * x) / ancho;
    // Más alta a la izquierda, donde la ruta va baja y queda aire.
    const alzada = (i % 2 ? 62 : 30) * (1.05 - x / ancho) + 12 * Math.sin(i * 3.1 + semilla * 2);
    lejos.push([x, Math.max(6, suelo - alzada)]);
  }
  lejos.push([ancho, ultimo.y + 22], [ancho, alto]);
  return dibujo(`<svg class="terreno" viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="none" aria-hidden="true">
    <path class="monte-lejos" d="${trazo(lejos)}Z"/>
    <path class="monte-luz" d="M0 ${alto}L0 ${primero.y + 12}L${curva.slice(1)}L${ancho} ${ultimo.y + 34}L${ancho} ${alto}Z"/>
    <path class="filo" d="${curva}"/>
  </svg>`);
}

/** Huellas sobre la ruta. Cada punto trae `x` en porcentaje e `y` en píxeles, para que no se deformen. */
export function huellasDeRuta(puntos) {
  return dibujo(`<svg class="huellas-ruta" aria-hidden="true">${puntos.map((p, i) => `
    <svg x="${p.x.toFixed(2)}%" y="${p.y.toFixed(1)}" overflow="visible"><path class="huella dada" d="${SUELA}" transform="${pisar({ angulo: p.angulo, pie: i % 2 ? 1 : -1, tamano: 1 })}" ${turno(i / puntos.length, Math.min(1.4, puntos.length * 0.09))}/></svg>`).join('')}
  </svg>`);
}

// -------------------------------------------------------------- otros momentos

/** Cumbre con huellas que suben: acompaña un reto superado. */
export function ascensoCorto() {
  const camino = suavizar([[24, 150], [96, 132], [132, 104], [190, 86], [214, 52], [236, 34]]);
  const huellas = caminar(camino, 24, () => 0.86);
  return dibujo(`<svg class="logro-monte" viewBox="0 0 320 160" aria-hidden="true">
    <path class="fondo" d="M40 160L96 96 118 112 164 58 192 78 252 14 286 56 304 48 320 66V160Z"/>
    <path class="frente" d="M0 160L62 134 104 118 142 92 196 72 222 38 246 22 268 60 292 78 320 112V160Z"/>
    ${huellas.map((p, i) => `<path class="huella dada" d="${SUELA}" transform="${pisar(p)}" ${turno(i / huellas.length, 1.1)}/>`).join('')}
  </svg>`);
}

/** Cordillera al pie de todas las páginas. */
export const horizonte = () => dibujo(`<svg id="horizonte" viewBox="0 0 1440 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path class="monte-lejos" d="M0 170V92L70 60 118 84 206 22 262 66 318 48 402 100 486 58 540 82 640 26 706 74 768 56 860 104 948 50 1004 78 1096 14 1166 70 1218 52 1300 98 1372 62 1440 88V170Z"/>
  <path class="monte-luz" d="M0 170V126L96 96 168 118 276 78 352 116 452 98 566 132 674 90 742 114 846 84 934 124 1040 100 1142 134 1236 92 1318 118 1440 96V170Z"/>
  <path class="monte-sombra" d="M0 170V152L130 134 248 150 392 126 520 154 688 136 812 152 960 128 1096 154 1250 134 1440 150V170Z"/>
</svg>`);
