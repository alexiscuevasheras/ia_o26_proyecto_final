// Cinemática del avatar sin three.js (para poder probarla con node): vectores, una mano
// con proporciones y articulaciones humanas, y el codo que deja la muñeca menos doblada.
//
// Los 21 puntos de MediaPipe traen falanges de largo irreal (la proximal del índice sale
// más corta que la media) y a veces dedos doblados hacia el dorso. `anatomizar` mide de
// los datos solo los ángulos de cada articulación, los recorta a lo que una mano puede
// hacer y reconstruye la mano con huesos de largo fijo.

export const sumar = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const restar = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const escalar = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norma = (a) => Math.hypot(a[0], a[1], a[2]);
export const unitario = (a) => escalar(a, 1 / (norma(a) || 1));
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mezclar = (a, b, t) => sumar(a, escalar(restar(b, a), t));
export const medio = (a, b) => mezclar(a, b, 0.5);
export const espejo = (a) => [-a[0], a[1], a[2]];

/** La componente de `v` perpendicular a `eje` (unitario); `otro` si casi no queda nada. */
export function perpendicular(v, eje, otro) {
  const resto = restar(v, escalar(eje, punto(v, eje)));
  return norma(resto) > 1e-3 ? unitario(resto) : perpendicular(otro, eje, [0, 0, 1]);
}

const grados = (g) => (g * Math.PI) / 180;
const acotar = (v, bajo, alto) => Math.min(Math.max(v, bajo), alto);

/**
 * Marco propio de una mano derecha: x del meñique al índice, y de la muñeca al nudillo
 * del medio y z = x × y, que en una mano derecha sale por la palma.
 */
export function marcoMano(forma) {
  const y = unitario(restar(forma[9], forma[0]));
  const x = perpendicular(restar(forma[5], forma[17]), y, [1, 0, 0]);
  return [x, y, cruz(x, y)];
}

// ---------- Unir dos manos girando, no punto por punto (N12) ----------
// Mover cada punto en línea recta de una mano a otra que está girada toma el atajo por dentro
// del arco: a la mitad la mano sale aplastada. Aquí se separa el giro de la forma: el marco de
// la mano se interpola como rotación (slerp de cuaterniones) y la forma, en ese marco.

/** Cuaternión [w, x, y, z] de la rotación cuyas columnas son el marco [x, y, z]. */
export function cuaternionDeMarco([x, y, z]) {
  const traza = x[0] + y[1] + z[2];
  let q;
  if (traza > 0) {
    const s = 2 * Math.sqrt(traza + 1);
    q = [s / 4, (y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s];
  } else if (x[0] > y[1] && x[0] > z[2]) {
    const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]);
    q = [(y[2] - z[1]) / s, s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s];
  } else if (y[1] > z[2]) {
    const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]);
    q = [(z[0] - x[2]) / s, (y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s];
  } else {
    const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]);
    q = [(x[1] - y[0]) / s, (z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4];
  }
  const n = Math.hypot(...q);
  return q.map((v) => v / n);
}

