// Dibujos de la página de señas: el esqueleto sobre el video y las matrices de la red.

// Hombros, brazos y caderas de PoseLandmarker (la cara no se dibuja).
const HUESOS_CUERPO = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];

function color(nombre) {
  return getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
}

function lineas(ctx, puntos, pares, aPixeles) {
  ctx.beginPath();
  for (const [a, b] of pares) {
    if (!puntos[a] || !puntos[b]) continue;
    const [x0, y0] = aPixeles(puntos[a]);
    const [x1, y1] = aPixeles(puntos[b]);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  }
  ctx.stroke();
}

/**
 * cuadro: { cuerpo, manos: [brazo izquierdo, brazo derecho] } con x, y en [0, 1].
 * dominante: índice de la mano dominante, que se pinta con el color de acento.
 */
export function dibujarEscena(canvas, cuadro, conexionesMano, dominante) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!cuadro) return;
  const aPixeles = ([x, y]) => [x * canvas.width, y * canvas.height];
  if (cuadro.cuerpo) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 4;
    lineas(ctx, cuadro.cuerpo, HUESOS_CUERPO, aPixeles);
  }
  const pares = conexionesMano.map(({ start, end }) => [start, end]);
  cuadro.manos.forEach((mano, i) => {
    if (!mano) return;
    ctx.strokeStyle = ctx.fillStyle = i === dominante ? color("--acento") : "#f2a33a";
    ctx.lineWidth = 3;
    lineas(ctx, mano, pares, aPixeles);
    for (const p of mano) {
      const [x, y] = aPixeles(p);
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
}

/**
 * Pinta una matriz como mapa de color: una columna por momento t, una fila por número. Cada fila se
 * escala a su propio rango para que se vea cómo cambia en el tiempo. `grupos` etiqueta bloques de filas
 * a la izquierda ([{nombre, filas, partes: [{nombre, filas}]}]) y separa los bloques con una línea.
 */
export function pintarMatriz(canvas, columnas, { grupos = [], alto = 3 } = {}) {
  const T = columnas.length;
  const filas = columnas[0].length;
  const ancho = 34, margenIzq = grupos.length ? 190 : 12, margenSup = 34, margenInf = 12;
  canvas.width = margenIzq + T * ancho + 12;
  canvas.height = margenSup + filas * alto + margenInf;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < filas; i++) {
    const fila = columnas.map((c) => c[i]);
    const min = Math.min(...fila);
    const rango = Math.max(...fila) - min;
    fila.forEach((v, t) => {
      ctx.fillStyle = rango < 1e-9 ? "#dfe3ea" : colorDe((v - min) / rango); // gris: no cambia en toda la seña
      ctx.fillRect(margenIzq + t * ancho, margenSup + i * alto, ancho - 1, alto);
    });
  }
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillStyle = "#333";
  ctx.textAlign = "center";
  for (let t = 0; t < T; t++) ctx.fillText(String(t + 1), margenIzq + t * ancho + ancho / 2, margenSup - 8);
  ctx.textAlign = "left";
  ctx.fillText("inicio", margenIzq, 12);
  ctx.textAlign = "right";
  ctx.fillText("fin  →", margenIzq + T * ancho, 12);
  let fila = 0;
  grupos.forEach((g, k) => {
    const y0 = margenSup + fila * alto, y1 = y0 + g.filas * alto;
    if (k > 0) {
      ctx.fillStyle = "#e4572e";
      ctx.fillRect(margenIzq - 6, y0 - 1, T * ancho + 12, 2);
    }
    ctx.fillStyle = "#14213d";
    ctx.textAlign = "left";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(g.nombre, 8, y0 + 14);
    ctx.font = "12px system-ui, sans-serif";
    let sub = fila;
    for (const parte of g.partes ?? []) {
      const ys = margenSup + sub * alto;
      ctx.fillStyle = "#555";
      ctx.fillText(parte.nombre, 22, Math.min(Math.max(ys + (parte.filas * alto) / 2 + 4, y0 + 30), y1 - 2));
      sub += parte.filas;
    }
    fila += g.filas;
  });
}

/** De 0 a 1: azul oscuro → verde azulado → amarillo (más claro, valor más alto). */
function colorDe(v) {
  const paradas = [[11, 29, 81], [42, 157, 143], [249, 199, 79]];
  const x = Math.min(Math.max(v, 0), 1) * (paradas.length - 1);
  const i = Math.min(Math.floor(x), paradas.length - 2), f = x - i;
  const c = paradas[i].map((a, k) => Math.round(a + f * (paradas[i + 1][k] - a)));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}