/** El marco [x, y, z] (columnas de la rotación) del cuaternión unitario q. */
export function marcoDeCuaternion([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}

/** Interpolación esférica: el giro más corto de a a b, a velocidad constante. */
export function slerp(a, b, t) {
  let coseno = a.reduce((s, v, i) => s + v * b[i], 0);
  if (coseno < 0) { b = b.map((v) => -v); coseno = -coseno; } // q y −q son el mismo giro
  if (coseno > 0.9995) { // casi iguales: la recta (normalizada) ya es exacta
    const q = a.map((v, i) => v + (b[i] - v) * t);
    const n = Math.hypot(...q);
    return q.map((v) => v / n);
  }
  const angulo = Math.acos(coseno);
  const ka = Math.sin((1 - t) * angulo) / Math.sin(angulo);
  const kb = Math.sin(t * angulo) / Math.sin(angulo);
  return a.map((v, i) => ka * v + kb * b[i]);
}

/**
 * La mano a fracción t entre las manos a y b (21 puntos cada una, en el mundo): la muñeca
 * en línea recta, el marco por slerp y cada punto en ese marco. En t = 0 da a y en t = 1, b.
 */
export function mezclarMano(a, b, t) {
  if (!a || !b) return a ?? b;
  const [ma, mb] = [marcoMano(a), marcoMano(b)];
  const local = (mano, [x, y, z]) => mano.map((p) => {
    const d = restar(p, mano[0]);
    return [punto(d, x), punto(d, y), punto(d, z)];
  });
  const [la, lb] = [local(a, ma), local(b, mb)];
  const marco = marcoDeCuaternion(slerp(cuaternionDeMarco(ma), cuaternionDeMarco(mb), t));
  const muneca = mezclar(a[0], b[0], t);
  return la.map((p, i) => sumar(muneca, enMundo(marco, mezclar(p, lb[i], t))));
}

/**
 * Promedio ponderado de varias manos sin aplastarlas: los marcos se promedian como
 * cuaterniones (alineados al del medio y normalizados, exacto para giros chicos como los de
 * cuadros vecinos) y la forma, en el marco de cada mano. Las manos null no cuentan.
 */
export function promediarManos(manos, pesos) {
  const usadas = manos.map((m, i) => [m, pesos[i]]).filter(([m]) => m);
  if (!usadas.length) return null;
  const total = usadas.reduce((s, [, w]) => s + w, 0);
  const marcos = usadas.map(([m]) => marcoMano(m));
  const referencia = cuaternionDeMarco(marcos[Math.floor(marcos.length / 2)]);
  const q = [0, 0, 0, 0];
  const forma = usadas[0][0].map(() => [0, 0, 0]);
  let muneca = [0, 0, 0];
  usadas.forEach(([m, w], k) => {
    let qk = cuaternionDeMarco(marcos[k]);
    if (qk.reduce((s, v, i) => s + v * referencia[i], 0) < 0) qk = qk.map((v) => -v);
    qk.forEach((v, i) => { q[i] += (w / total) * v; });
    const [x, y, z] = marcos[k];
    m.forEach((p, i) => {
      const d = restar(p, m[0]);
      forma[i] = sumar(forma[i], escalar([punto(d, x), punto(d, y), punto(d, z)], w / total));
    });
    muneca = sumar(muneca, escalar(m[0], w / total));
  });
  const n = Math.hypot(...q);
  const marco = marcoDeCuaternion(q.map((v) => v / n));
  return forma.map((p) => sumar(muneca, enMundo(marco, p)));
}

// Mano derecha en su marco (x, y, z de `marcoMano`), en largos de palma (muñeca → nudillo
// del medio). Los nudillos y la base del pulgar son la mediana de las manos de
// animaciones.json; los largos de las falanges son proporciones anatómicas redondeadas
// (proximal > media > distal), porque las de MediaPipe no lo son.
const NUDILLOS = { 5: [0.16, 0.98, 0.03], 9: [0, 1, 0], 13: [-0.14, 0.95, 0.01], 17: [-0.27, 0.82, 0.04] };
const BASE_PULGAR = [0.21, 0.31, 0.12];
export const FALANGES = { 1: [0.45, 0.32, 0.26], 5: [0.4, 0.24, 0.18], 9: [0.44, 0.28, 0.19], 13: [0.41, 0.27, 0.19], 17: [0.32, 0.19, 0.17] };
export const DEDOS = [1, 5, 9, 13, 17]; // punto donde empieza cada dedo (el pulgar, en su base carpometacarpiana)

// Rangos de movimiento (grados): flexión hacia la palma positiva. Se dejan un poco
// cortos respecto a los máximos clínicos porque una mano relajada no llega a ellos.
export const LIMITES = {
  // abducción (abrir los dedos a los lados): ±15° recortaba 35 % de los dedos y juntaba la mano
  // como un mitón; una mano abierta llega a ~±25° (N12).
  nudillo: [-20, 90], abduccion: [-25, 25], medio: [0, 105], punta: [-5, 80],
  pulgarNudillo: [-10, 60], pulgarPunta: [-15, 80], pulgarCono: 55,
};
const PULGAR_NEUTRO = unitario([0.26, 0.88, 0.42]); // mediana de p1 → p2 en animaciones.json
const CENTRO_PALMA = [-0.05, 0.55, 0.15];

/** Los vectores del marco local pasados al mundo. */
function enMundo([x, y, z], v) {
  return sumar(sumar(escalar(x, v[0]), escalar(y, v[1])), escalar(z, v[2]));
}

/** Gira la base (f, n) del dedo `angulo` hacia la palma. */
function doblar(f, n, angulo) {
  const c = Math.cos(angulo);
  const s = Math.sin(angulo);
  return [sumar(escalar(f, c), escalar(n, s)), sumar(escalar(f, -s), escalar(n, c))];
}

/** Ángulo de flexión de `d` en la base (f, n): cuánto se inclina hacia n. */
const flexion = (d, f, n) => Math.atan2(punto(d, n), punto(d, f));

/**
 * Un dedo largo: del nudillo a la punta con los ángulos dados (radianes). `f` es la
 * dirección del metacarpiano y `n` la de la palma; devuelve los 3 puntos siguientes
 * y la normal de la palma en la falange distal (la uña va del otro lado).
 */
function construirDedo(base, f, n, angulos, largos) {
  const lado = cruz(f, n);
  const [nudillo, abduccion, ...resto] = angulos;
  let [d, normal] = doblar(f, n, nudillo);
  d = unitario(sumar(escalar(d, Math.cos(abduccion)), escalar(lado, Math.sin(abduccion))));
  normal = perpendicular(normal, d, n);
  const puntos = [sumar(base, escalar(d, largos[0]))];
  for (const [i, angulo] of resto.entries()) {
    [d, normal] = doblar(d, normal, angulo);
    puntos.push(sumar(puntos.at(-1), escalar(d, largos[i + 1])));
  }
  return { puntos, normal };
}

/** La dirección `d` dentro de un cono de `maximo` radianes alrededor de `eje`. */
function enCono(d, eje, maximo) {
  const angulo = Math.acos(acotar(punto(d, eje), -1, 1));
  if (angulo <= maximo) return d;
  const lado = perpendicular(d, eje, [1, 0, 0]);
  return sumar(escalar(eje, Math.cos(maximo)), escalar(lado, Math.sin(maximo)));
}

/** El pulgar: su metacarpiano sigue a los datos dentro de un cono; luego dos bisagras. */
function construirPulgar(base, metacarpiano, haciaPalma, angulos, largos) {
  const n = perpendicular(haciaPalma, metacarpiano, [0, 0, 1]);
  const dedo = construirDedo(sumar(base, escalar(metacarpiano, largos[0])), metacarpiano, n, [angulos[0], 0, angulos[1]],
    largos.slice(1));
  return { puntos: [sumar(base, escalar(metacarpiano, largos[0])), ...dedo.puntos], normal: dedo.normal };
}

/**
 * Recorta las flexiones a sus rangos sin perder cuánto se enrosca el dedo: MediaPipe
 * suele poner casi todo el doblez de un puño en la articulación del medio (≈ 145°) y
 * casi nada en el nudillo; lo que sobra de una articulación pasa a las que tienen margen,
 * primero al nudillo y luego a la punta.
 */
export function repartirFlexion(angulos, rangos) {
  const recortados = angulos.map((a, i) => acotar(a, rangos[i][0], rangos[i][1]));
  let sobra = angulos.reduce((s, a) => s + a, 0) - recortados.reduce((s, a) => s + a, 0);
  for (const i of [0, 2, 1]) {
    if (sobra <= 0) break;
    const paso = Math.min(sobra, rangos[i][1] - recortados[i]);
    recortados[i] += paso;
    sobra -= paso;
  }
  return recortados;
}

/** Ángulos de un dedo largo en los datos `P` (puntos b..b+3): [nudillo, abducción, medio, punta]. */
function angulosDeDedo(P, b, f, n) {
  const lado = cruz(f, n);
  const segmento = (i) => unitario(restar(P[b + i + 1], P[b + i]));
  const proximal = segmento(0);
  const nudillo = flexion(proximal, f, n);
  const abduccion = Math.asin(acotar(punto(proximal, lado), -1, 1));
  const normal = perpendicular(doblar(f, n, nudillo)[1], proximal, n);
  const intermedia = flexion(segmento(1), proximal, normal);
  const [g, m] = doblar(proximal, normal, intermedia);
  const punta = flexion(segmento(2), g, m);
  const L = LIMITES;
  const rango = (nombre) => L[nombre].map(grados);
  const [n1, n2, n3] = repartirFlexion([nudillo, intermedia, punta], [rango("nudillo"), rango("medio"), rango("punta")]);
  // Los tendones acoplan la punta con la articulación del medio (≈ 2/3 de su flexión);
  // MediaPipe casi nunca dobla la punta y los dedos enroscados se ven como garras.
  const acoplada = Math.min(Math.max(n3, (2 / 3) * n2), rango("punta")[1]);
  return [n1, acotar(abduccion, ...rango("abduccion")), n2, acoplada];
}

/** Mano derecha reconstruida en el marco `ejes`, con la muñeca en `origen` y la palma de `palma` metros. */
function construirMano(origen, ejes, palma, angulos, metacarpianoPulgar) {
  const lugar = (v) => sumar(origen, escalar(enMundo(ejes, v), palma));
  const z = ejes[2];
  const puntos = new Array(21);
  const palmares = new Array(5);
  puntos[0] = origen;
  puntos[1] = lugar(BASE_PULGAR);
  const haciaPalma = restar(lugar(CENTRO_PALMA), puntos[1]);
  const pulgar = construirPulgar(puntos[1], metacarpianoPulgar, haciaPalma, angulos[1], FALANGES[1].map((l) => l * palma));
  pulgar.puntos.forEach((p, i) => { puntos[2 + i] = p; });
  palmares[0] = pulgar.normal;
  DEDOS.slice(1).forEach((b, k) => {
    puntos[b] = lugar(NUDILLOS[b]);
    const f = unitario(restar(puntos[b], origen));
    const dedo = construirDedo(puntos[b], f, perpendicular(z, f, ejes[1]), angulos[b], FALANGES[b].map((l) => l * palma));
    dedo.puntos.forEach((p, i) => { puntos[b + 1 + i] = p; });
    palmares[k + 1] = dedo.normal;
  });
  return { puntos, palmares };
}

/**
 * Mano anatómica a partir de 21 puntos de una mano (derecha si `derecha`). Conserva la
 * posición de la muñeca, la orientación de la palma y la postura de cada dedo, con la
 * palma de `palma` metros. Devuelve {puntos, palmares}: los 21 puntos y, por dedo
 * (pulgar a meñique), la normal de la palma en la falange distal.
 */
export function anatomizar(datos, { derecha, palma }) {
  if (!derecha) {
    const reflejada = anatomizar(datos.map(espejo), { derecha: true, palma });
    return { puntos: reflejada.puntos.map(espejo), palmares: reflejada.palmares.map(espejo) };
  }
  const ejes = marcoMano(datos);
  const [, , z] = ejes;
  const P = datos.map((p) => restar(p, datos[0]));
  const angulos = {};
  for (const b of DEDOS.slice(1)) {
    const f = unitario(enMundo(ejes, NUDILLOS[b]));
    angulos[b] = angulosDeDedo(P, b, f, perpendicular(z, f, ejes[1]));
  }
  const neutro = enMundo(ejes, PULGAR_NEUTRO);
  const metacarpiano = enCono(unitario(restar(P[2], P[1])), neutro, grados(LIMITES.pulgarCono));
  const n = perpendicular(restar(enMundo(ejes, CENTRO_PALMA), enMundo(ejes, BASE_PULGAR)), metacarpiano, z);
  const proximal = unitario(restar(P[3], P[2]));
  const nudilloPulgar = flexion(proximal, metacarpiano, n);
  const m = perpendicular(doblar(metacarpiano, n, nudilloPulgar)[1], proximal, n);
  const puntaPulgar = flexion(unitario(restar(P[4], P[3])), proximal, m);
  angulos[1] = [
    acotar(nudilloPulgar, grados(LIMITES.pulgarNudillo[0]), grados(LIMITES.pulgarNudillo[1])),
    acotar(puntaPulgar, grados(LIMITES.pulgarPunta[0]), grados(LIMITES.pulgarPunta[1])),
  ];
  return construirMano(datos[0], ejes, palma, angulos, metacarpiano);
}

/** Mano derecha relajada (dedos un poco doblados) en su propio marco: muñeca en el origen. */
export function manoRelajada(palma) {
  const ejes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const angulos = { 1: [grados(15), grados(20)] };
  DEDOS.slice(1).forEach((b, k) => { angulos[b] = [grados(18 + 6 * k), 0, grados(28 + 6 * k), grados(15)]; });
  return construirMano([0, 0, 0], ejes, palma, angulos, PULGAR_NEUTRO).puntos;
}

// ---------- Codo ----------

const MUESTRAS_CODO = 48;
const DOBLEZ_LIBRE = grados(45); // la muñeca se dobla esto sin que se note forzada
const CODO_AFUERA = 0.12; // m: más cerca del centro del pecho, el codo se ve encogido

/**
 * Codo de un brazo de largos `brazo` y `antebrazo` que deja la muñeca en `muneca`. Con
 * hombro y muñeca fijos el codo puede estar en cualquier punto de un círculo; se elige
 * el que deja el antebrazo más alineado con la mano (`ejeMano`, de la muñeca hacia los
 * dedos), sin subir el codo sobre el hombro, meterlo en el torso ni juntarlo al centro
 * del pecho, cerca del polo natural (abajo y afuera; su x dice qué lado es afuera) y
 * del codo del cuadro anterior (`alfaAnterior`).
 * Devuelve {codo, alfa}.
 */
export function codoNatural({ hombro, muneca, ejeMano, brazo, antebrazo, polo, alfaAnterior = null, torso }) {
  const hacia = restar(muneca, hombro);
  const d = acotar(norma(hacia), Math.abs(brazo - antebrazo) + 1e-3, brazo + antebrazo - 1e-3);
  const u = unitario(hacia);
  const coseno = (brazo ** 2 + d ** 2 - antebrazo ** 2) / (2 * brazo * d);
  const centro = sumar(hombro, escalar(u, brazo * coseno));
  const radio = brazo * Math.sqrt(Math.max(0, 1 - coseno ** 2));
  const v1 = perpendicular(polo, u, [0, -1, 0]);
  const v2 = cruz(u, v1);
  const enCirculo = (alfa) => sumar(centro, escalar(sumar(escalar(v1, Math.cos(alfa)), escalar(v2, Math.sin(alfa))), radio));
  const puntaje = (alfa) => {
    const codo = enCirculo(alfa);
    const doblez = Math.acos(acotar(punto(unitario(restar(muneca, codo)), ejeMano), -1, 1));
    let costo = Math.max(0, doblez - DOBLEZ_LIBRE) ** 2 + 0.3 * alfa ** 2;
    if (alfaAnterior !== null) costo += 0.6 * Math.atan2(Math.sin(alfa - alfaAnterior), Math.cos(alfa - alfaAnterior)) ** 2;
    costo += 4000 * Math.max(0, codo[1] - hombro[1]) ** 2;
    costo += 60 * Math.max(0, CODO_AFUERA - codo[0] * Math.sign(polo[0])) ** 2;
    if (torso && Math.abs(codo[0]) < torso.ancho && codo[2] < torso.frente && codo[1] > torso.abajo) {
      costo += 4 + 200 * (torso.frente - codo[2]) ** 2;
    }
    return costo;
  };
  let mejor = 0;
  let menor = Infinity;
  for (let i = 0; i < MUESTRAS_CODO; i++) {
    const alfa = -Math.PI + (2 * Math.PI * i) / MUESTRAS_CODO;
    const costo = puntaje(alfa);
    if (costo < menor) [mejor, menor] = [alfa, costo];
  }
  return { codo: enCirculo(mejor), alfa: mejor };
}

// ---------- Muñeca ----------

// Ángulo máximo entre el antebrazo y el eje de la mano (muñeca → nudillo del medio). Una
// muñeca real llega a ~80° de flexión y ~70° de extensión; con MediaPipe la orientación
// de la mano a veces sale volteada y el avatar doblaba la muñeca 120° o más.
export const MUNECA_MAXIMA = grados(70);

/** v girado `angulo` alrededor de `eje` (unitario), fórmula de Rodrigues. */
function girar(v, eje, angulo) {
  const [c, s] = [Math.cos(angulo), Math.sin(angulo)];
  return sumar(sumar(escalar(v, c), escalar(cruz(eje, v), s)), escalar(eje, punto(eje, v) * (1 - c)));
}

/**
 * La mano anatómica ({puntos, palmares}) girada en la muñeca lo justo para que no se doble
 * más de `maximo` respecto al antebrazo (de `codo` a `muneca`). La forma no cambia.
 */
export function limitarMuneca(mano, codo, muneca, maximo = MUNECA_MAXIMA) {
  const antebrazo = unitario(restar(muneca, codo));
  const eje = unitario(restar(mano.puntos[9], mano.puntos[0]));
  const doblez = Math.acos(acotar(punto(antebrazo, eje), -1, 1));
  if (doblez <= maximo) return mano;
  // Girar alrededor de eje × antebrazo acerca el eje al antebrazo; si son opuestos, cualquier perpendicular.
  const giro = perpendicular(cruz(eje, antebrazo), eje, [0, 0, 1]);
  const exceso = doblez - maximo;
  const enMuneca = (p) => sumar(mano.puntos[0], girar(restar(p, mano.puntos[0]), giro, exceso));
  return { ...mano, puntos: mano.puntos.map(enMuneca), palmares: mano.palmares.map((n) => girar(n, giro, exceso)) };
}

// ---------- Giro del antebrazo (N12) ----------

// Cuánto puede girar el antebrazo desde la posición neutra (pulgar arriba, como al dar la
// mano): ~85° hacia la palma abajo (pronación) y ~90° hacia la palma arriba (supinación).
// limitarMuneca solo acota cuánto se DOBLA la muñeca; sin esto, la orientación ruidosa de las
// fotos de UAEMex hacía girar la mano sobre su muñeca vueltas completas (HACER).
export const GIRO_ANTEBRAZO = grados(90);

/**
 * La normal de la palma que tendría la mano en giro neutro: paralela al eje del codo
 * (hombro → codo × codo → muñeca), hacia el centro del cuerpo. Con el brazo casi recto el
 * eje del codo no está definido y se usa la dirección hacia el centro del cuerpo.
 */
function palmaNeutra(hombro, codo, muneca) {
  const brazo = unitario(restar(codo, hombro));
  const antebrazo = unitario(restar(muneca, codo));
  const haciaElCentro = [-Math.sign(hombro[0]) || 1, 0, 0];
  const eje = cruz(brazo, antebrazo);
  if (norma(eje) < 0.15) return perpendicular(haciaElCentro, antebrazo, [0, 0, 1]);
  // En el brazo derecho (x < 0) brazo × antebrazo apunta hacia afuera; en el izquierdo, hacia adentro.
  return unitario(escalar(eje, Math.sign(hombro[0]) || 1));
}

/** La normal que sale por la palma de una mano de 21 puntos (derecha o izquierda). */
function normalDePalma(puntos, derecha) {
  const z = marcoMano(puntos)[2]; // sale por la palma en una mano derecha, por el dorso en una izquierda
  return derecha ? z : escalar(z, -1);
}

/** Giro del antebrazo (radianes, en (−π, π]) respecto al neutro; el signo depende del brazo. */
export function giroDeAntebrazo(puntos, { hombro, codo, muneca, derecha }) {
  const f = unitario(restar(muneca, codo));
  const neutra = palmaNeutra(hombro, codo, muneca);
  const palma = perpendicular(normalDePalma(puntos, derecha), f, neutra);
  return Math.atan2(punto(cruz(neutra, palma), f), punto(neutra, palma));
}

/**
 * La mano anatómica ({puntos, palmares}) girada sobre el eje del antebrazo para que su giro
 * no pase de `maximo`. No se recorta en el límite (pasar de +180° a −180° haría saltar la
 * mano de un tope al otro): se refleja en él, así que un giro de 120° queda en 60° y uno de
 * 180°, en 0°, y la mano se mueve siempre de forma continua. La forma no cambia.
 */
export function limitarGiro(mano, brazo, maximo = GIRO_ANTEBRAZO) {
  const giro = giroDeAntebrazo(mano.puntos, brazo);
  if (Math.abs(giro) <= maximo) return mano;
  const corregir = Math.sign(giro) * 2 * maximo - 2 * giro; // de giro a sign·2·máximo − giro
  const f = unitario(restar(brazo.muneca, brazo.codo));
  const base = mano.puntos[0];
  return {
    ...mano,
    puntos: mano.puntos.map((p) => sumar(base, girar(restar(p, base), f, corregir))),
    palmares: mano.palmares.map((n) => girar(n, f, corregir)),
  };
}

// ---------- Contacto entre manos ----------

// Distancia mínima entre el esqueleto de una mano y el de la otra: un dedo del avatar mide
// hasta 0.13 palmas de radio y la palma 0.13 de medio grosor (palma de 0.105), así que un
// dedo toca la otra palma a ~0.028; con poco más quedan juntas sin atravesarse.
export const DISTANCIA_ENTRE_MANOS = 0.03;
const HUESOS = [0, 5, 9, 13, 17].flatMap((base) => {
  const dedo = base === 0 ? [0, 1, 2, 3, 4] : [0, base, base + 1, base + 2, base + 3];
  return dedo.slice(1).map((b, i) => [dedo[i], b]);
});

const BORDE_PALMA = [0, 1, 5, 9, 13, 17];

/**
 * Los puntos de la mano, el medio de cada hueso y el interior de la palma: con solo las
 * articulaciones, un dedo de la otra mano cruzaba entre dos o se hundía en la palma.
 */
function muestrasDeMano(puntos) {
  const centro = escalar(BORDE_PALMA.map((i) => puntos[i]).reduce(sumar, [0, 0, 0]), 1 / BORDE_PALMA.length);
  const palma = BORDE_PALMA.flatMap((i) => [centro, mezclar(centro, puntos[i], 0.5)]);
  return [...puntos, ...HUESOS.map(([a, b]) => medio(puntos[a], puntos[b])), ...palma];
}

function distanciaMinima(a, b) {
  let minimo = Infinity;
  for (const p of a) for (const q of b) minimo = Math.min(minimo, norma(restar(p, q)));
  return minimo;
}

const centroDe = (puntos) => escalar(puntos.reduce(sumar, [0, 0, 0]), 1 / puntos.length);

/**
 * Desplazamientos [da, db] que separan dos manos (21 puntos cada una) hasta que queden a
 * `minimo`: MediaPipe casi no mide profundidad y, cuando las manos se tocan en la seña
 * (AYUDAR, juntar palmas), el avatar las dibujaba una dentro de la otra. Cada mano se mueve
 * la mitad, sobre la recta entre sus centros (en profundidad si coinciden), así se siguen
 * tocando pero sin atravesarse. Manos ya separadas no se mueven.
 */
export function separarManos(a, b, minimo = DISTANCIA_ENTRE_MANOS) {
  const [ma, mb] = [muestrasDeMano(a), muestrasDeMano(b)];
  const entreCentros = restar(centroDe(a), centroDe(b));
  const direccion = norma(entreCentros) > 1e-6 ? unitario(entreCentros) : [0, 0, 1];
  let empuje = 0;
  for (let paso = 0; paso < 12; paso++) {
    const mover = escalar(direccion, empuje / 2);
    const falta = minimo - distanciaMinima(ma.map((p) => sumar(p, mover)), mb.map((q) => restar(q, mover)));
    if (falta <= 1e-4) break;
    empuje += falta;
  }
  return [escalar(direccion, empuje / 2), escalar(direccion, -empuje / 2)];
}

/**
 * Desplazamiento que saca una mano (21 puntos) de un elipsoide ({centro, ejes, radios}, ejes
 * unitarios): con la profundidad de MediaPipe, en COMER o ESCUCHAR la mano del avatar se
 * hundía en la cara. La mano se aparta del centro hacia donde ya está, lo justo para quedar
 * a `margen` de la superficie: sigue tocando la boca o la oreja, por fuera.
 */
export function fueraDeElipsoide(puntos, { centro, ejes, radios }, margen = DISTANCIA_ENTRE_MANOS / 2) {
  const muestras = muestrasDeMano(puntos);
  const r = radios.map((v) => v + margen);
  // Qué tan adentro: < 1 si el punto está dentro del elipsoide agrandado.
  const alcance = (q) => Math.hypot(...ejes.map((e, i) => punto(restar(q, centro), e) / r[i]));
  const desde = restar(centroDe(puntos), centro);
  const direccion = norma(desde) > 1e-6 ? unitario(desde) : ejes[2];
  let empuje = 0;
  for (let paso = 0; paso < 12; paso++) {
    const mover = escalar(direccion, empuje);
    const adentro = 1 - Math.min(...muestras.map((q) => alcance(sumar(q, mover))));
    if (adentro <= 1e-3) break;
    empuje += adentro * Math.min(...r);
  }
  return escalar(direccion, empuje);
}
