// N18 · Que nada se atraviese: un solo modelo de choques con las piezas como las dibuja avatar.js (las
// medidas salen de cuerpo.js), sin three.js. Lo usan el avatar, para separar las piezas al preparar cada
// clip y cada transición, y herramientas/medir_cruces.mjs, para medir lo dibujado.
//
// Cada pieza que se mueve (brazo, antebrazo, mano) es una lista de «primitivas»: segmentos con radio que
// cambia en línea recta de un extremo al otro {a, b, ra, rb} (una esfera es a = b). Así son los cilindros
// con esferas en las uniones de avatar.js y las falanges que se afinan. Los volúmenes de la palma son
// elipsoides: se rellenan con esferas inscritas (quedan por dentro, así que la profundidad que se mide es
// un poco menor que la real, nunca mayor; con `paso` más chico, más exacta).
//
// Las piezas fijas grandes (torso, pantalón, cuello y cabeza) se miden con su distancia con signo
// (negativa adentro). Profundidad de un par = cuánto habría que separar las dos piezas para que solo se
// toquen (r1 + r2 − distancia entre ejes, lo más que da entre todas sus primitivas). ≤ 0: no se tocan.
import { codoCercano, codoEnAlfa, cruz, escalar, espejo, marcoMano, mezclar, norma, perpendicular, punto, restar, sumar, unitario, DEDOS } from "./cinematica.js";
import {
  APLANADO_TORSO, BRAZO, CUELLO, FINO, PERFIL_PANTALON, PERFIL_TORSO, PIEZAS_CABEZA, RADIO_DEDO, RADIO_NUDILLOS, VOLUMENES_PALMA,
} from "./cuerpo.js";

const acotar = (v, a, b) => Math.min(Math.max(v, a), b);

// ---------- Distancias entre segmentos ----------

/** Parámetros (s, t) ∈ [0,1]² de los puntos más cercanos entre los segmentos p1q1 y p2q2. */
export function cercanosEntreSegmentos(p1, q1, p2, q2) {
  const d1 = restar(q1, p1);
  const d2 = restar(q2, p2);
  const r = restar(p1, p2);
  const a = punto(d1, d1);
  const e = punto(d2, d2);
  const f = punto(d2, r);
  const EPS = 1e-12;
  if (a <= EPS && e <= EPS) return [0, 0];
  if (a <= EPS) return [0, acotar(f / e, 0, 1)];
  const c = punto(d1, r);
  if (e <= EPS) return [acotar(-c / a, 0, 1), 0];
  const b = punto(d1, d2);
  const den = a * e - b * b;
  let s = den > EPS ? acotar((b * f - c * e) / den, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = acotar(-c / a, 0, 1); } else if (t > 1) { t = 1; s = acotar((b - c) / a, 0, 1); }
  return [s, t];
}

export const prim = (a, b, ra, rb = ra) => ({ a, b, ra, rb });
export const esfera = (c, r) => ({ a: c, b: c, ra: r, rb: r });

/** Profundidad entre dos primitivas {a, b, ra, rb} (positiva si se hunden). */
export function profundidadPrimitivas(P, Q) {
  const [s, t] = cercanosEntreSegmentos(P.a, P.b, Q.a, Q.b);
  const d = norma(restar(mezclar(P.a, P.b, s), mezclar(Q.a, Q.b, t)));
  return P.ra + (P.rb - P.ra) * s + Q.ra + (Q.rb - Q.ra) * t - d;
}

/** Esfera que envuelve una lista de primitivas: {c, r}. */
function envolvente(prims) {
  const centros = prims.map((p) => mezclar(p.a, p.b, 0.5));
  const c = escalar(centros.reduce(sumar, [0, 0, 0]), 1 / centros.length);
  let r = 0;
  prims.forEach((p, i) => { r = Math.max(r, norma(restar(centros[i], c)) + norma(restar(p.b, p.a)) / 2 + Math.max(p.ra, p.rb)); });
  return { c, r };
}

/** La esfera que envuelve una primitiva. */
function envolventeDe(p) {
  const c = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2];
  return { c, r: Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) / 2 + Math.max(p.ra, p.rb) };
}

/** Una pieza: sus primitivas, cada una con su esfera envolvente, y la envolvente de todas. */
export function pieza(nombre, prims) {
  if (!prims.length) return { nombre, prims, env: { c: [0, 0, 0], r: -Infinity } };
  let c = [0, 0, 0];
  for (const p of prims) {
    p.env = envolventeDe(p);
    c = [c[0] + p.env.c[0], c[1] + p.env.c[1], c[2] + p.env.c[2]];
  }
  c = escalar(c, 1 / prims.length);
  let r = 0;
  for (const p of prims) r = Math.max(r, norma(restar(p.env.c, c)) + p.env.r);
  return { nombre, prims, env: { c, r } };
}

/** La pieza movida `d` (sin volver a calcular sus primitivas). */
export function trasladarPieza(pz, d) {
  if (!pz) return pz;
  const mover = (q) => [q[0] + d[0], q[1] + d[1], q[2] + d[2]];
  return {
    nombre: pz.nombre, env: { c: mover(pz.env.c), r: pz.env.r },
    prims: pz.prims.map((p) => ({ a: mover(p.a), b: p.a === p.b ? null : mover(p.b), ra: p.ra, rb: p.rb, env: { c: mover(p.env.c), r: p.env.r } })).map((p) => (p.b ? p : { ...p, b: p.a })),
  };
}

/** Profundidad máxima entre dos piezas (−Infinity si ni sus envolventes se tocan). */
export function profundidadPiezas(A, B) {
  return contactoPiezas(A, B).prof;
}

/**
 * El contacto más hondo entre dos piezas: {prof, normal, punto, s} con `normal` unitaria de B hacia A
 * (hacia donde hay que mover A para separarlas) y `s`, en qué fracción de su primitiva queda el punto de
 * A (para saber cuánto lo mueve la muñeca). Si los ejes se cruzan (distancia ~0), la normal es la
 * perpendicular a los dos ejes, del lado de A respecto al centro de B.
 */
export function contactoPiezas(A, B) {
  const salida = { prof: -Infinity, normal: null, punto: null, s: 0, t: 0, primA: null, primB: null, puntoA: null, puntoB: null };
  const lejos = (a, b) => {
    const [dx, dy, dz] = [a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]];
    return dx * dx + dy * dy + dz * dz > (a.r + b.r) * (a.r + b.r);
  };
  if (lejos(A.env, B.env)) return salida;
  for (const P of A.prims) {
    if (lejos(P.env, B.env)) continue;
    for (const Q of B.prims) {
      if (lejos(P.env, Q.env)) continue;
      const [s, t] = cercanosEntreSegmentos(P.a, P.b, Q.a, Q.b);
      const pa = mezclar(P.a, P.b, s);
      const qb = mezclar(Q.a, Q.b, t);
      const entre = restar(pa, qb);
      const d = norma(entre);
      const prof = P.ra + (P.rb - P.ra) * s + Q.ra + (Q.rb - Q.ra) * t - d;
      if (prof <= salida.prof) continue;
      let normal;
      if (d > 1e-4) normal = escalar(entre, 1 / d);
      else {
        const perp = cruz(restar(P.b, P.a), restar(Q.b, Q.a));
        normal = norma(perp) > 1e-9 ? unitario(perp) : unitario(restar(A.env.c, B.env.c));
        if (punto(normal, restar(A.env.c, B.env.c)) < 0) normal = escalar(normal, -1);
      }
      Object.assign(salida, { prof, normal, punto: mezclar(pa, qb, 0.5), s, t, primA: P, primB: Q, puntoA: pa, puntoB: qb });
    }
  }
  return salida;
}

// ---------- Distancia con signo a un elipsoide ----------

/**
 * Distancia con signo de q (en el marco del elipsoide, centrado en el origen) a la superficie del
 * elipsoide de semiejes e. Negativa adentro. Exacta, por bisección (Eberly, «Distance from a point to an
 * ellipsoid»): para medir.
 */
export function sdElipsoide(q, e) {
  const orden = [0, 1, 2].sort((i, j) => e[j] - e[i]);
  const E = orden.map((i) => e[i]);
  const Y = orden.map((i) => Math.max(Math.abs(q[i]), 1e-10));
  const z = Y.map((y, i) => y / E[i]);
  const g = z[0] ** 2 + z[1] ** 2 + z[2] ** 2 - 1;
  if (Math.abs(g) < 1e-12) return 0;
  const r0 = (E[0] / E[2]) ** 2;
  const r1 = (E[1] / E[2]) ** 2;
  const n0 = r0 * z[0];
  const n1 = r1 * z[1];
  let s0 = z[2] - 1;
  let s1 = g < 0 ? 0 : Math.hypot(n0, n1, z[2]) - 1;
  let s = 0;
  for (let it = 0; it < 120; it++) {
    s = (s0 + s1) / 2;
    if (s === s0 || s === s1) break;
    const h = (n0 / (s + r0)) ** 2 + (n1 / (s + r1)) ** 2 + (z[2] / (s + 1)) ** 2 - 1;
    if (h > 0) s0 = s; else if (h < 0) s1 = s; else break;
  }
  const x = [(r0 * Y[0]) / (s + r0), (r1 * Y[1]) / (s + r1), Y[2] / (s + 1)];
  const d = Math.hypot(x[0] - Y[0], x[1] - Y[1], x[2] - Y[2]);
  return g < 0 ? -d : d;
}

/** Distancia con signo aproximada a un elipsoide (|u| − 1 entre su gradiente): exacta en la superficie, rápida. */
export function sdElipsoideRapida(q, e) {
  const u0 = q[0] / e[0];
  const u1 = q[1] / e[1];
  const u2 = q[2] / e[2];
  const alcance = Math.hypot(u0, u1, u2);
  if (alcance < 1e-9) return -Math.min(...e);
  const gradiente = Math.hypot(u0 / e[0], u1 / e[1], u2 / e[2]) / alcance;
  return (alcance - 1) / gradiente;
}

/** Esferas inscritas que rellenan un elipsoide de semiejes e (en su marco), en una rejilla de `paso`: [{c, r}]. */
export function esferasInscritas(e, paso) {
  const orden = [0, 1, 2].sort((i, j) => e[j] - e[i]);
  const [i0, i1] = orden; // el plano de los dos ejes mayores
  const salida = [];
  const n0 = Math.max(1, Math.round((2 * e[i0]) / paso));
  const n1 = Math.max(1, Math.round((2 * e[i1]) / paso));
  for (let a = 0; a <= n0; a++) {
    for (let b = 0; b <= n1; b++) {
      const c = [0, 0, 0];
      c[i0] = -e[i0] + (2 * e[i0] * a) / n0;
      c[i1] = -e[i1] + (2 * e[i1] * b) / n1;
      const d = -sdElipsoide(c, e);
      if (d > 0.15 * Math.min(...e)) salida.push({ c, r: d });
    }
  }
  return salida;
}

// ---------- Torso y pantalón: sólidos de revolución aplanados de frente a atrás ----------

/** Radio del perfil a la altura v (el perfil sube de abajo hacia arriba), o null fuera de él. */
function radioDelPerfil(v, perfil) {
  for (let i = 1; i + 1 < perfil.length; i++) {
    const [a0, a1] = perfil[i];
    const [b0, b1] = perfil[i + 1];
    if (v >= a1 && v <= b1 && b1 > a1) return a0 + ((b0 - a0) * (v - a1)) / (b1 - a1);
  }
  return null;
}

/**
 * Distancia con signo en 2D de (ρ, v) a un perfil de revolución [[r, y], ...] cerrado por el eje.
 * Devuelve {d, dir}: dir = (dρ, dv) unitario hacia afuera desde el punto más cercano del perfil.
 */
function sdPerfil(rho, v, perfil) {
  let mejor = Infinity;
  let dir = [1, 0];
  for (let i = 0; i + 1 < perfil.length; i++) {
    const [a0, a1] = perfil[i];
    const [b0, b1] = perfil[i + 1];
    const e0 = b0 - a0;
    const e1 = b1 - a1;
    const t = acotar(((rho - a0) * e0 + (v - a1) * e1) / Math.max(e0 * e0 + e1 * e1, 1e-12), 0, 1);
    const w0 = rho - (a0 + e0 * t);
    const w1 = v - (a1 + e1 * t);
    const d = Math.hypot(w0, w1);
    if (d < mejor) { mejor = d; dir = d > 1e-12 ? [w0 / d, w1 / d] : [1, 0]; }
  }
  // adentro: entre la altura de abajo y la de arriba, y más cerca del eje que el perfil a esa altura (el
  // perfil sube de abajo hacia arriba sin regresar)
  const r = v >= perfil[0][1] && v <= perfil.at(-1)[1] ? radioDelPerfil(v, perfil) : null;
  const dentro = r !== null && rho < r;
  return dentro ? { d: -mejor, dir: [-dir[0], -dir[1]] } : { d: mejor, dir };
}

/**
 * Distancia con signo (aproximada a primer orden, exacta de frente y de lado) de p al torso o al
 * pantalón: el perfil gira alrededor de y en el marco {centro, x, y, z} y se escala (k, k, kz).
 */
export function sdRevolucion(p, { centro, x, y, z, k, kz }, perfil) {
  const q = restar(p, centro);
  const u = punto(q, x) / k;
  const v = punto(q, y) / k;
  const w = punto(q, z) / kz;
  const rho = Math.hypot(u, w);
  const { d, dir } = sdPerfil(rho, v, perfil);
  const gu = rho > 1e-9 ? (dir[0] * u) / rho : dir[0];
  const gw = rho > 1e-9 ? (dir[0] * w) / rho : 0;
  const gv = dir[1];
  const primerOrden = d / Math.hypot(gu / k, gv / k, gw / kz);
  if (d >= 0) return primerOrden;
  // Adentro y lejos de la superficie el primer orden falla (en el eje elige salir de lado, a escala k,
  // cuando de frente, a escala kz, está más cerca): la salida más corta entre de frente, de lado y él.
  const r = radioDelPerfil(v, perfil);
  let salida = -primerOrden;
  if (r !== null && Math.abs(u) < r) salida = Math.min(salida, (Math.sqrt(r * r - u * u) - Math.abs(w)) * kz);
  if (r !== null && Math.abs(w) < r) salida = Math.min(salida, (Math.sqrt(r * r - w * w) - Math.abs(u)) * k);
  return -Math.max(salida, 0);
}

/** Distancia con signo de p a un cilindro con tapas de a a b y radio r (Quilez). */
export function sdCilindro(p, a, b, r) {
  const ba = restar(b, a);
  const pa = restar(p, a);
  const baba = punto(ba, ba);
  const paba = punto(pa, ba);
  const x = norma(restar(escalar(pa, baba), escalar(ba, paba))) - r * baba;
  const y = Math.abs(paba - baba * 0.5) - baba * 0.5;
  const x2 = x * x;
  const y2 = y * y * baba;
  const d = Math.max(x, y) < 0 ? -Math.min(x2, y2) : (x > 0 ? x2 : 0) + (y > 0 ? y2 : 0);
  return (Math.sign(d) * Math.sqrt(Math.abs(d))) / baba;
}

// ---------- Cabeza (crearCabeza de avatar.js, en radios de la cabeza) ----------

const ejesX = (angulo) => [[1, 0, 0], [0, Math.cos(angulo), Math.sin(angulo)], [0, -Math.sin(angulo), Math.cos(angulo)]]; // columnas
const PARTES_CABEZA = Object.entries(PIEZAS_CABEZA).filter(([n]) => n !== "cabello").map(([, pz]) => pz);
const CABELLO = { ...PIEZAS_CABEZA.cabello, ejes: ejesX(PIEZAS_CABEZA.cabello.giroX), borde: Math.cos(PIEZAS_CABEZA.cabello.casquete * Math.PI) };

/**
 * Distancia con signo (metros) de p a la cabeza dibujada (cráneo, mentón, nariz, orejas y el casquete
 * del cabello, tomado como sólido). `cab`: el marco de la cabeza (marcoCabeza de senalar.js).
 * `exacta`: con la distancia exacta a cada elipsoide (para medir); si no, la aproximada.
 */
export function sdCabeza(p, cab, exacta = false) {
  const sd = exacta ? sdElipsoide : sdElipsoideRapida;
  const q0 = restar(p, cab.centro);
  const q = [punto(q0, cab.x) / cab.radio, punto(q0, cab.arriba) / cab.radio, punto(q0, cab.adelante) / cab.radio];
  let d = Infinity;
  for (const parte of PARTES_CABEZA) d = Math.min(d, sd(restar(q, parte.centro), parte.radios));
  const h = restar(q, CABELLO.centro);
  const R = CABELLO.ejes;
  const hl = [punto(h, R[0]), punto(h, R[1]), punto(h, R[2])];
  const dEl = sd(hl, CABELLO.radios);
  const dPlano = CABELLO.borde * CABELLO.radios[1] - hl[1]; // el borde del casquete
  d = Math.min(d, Math.max(dEl, dPlano));
  return d * cab.radio;
}

// ---------- El cuerpo fijo: torso, pantalón, cuello y cabeza ----------

/**
 * Las piezas fijas del cuerpo como las dibuja actualizarCuerpo, a partir de `p(mp)` (puntos del cuerpo de
 * la pose) y del marco de la cabeza `cab` (marcoCabeza de senalar.js). Cada una: {sdf(p), env: {c, r}}.
 */
export function cuerpoFijo(p, cab, exacta = false) {
  const hombros = mezclar(p(11), p(12), 0.5);
  const k = norma(restar(p(11), p(12))) / 0.36;
  const x = unitario(restar(p(11), p(12)));
  const y = perpendicular(restar(hombros, mezclar(p(23), p(24), 0.5)), x, [0, 1, 0]);
  const marco = { centro: hombros, x, y, z: cruz(x, y), k, kz: k * APLANADO_TORSO };
  const baseCuello = sumar(hombros, [CUELLO.base[0] * k, CUELLO.base[1] * k, CUELLO.base[2]]);
  const arribaCuello = sumar(cab.centro, escalar(cab.arriba, -CUELLO.arriba * cab.radio));
  const radioCuello = CUELLO.radio * k;
  return {
    k, marco,
    torso: { sdf: (q) => sdRevolucion(q, marco, PERFIL_TORSO), env: { c: sumar(hombros, escalar(y, -0.22 * k)), r: 0.36 * k } },
    pantalon: { sdf: (q) => sdRevolucion(q, marco, PERFIL_PANTALON), env: { c: sumar(hombros, escalar(y, -0.73 * k)), r: 0.32 * k } },
    cuello: {
      sdf: (q) => sdCilindro(q, baseCuello, arribaCuello, radioCuello),
      env: { c: mezclar(baseCuello, arribaCuello, 0.5), r: norma(restar(arribaCuello, baseCuello)) / 2 + radioCuello },
      a: baseCuello, b: arribaCuello, radio: radioCuello,
    },
    cabeza: { sdf: (q) => sdCabeza(q, cab, exacta), env: { c: cab.centro, r: 1.25 * cab.radio } },
  };
}

/** Lo más que se hunde una pieza en un cuerpo con distancia con signo: max(r − sdf), muestreando cada primitiva cada `paso` m. */
export function profundidadEnSdf(A, fijo, paso = 0.004) {
  return contactoEnSdf(A, fijo, paso).prof;
}

/**
 * Como profundidadEnSdf, más dónde: {prof, punto, s, primA} (s: fracción de la primitiva de A). Si el cuerpo
 * trae `rapida` (una distancia aproximada), solo se mide con la exacta donde la rápida dice que está cerca.
 */
export function contactoEnSdf(A, { sdf, env, rapida = null }, paso = 0.004) {
  const salida = { prof: -Infinity, punto: null, s: 0, primA: null };
  if (env && norma(restar(A.env.c, env.c)) > A.env.r + env.r) return salida;
  if (rapida && rapida(A.env.c) > A.env.r + 0.03) return salida;
  for (const P of A.prims) {
    if (env && norma(restar(P.env.c, env.c)) > P.env.r + env.r) continue;
    if (rapida && rapida(P.env.c) > P.env.r + 0.03) continue;
    const largo = norma(restar(P.b, P.a));
    const n = Math.max(1, Math.ceil(largo / paso));
    for (let i = 0; i <= n; i++) {
      const t = largo > 0 ? i / n : 0;
      const r = P.ra + (P.rb - P.ra) * t;
      const c = mezclar(P.a, P.b, t);
      if (env && norma(restar(c, env.c)) > env.r + r) continue;
      if (rapida && rapida(c) > r + 0.02) continue;
      const prof = r - sdf(c);
      if (prof > salida.prof) Object.assign(salida, { prof, punto: c, s: t, primA: P });
      if (largo === 0) break;
    }
  }
  return salida;
}

/** Normal hacia afuera de un cuerpo con distancia con signo en q (diferencias centrales). */
export function normalDeSdf(sdf, q, h = 0.002) {
  const g = [0, 1, 2].map((i) => {
    const mas = [...q];
    const menos = [...q];
    mas[i] += h;
    menos[i] -= h;
    return sdf(mas) - sdf(menos);
  });
  return norma(g) > 1e-12 ? unitario(g) : [0, 0, 1];
}

// ---------- Las piezas que se mueven ----------

/**
 * Las piezas de un brazo como las dibuja actualizarCuerpo: `hombro` (el punto del hombro de la pose),
 * `hombros` (el centro de los dos), `codo`, `muneca` y la escala `k`. Devuelve {brazo (con la esfera del
 * hombro), brazoBajo (su cuarto de abajo y el codo: contra el torso, porque el hombro se mete en él a
 * propósito), antebrazo (con el puño de la manga y la esfera de la muñeca)}.
 */
export function piezasDelBrazo({ hombro, hombros, codo, muneca, k }) {
  const hacia = unitario(restar(hombro, hombros));
  const articulacion = sumar(hombro, escalar(hacia, -BRAZO.adentroHombro * k));
  const esferaCodo = esfera(codo, BRAZO.codo * k);
  const rb = BRAZO.brazo * k;
  const ra = BRAZO.antebrazo * k;
  return {
    articulacion,
    brazo: pieza("brazo", [esfera(sumar(articulacion, [0, -BRAZO.bajaHombro * k, 0]), BRAZO.hombro * k), prim(articulacion, codo, rb), { ...esferaCodo }]),
    brazoBajo: pieza("brazoBajo", [prim(mezclar(articulacion, codo, 0.75), codo, rb), { ...esferaCodo }]),
    antebrazo: pieza("antebrazo", [
      prim(codo, muneca, ra, ra * FINO), esfera(muneca, ra * FINO), prim(codo, mezclar(codo, muneca, BRAZO.largoPuno), BRAZO.puno * k),
    ]),
  };
}

const INSCRITAS = new Map();
/** Las esferas inscritas de cada volumen de la palma con la rejilla `paso` (en largos de palma), guardadas. */
function inscritasDePalma(paso) {
  if (!INSCRITAS.has(paso)) INSCRITAS.set(paso, VOLUMENES_PALMA.map(({ radios }) => esferasInscritas(radios, paso)));
  return INSCRITAS.get(paso);
}

/**
 * Las primitivas de una mano dibujada (actualizarMano de avatar.js): los volúmenes de la palma rellenos de
 * esferas inscritas (rejilla de `paso` largos de palma: 0.06 para medir, más gruesa para resolver), los
 * nudillos y las falanges que se afinan. `anatomica`: {puntos} de 21 puntos; `palma`: el largo de palma.
 */
export function primitivasMano(anatomica, esIzquierda, palma, paso = 0.06) {
  const { puntos } = anatomica;
  const L = palma;
  const marco = marcoMano(esIzquierda ? puntos.map(espejo) : puntos);
  const [x, y, z] = esIzquierda ? marco.map(espejo) : marco;
  const enMano = (v) => sumar(puntos[0], escalar(sumar(sumar(escalar(x, v[0]), escalar(y, v[1])), escalar(z, v[2])), L));
  const prims = [];
  const ejes = [cruz(y, z), y, z]; // como orientarObjeto en actualizarMano
  const inscritas = inscritasDePalma(paso);
  VOLUMENES_PALMA.forEach(({ centro }, i) => {
    const c0 = enMano(centro);
    for (const { c, r } of inscritas[i]) {
      const w = sumar(c0, escalar(sumar(sumar(escalar(ejes[0], c[0]), escalar(ejes[1], c[1])), escalar(ejes[2], c[2])), L));
      prims.push(esfera(w, r * L));
    }
  });
  for (const [a, b] of [[5, 9], [9, 13], [13, 17]]) prims.push(prim(puntos[a], puntos[b], RADIO_NUDILLOS * L));
  DEDOS.forEach((base, d) => {
    const radios = [0, 1, 2, 3].map((k) => RADIO_DEDO[d][0] * FINO ** k * L);
    for (let k = 0; k < 3; k++) prims.push(prim(puntos[base + k], puntos[base + k + 1], radios[k], radios[k] * FINO));
  });
  return prims;
}

/** La pieza de una mano dibujada (ver primitivasMano). */
export const piezaDeMano = (anatomica, esIzquierda, palma, paso = 0.06) => pieza("mano", primitivasMano(anatomica, esIzquierda, palma, paso));

// La palma para resolver (más rápida que las esferas inscritas): cada volumen de la palma como cápsulas por
// dentro de él, en el mismo marco (x, y, z de VOLUMENES_PALMA): [centro del volumen + desde, + hasta, radio].
const PALMA_GRUESA = [
  [0, [0, -0.29, 0], [0, 0.29, 0], 0.13], [0, [0.17, -0.22, 0], [0.17, 0.22, 0], 0.13], [0, [-0.17, -0.22, 0], [-0.17, 0.22, 0], 0.13],
  [1, [-0.11, 0, 0], [0.11, 0, 0], 0.13], [2, [0, -0.12, 0], [0, 0.12, 0], 0.12], [3, [0, -0.22, 0], [0, 0.22, 0], 0.1],
];

/**
 * La mano dibujada con menos primitivas, para resolver: la palma como 6 cápsulas dentro de sus volúmenes
 * (no sale de ellos más de lo que se dibuja), los nudillos y las falanges como al medir.
 */
export function primitivasManoGruesa(anatomica, esIzquierda, palma) {
  const { puntos } = anatomica;
  const L = palma;
  const marco = marcoMano(esIzquierda ? puntos.map(espejo) : puntos);
  const [x, y, z] = esIzquierda ? marco.map(espejo) : marco;
  const ejes = [cruz(y, z), y, z];
  const enMano = (v) => sumar(puntos[0], escalar(sumar(sumar(escalar(x, v[0]), escalar(y, v[1])), escalar(z, v[2])), L));
  const enVolumen = (i, v) => sumar(enMano(VOLUMENES_PALMA[i].centro), escalar(sumar(sumar(escalar(ejes[0], v[0]), escalar(ejes[1], v[1])), escalar(ejes[2], v[2])), L));
  const prims = PALMA_GRUESA.map(([i, a, b, r]) => prim(enVolumen(i, a), enVolumen(i, b), r * L));
  for (const [a, b] of [[5, 9], [9, 13], [13, 17]]) prims.push(prim(puntos[a], puntos[b], RADIO_NUDILLOS * L));
  DEDOS.forEach((base, d) => {
    const radios = [0, 1, 2, 3].map((k) => RADIO_DEDO[d][0] * FINO ** k * L);
    for (let k = 0; k < 3; k++) prims.push(prim(puntos[base + k], puntos[base + k + 1], radios[k], radios[k] * FINO));
  });
  return prims;
}

// ---------- Separar: resolver los cruces de una secuencia de poses ----------
//
// Se resuelve una vez por clip (en el tiempo del clip, la primera vez que se usa, como la tabla para señalar y
// el giro de la mano) y una vez por transición (al armar la línea de tiempo): nunca por cuadro dibujado, así no
// depende de los cuadros por segundo ni de la velocidad. Por cada pose se guardan:
//   - `correcciones[m]`: cuánto se mueve la muñeca de la mano m (con su mano);
//   - `codos[m]`: el codo, como punto; al dibujar se lleva al círculo de los largos fijos (codoCercano): el
//     brazo y el antebrazo nunca cambian de largo.
// Al dibujar solo se interpola. Cómo (resolverCruces):
//   1. El codo de partida, como ángulo en el círculo de los largos fijos: en el clip, el que ya escogió el plan de
//      la mano (o la tabla donde toca); en una transición, el ángulo medido desde el polo, de un extremo al otro.
//      Con la corrección de cada ronda el codo se pone desde ese ángulo (no se guarda el de la ronda anterior).
//   2. En el clip, donde con ese codo el brazo o el antebrazo entra al torso, al pantalón o al otro brazo, otro
//      codo cercano (codoNatural con un costo de choque): un ángulo más, repartido suave en el tiempo y a lo más
//      VELOCIDAD_CODO.
//   3. Entre brazos: los cuadros seguidos en que una pieza de un brazo toca una del otro forman episodios, y
//      los episodios cercanos, un grupo. Por grupo se decide UNA vez quién pasa por delante (nunca la mano que la
//      tabla tiene tocando o apuntando ni la de una letra; si no, el que menos tiene que moverse) y en qué
//      dirección fija se aparta (adelante, sin la parte a lo largo de la pieza del otro; dos manos que se tocan
//      de lado se separan de lado, la mitad cada una). En cada cuadro recorre lo justo para quedar a
//      HOLGURA_CRUCES de todas las piezas del otro.
//   4. Contra el cuerpo (torso, pantalón, cuello y cabeza como una sola pieza): cada mano, antebrazo y brazo se
//      empuja hacia afuera moviendo la muñeca, con su palanca; lo que no sale así lo deja al codo.
//   5. Cada parte se vuelve a calcular desde cero en cada ronda, con las demás puestas (no se acumulan); se
//      suaviza en el tiempo (núcleo coseno de SUAVIZAR_CRUCES s, primero el máximo cercano: nunca queda por debajo).
//   6. Lo que se mueve cada muñeca cambia a lo más VELOCIDAD_CORRECCION m/s (sin brincos) y no pasa de
//      CORRECCION_MAXIMA: lo que con eso no se separa queda para revisar a ojo, en vez de cambiar el lugar de la seña.
//   7. Los codos se ponen otra vez con las correcciones que de verdad quedan.
// Lo que se toca en la seña sigue tocando, por fuera; con las piezas que solo se cruzan en los datos, también
// quedan juntas a HOLGURA_CRUCES (no se separan de más, salvo por lo que suaviza el paso 5).

// `activo: false`: como antes de esta parte (largos de los datos y empujes por cuadro dibujado). `codos: false`:
// sin el paso 2. `soloLargos: true`: largos fijos pero sin separar nada (para medir qué hace cada parte).
export const OPCIONES_CRUCES = { activo: true, codos: true, soloLargos: false };
export const HOLGURA_CRUCES = 0.0015; // m entre dos piezas al separarlas: se tocan sin atravesarse
export const SUAVIZAR_CRUCES = 0.1; // s
const RONDAS_CRUCES = 2;
const PASO_SDF_RESOLVER = 0.012; // m entre muestras de una primitiva contra el cuerpo al resolver
// por m²: 1 cm dentro pesa como 0.4 rad² de mano fuera de sus topes (1.5 por rad², excesoDeMano): el codo se aparta
// del torso o del otro brazo solo si así no tuerce la mano (con 5 veces más, los giros imposibles en el clip subían a más del doble)
const PESO_CHOQUE_CODO = 4e3;
const CHOQUE_PARA_BUSCAR = PESO_CHOQUE_CODO * 0.002 ** 2; // con menos de ~2 mm dentro, el codo de partida sirve
const PASO_BUSCAR_CODO = (40 * Math.PI) / 180; // cuánto puede alejarse el codo del de partida para no chocar
const CERO = [0, 0, 0];

/** Distancia con signo rápida al torso o al pantalón: la sección horizontal como elipse (para filtrar y para el codo). */
export function sdRevolucionRapida(q, { centro, x, y, z, k, kz }, perfil) {
  const d = restar(q, centro);
  const u = punto(d, x) / k;
  const v = punto(d, y) / k;
  const w = punto(d, z) / kz;
  const [abajo, arriba] = [perfil[1][1], perfil.at(-2)[1]];
  if (v < abajo) return (abajo - v) * k;
  if (v > arriba) return (v - arriba) * k;
  const r = radioDelPerfil(v, perfil) ?? 0;
  const rho = Math.hypot(u, w);
  if (rho < 1e-9) return -r * kz;
  return (rho - r) / Math.hypot(u / (rho * k), w / (rho * kz));
}

/**
 * El cuerpo fijo como una sola pieza con distancia con signo (la menor de torso, pantalón, cuello y cabeza):
 * en la juntura del torso con el pantalón o del cuello con la cabeza la normal sale hacia afuera y no
 * hacia la otra pieza. `rapida` sirve de filtro (contactoEnSdf).
 */
export function cuerpoUnido(fijo) {
  const partes = ["torso", "pantalon", "cuello", "cabeza"].map((n) => fijo[n]);
  const lejos = (q, env) => norma(restar(q, env.c)) - env.r;
  const sdf = (q) => {
    // torso y pantalón: la exacta solo de la que la rápida dice que está más cerca (o casi)
    const { marco } = fijo;
    const [rt, rp] = [sdRevolucionRapida(q, marco, PERFIL_TORSO), sdRevolucionRapida(q, marco, PERFIL_PANTALON)];
    let d = Infinity;
    if (rt <= rp + 0.03) d = Math.min(d, rt > 0.06 ? rt : fijo.torso.sdf(q));
    if (rp <= rt + 0.03) d = Math.min(d, rp > 0.06 ? rp : fijo.pantalon.sdf(q));
    for (const pz of [fijo.cuello, fijo.cabeza]) {
      const l = lejos(q, pz.env);
      d = Math.min(d, l > 0.05 ? l : pz.sdf(q));
    }
    return d;
  };
  const rapida = (q) => {
    const { marco } = fijo;
    let d = Math.min(sdRevolucionRapida(q, marco, PERFIL_TORSO), sdRevolucionRapida(q, marco, PERFIL_PANTALON));
    for (const pz of [fijo.cuello, fijo.cabeza]) {
      const l = lejos(q, pz.env);
      d = Math.min(d, l > 0.05 ? l : pz.sdf(q));
    }
    return d;
  };
  // Hacia dónde salir desde q: cerca de la superficie, su normal; muy adentro (la normal de la superficie más
  // cercana puede apuntar hacia atrás, a cruzar todo el cuerpo), hacia afuera desde el eje: en el torso y el
  // pantalón, de lado y al frente (sin subir ni bajar); en el cuello, desde su eje; en la cabeza, desde su centro.
  const salida = (q) => {
    if (sdf(q) > -0.008) return normalDeSdf(sdf, q);
    const { marco } = fijo;
    const d = restar(q, marco.centro);
    const [lx, lz] = [punto(d, marco.x) / marco.k, punto(d, marco.z) / marco.kz];
    const enTronco = Math.min(sdRevolucionRapida(q, marco, PERFIL_TORSO), sdRevolucionRapida(q, marco, PERFIL_PANTALON));
    const cu = fijo.cuello;
    const ejeCuello = unitario(restar(cu.b, cu.a));
    const desdeCuello = restar(restar(q, cu.a), escalar(ejeCuello, punto(restar(q, cu.a), ejeCuello)));
    const opciones = [
      [enTronco, () => unitario(sumar(escalar(marco.x, lx / marco.k), escalar(marco.z, lz / marco.kz)))],
      [fijo.cuello.sdf(q), () => unitario(desdeCuello)],
      [fijo.cabeza.sdf(q), () => unitario(restar(q, fijo.cabeza.env.c))],
    ];
    const [, dir] = opciones.reduce((a, b) => (b[0] < a[0] ? b : a));
    const v = dir();
    return norma(v) > 1e-9 ? v : [0, 0, 1];
  };
  const c = escalar(partes.map((pz) => pz.env.c).reduce(sumar, [0, 0, 0]), 1 / partes.length);
  return { sdf, rapida, salida, env: { c, r: Math.max(...partes.map((pz) => norma(restar(pz.env.c, c)) + pz.env.r)) } };
}

/** Las piezas de un brazo en un estado {hombro, hombros, k, codo, muneca, mano, izquierda} (la mano con la rejilla gruesa). */
function piezasDeEstado(b, palma) {
  const pz = piezasDelBrazo(b);
  pz.mano = b.mano ? pieza("mano", primitivasManoGruesa(b.mano, b.izquierda, palma)) : null;
  return pz;
}

/**
 * El estado y las piezas con la muñeca movida `d`: la mano entera, y el codo en el mismo ángulo de su círculo
 * (largos fijos), como lo pondrá el estado (calcularBrazo con `alfa`).
 */
function moverEstado(b, d0) {
  // (sin pasar del alcance del brazo, como calcularBrazo: si no, la prueba creía que mover la muñeca más allá
  // del alcance sacaba el brazo del cuerpo y la corrección crecía sin tope)
  const muneca = b.largos ? alAlcance(b.hombro, sumar(b.muneca, d0), b.largos) : sumar(b.muneca, d0);
  const d = restar(muneca, b.muneca);
  const brazo = b.largos && { hombro: b.hombro, muneca, brazo: b.largos.brazo, antebrazo: b.largos.antebrazo, polo: b.polo };
  const codo = !brazo ? b.codo : b.alfa != null ? codoEnAlfa(brazo, b.alfa) : codoCercano(brazo, b.codo).codo;
  const movido = { ...b, muneca, codo, mano: b.mano && { ...b.mano, puntos: b.mano.puntos.map((q) => sumar(q, d)) } };
  const pz = piezasDelBrazo(movido);
  pz.mano = trasladarPieza(b.piezas?.mano ?? null, d);
  movido.piezas = pz;
  return { b: movido, pz };
}

/** Promedio con núcleo coseno de radio `radio` (s) de una serie de vectores. */
function suavizarSerie(serie, tiempos, radio) {
  return serie.map((_, f) => {
    let suma = [0, 0, 0];
    let total = 0;
    for (let g = 0; g < serie.length; g++) {
      const dt = Math.abs(tiempos[g] - tiempos[f]);
      if (dt >= radio && g !== f) continue;
      const k = g === f ? 1 : 0.5 * (1 + Math.cos((Math.PI * dt) / radio));
      suma = sumar(suma, escalar(serie[g], k));
      total += k;
    }
    return escalar(suma, 1 / total);
  });
}


/**
 * Resuelve los cruces de una secuencia de poses (los cuadros de un clip o las muestras de una transición).
 * `tiempos`: segundos de cada pose. `ctx` (lo arma avatar.js):
 *   - brazo(pose, i, {correccion, codo} | {correccion, buscar, alfaAnterior, paso, choque, soloCerca}) →
 *     {hombro, hombros, k, codo, muneca, mano (anatómica, ya limitada), alfa, izquierda}: el brazo i (0
 *     izquierdo, 1 derecho) como se dibuja (con `codo`, el del círculo de largos fijos más cercano a él);
 *   - fijo(pose) → cuerpoFijo; bloqueo(pose, i) → 0–1 (1: la mano no se mueve: la tabla, una letra);
 *   - alfaDePose(pose, i) → el ángulo del codo de partida en el clip, en el círculo de los largos fijos (o null);
 *     palma (m); replanear(estado) (opcional): antes de la última ronda, cambia las manos de las poses (avatar.js
 *     vuelve a planear la mano con el antebrazo de `estado`).
 * `inicio`, `fin` (en una transición): {correcciones, codos, alfas} de sus extremos, que no cambian.
 * Devuelve {correcciones, codos} por pose.
 *
 * Lo que se mueve cada muñeca es la suma de partes que se vuelven a calcular desde cero en cada ronda (sin
 * acumularse): por cada pareja de piezas que se toca en un episodio, cuánto recorre en SU dirección (fija en
 * todo el episodio); y lo que la empuja fuera del cuerpo. Cada parte se calcula con las demás puestas.
 */
export function resolverCruces(poses, tiempos, ctx, { inicio = null, fin = null, rondas = RONDAS_CRUCES, depurar = null } = {}) {
  const n = poses.length;
  const transicion = Boolean(inicio && fin);
  const dur = Math.max(tiempos[n - 1] - tiempos[0], 1e-9);
  const u = tiempos.map((t) => (t - tiempos[0]) / dur);
  const bloqueo = poses.map((p) => [0, 1].map((i) => acotar(ctx.bloqueo(p, i), 0, 1)));
  // En una transición los extremos se quedan como están: lo que agrega esto vale 0 en ellos.
  // (en las rampas de la tabla, a medias: así no brinca al entrar a tocar)
  // (en una transición solo sus dos extremos quedan fijos: lo demás puede moverse, y limitarVelocidad, al
  // final, hace que llegue a ellos sin brinco)
  const libre = poses.map((_, f) => [0, 1].map((i) => (1 - bloqueo[f][i]) * (transicion && (f === 0 || f === n - 1) ? 0 : 1)));
  // (entre los extremos, con la misma rampa suave con que se mezclan las poses de la transición)
  const base = poses.map((_, f) => [0, 1].map((i) => (transicion ? mezclar(inicio.correcciones?.[i] ?? CERO, fin.correcciones?.[i] ?? CERO, suaveCruces(u[f])) : CERO)));
  const fijos = poses.map((p) => ctx.fijo(p));
  const unidos = fijos.map(cuerpoUnido);
  let cuerpo = poses.map(() => [CERO, CERO]); // fuera del cuerpo, por brazo
  let partes = []; // por episodio y pareja: {a, b, u, pesos, t (por cuadro)}
  const dePartes = (f, i, sin = null) => {
    let d = cuerpo[f][i];
    for (const p of partes) if (p !== sin && p.t[f]) d = sumar(d, escalar(p.u, (i === 0 ? 1 : -1) * p.pesos[i] * p.t[f]));
    return d;
  };
  // (lo que agrega esto no pasa de CORRECCION_MAXIMA: si así no se resuelve un cruce, queda para revisar a ojo en
  // vez de cambiar el lugar de la seña; antes llegaba a 36 cm)
  const correccion = (f, i) => sumar(base[f][i], acotarNorma(escalar(dePartes(f, i), libre[f][i]), CORRECCION_MAXIMA));
  // El codo de cada brazo es su ángulo en el círculo de los largos fijos (circuloDelCodo de cinematica.js):
  // alfa0 + delta. alfa0 es el de partida y no cambia: en una transición va de un extremo al otro; en el clip es el
  // del plan de la mano (o el de la tabla donde toca). delta es lo que lo aparta ajustarCodos (0 en las
  // transiciones). Con la corrección de cada ronda, el codo se vuelve a poner desde ese ángulo y no se escribe de
  // vuelta: antes el codo, llevado al punto más cercano del círculo y guardado, no regresaba cuando la corrección
  // volvía a 0, y con el brazo casi estirado (el círculo muy chico) cambiaba de lado (brincos de hasta 21 cm).
  const alfa0 = transicion ? alfasDeTransicion(u, inicio, fin) : poses.map((p) => [0, 1].map((i) => ctx.alfaDePose?.(p, i) ?? null));
  const delta = poses.map(() => [0, 0]);
  const alfaDe = (f, i) => (alfa0[f][i] === null ? null : alfa0[f][i] + delta[f][i]);
  const conCodo = (f, i, c) => {
    const a = alfaDe(f, i);
    return { correccion: c, ...(a !== null ? { alfa: a } : { buscar: true }) };
  };
  // El estado de cada brazo, calculado de nuevo solo si cambió su corrección o su codo.
  let estado = poses.map(() => [null, null]);
  const clave = poses.map(() => [null, null]);
  const claveDe = (c, a) => `${c.map((v) => v.toFixed(5))},${a === null ? "-" : a.toFixed(6)}`;
  const estadoCon = () => {
    estado = poses.map((p, f) => [0, 1].map((i) => {
      const c = correccion(f, i);
      const k = claveDe(c, alfaDe(f, i));
      if (clave[f][i] === k && estado[f][i]) return estado[f][i];
      const b = ctx.brazo(p, i, conCodo(f, i, c));
      if (b?.mano) b.piezas = piezasDeEstado(b, ctx.palma);
      clave[f][i] = k;
      return b;
    }));
  };
  // (en una transición el codo va de un extremo al otro, con el costo de la mano fuera de sus topes en sus
  // extremos: moverlo además por los choques torcía la mano; ahí separa solo la muñeca)
  const codosNuevos = () => {
    if (!OPCIONES_CRUCES.codos || transicion) return;
    if (ajustarCodos(poses, tiempos, ctx, correccion, estado, fijos, bloqueo, delta)) estadoCon();
  };
  // El estado del brazo con una parte de menos (la muñeca movida al revés; el codo se queda en la prueba).
  const sinParte = (f, i, d) => (norma(d) < 1e-7 ? estado[f][i] : moverEstado(estado[f][i], escalar(d, -libre[f][i])).b);
  const conPiezas = (b) => (b.piezas ? b : { ...b, piezas: piezasDeEstado(b, ctx.palma) });

  const memoCuerpo = poses.map(() => [null, null]);
  estadoCon();
  codosNuevos(); // 1. primero el codo: si con él basta, la muñeca no se mueve
  partes = partesDeContacto(estado, tiempos, bloqueo, ctx.palma, depurar); // 2. episodios, con su dirección
  const radio = SUAVIZAR_CRUCES;
  // En la última ronda, en el clip, lo que pide una pose de en medio (avatar.js las pone entre dos cuadros donde algo
  // se mueve rápido) pasa a los dos cuadros vecinos, así queda cubierto al interpolar los que se guardan: hasta la
  // mitad del mayor paso entre muestras. (Antes pasaba también de un cuadro guardado al siguiente, y lo que se tocaba
  // en la seña quedaba separado de más donde el vecino pedía más: POR-FAVOR casi nunca se tocaba); lo de un cuadro
  // vecino llega a la mitad, que cubre el instante de en medio al interpolar (sin eso, en PIES la mano se metía 6 mm
  // en el otro antebrazo entre dos cuadros). En una transición (todas sus muestras se guardan, a 1/60 s) pasa a las
  // vecinas: sin eso el codo zigzagueaba de una a otra.
  const mayorPaso = Math.max(1e-9, ...tiempos.slice(1).map((t, f) => t - tiempos[f]));
  const paso = (transicion ? mayorPaso : mayorPaso / 2) * 1.01;
  const vecino = mayorPaso * 1.01; // (en el clip, lo del cuadro vecino llega a la mitad: dilatarVectores)
  for (let r = 0; r <= rondas; r++) {
    const ultima = r === rondas;
    // 3. cada grupo de contactos entre brazos: lo que recorre el de adelante en su dirección, con lo demás puesto
    for (const p of partes) {
      const crudo = new Array(n).fill(0);
      for (let f = p.desde; f <= p.hasta; f++) {
        if (!estado[f][0]?.mano || !estado[f][1]?.mano) continue;
        const est = [0, 1].map((i) => {
          const propio = escalar(p.u, (i === 0 ? 1 : -1) * p.pesos[i] * p.t[f]);
          return conPiezas(sinParte(f, i, propio));
        });
        const pesos = p.pesos.map((w, i) => w * libre[f][i]);
        crudo[f] = pesos[0] + pesos[1] > 1e-6 ? recorridoEn(est, est.map((b) => b.piezas), null, null, p.u, pesos.map((w) => w / (pesos[0] + pesos[1]))) : 0;
      }
      // (en la última ronda, lo justo: así lo que se toca en la seña queda tocando, a HOLGURA_CRUCES)
      p.t = ultima ? dilatarYSuavizar(crudo, tiempos, paso, vecino) : dilatarYSuavizar(crudo, tiempos, radio);
    }
    estadoCon();
    // 4. fuera del cuerpo, con las parejas puestas (si el brazo no cambió desde la ronda anterior, lo mismo)
    const empuje = poses.map((_, f) => [0, 1].map((i) => {
      const b = estado[f][i];
      if (!b?.mano || libre[f][i] <= 0) return CERO;
      const sinCuerpo = sumar(base[f][i], escalar(restar(dePartes(f, i), cuerpo[f][i]), libre[f][i]));
      const k = claveDe(sinCuerpo, alfaDe(f, i));
      if (memoCuerpo[f][i]?.k === k) return memoCuerpo[f][i].d;
      // desde el estado sin el empuje de la ronda anterior (se calcula de nuevo, no se acumula)
      const d = fueraDelCuerpo(conPiezas(sinParte(f, i, cuerpo[f][i])), unidos[f], ctx.palma, depurar && ((x) => depurar({ ronda: r, f, i, ...x })));
      memoCuerpo[f][i] = { k, d };
      return d;
    }));
    cuerpo = ultima ? [0, 1].reduce((acc, i) => {
      const d = suavizarSerie(dilatarVectores(empuje.map((x) => x[i]), tiempos, paso, vecino), tiempos, paso);
      return acc.map((par, f) => par.map((v, j) => (j === i ? d[f] : v)));
    }, poses.map(() => [CERO, CERO])) : [0, 1].reduce((acc, i) => {
      const suave = suavizarSerie(dilatarVectores(empuje.map((x) => x[i]), tiempos, radio), tiempos, radio);
      return acc.map((par, f) => par.map((v, j) => (j === i ? suave[f] : v)));
    }, poses.map(() => [CERO, CERO]));
    estadoCon();
    if (r === rondas - 1) {
      codosNuevos(); // 5. otra vez el codo, antes de la última ronda (sin suavizar)
      // y quien llama puede cambiar las manos de las poses con el antebrazo que ya se va a dibujar (avatar.js
      // vuelve a planear la mano): la última ronda separa con ellas
      if (ctx.replanear) {
        ctx.replanear(estado);
        clave.forEach((par) => par.fill(null));
        memoCuerpo.forEach((par) => par.fill(null));
        estadoCon();
      }
    }
  }
  // 6. Que separar no meta brincos: lo que se mueve cada muñeca cambia a lo más VELOCIDAD_CORRECCION (m/s,
  // en el tiempo del clip o de la línea; los extremos de una transición se quedan como están).
  // (en una transición, la mitad: al interrumpir a media seña, la línea nueva sale de la pose dibujada)
  const vmax = transicion ? VELOCIDAD_CORRECCION / 2 : VELOCIDAD_CORRECCION;
  // (se guarda lo que de verdad mueve la muñeca: lo que pasa del alcance del brazo no se dibuja)
  const efectiva = (f, i) => {
    const c = acotarNorma(correccion(f, i), CORRECCION_MAXIMA);
    const b = estado[f][i];
    if (!b?.largos || !b.munecaTabla || norma(c) < 1e-9) return c;
    return restar(alAlcance(b.hombro, sumar(b.munecaTabla, c), b.largos), alAlcance(b.hombro, b.munecaTabla, b.largos));
  };
  const correcciones = [0, 1].map((i) => limitarVelocidad(poses.map((_, f) => efectiva(f, i)), tiempos, vmax, poses.map((_, f) => libre[f][i] <= 0 || (transicion && (f === 0 || f === n - 1)))));
  // 7. Los codos con las correcciones que de verdad se dibujan (limitarVelocidad cambió algunas).
  const codos = poses.map((p, f) => [0, 1].map((i) => {
    const b = ctx.brazo(p, i, conCodo(f, i, correcciones[i][f]));
    return b?.mano ? b.codo : null;
  }));
  return { correcciones: poses.map((_, f) => [correcciones[0][f], correcciones[1][f]]), codos, estado };
}

export const VELOCIDAD_CORRECCION = 2.0; // m/s
export const CORRECCION_MAXIMA = 0.1; // m: lo más que la separación mueve una muñeca de donde la pone la seña

/** `v` con norma de a lo más `max`. */
const acotarNorma = (v, max) => { const n = norma(v); return n > max ? escalar(v, max / n) : v; };

/** La muñeca `w` sin pasar del alcance del brazo (como calcularBrazo de avatar.js: 2 mm antes de estirarlo). */
function alAlcance(hombro, w, { brazo, antebrazo }) {
  const d = restar(w, hombro);
  const largo = norma(d);
  const alcance = brazo + antebrazo - 0.002;
  return largo > alcance ? sumar(hombro, escalar(d, alcance / largo)) : w;
}

/**
 * La serie de vectores con cambios de a lo más `vmax`·dt entre muestras (hacia adelante y hacia atrás). Las
 * muestras `fijas[f]` no se mueven (donde la tabla toca o apunta, y los extremos de una transición).
 */
function limitarVelocidad(serie, tiempos, vmax, fijas) {
  const s = serie.map((v) => [...v]);
  const n = s.length;
  const acercar = (f, g) => { // s[g] a lo más vmax·dt de s[f]
    if (fijas[g]) return;
    const d = restar(s[g], s[f]);
    const max = vmax * Math.abs(tiempos[g] - tiempos[f]);
    if (norma(d) > max) s[g] = sumar(s[f], escalar(unitario(d), max));
  };
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    for (let f = 1; f < n; f++) acercar(f - 1, f);
    for (let f = n - 2; f >= 0; f--) acercar(f + 1, f);
  }
  return s;
}

/**
 * Los ángulos de partida del codo en una transición (circuloDelCodo: medido desde su polo, abajo y afuera, como en
 * codoNatural), de un extremo al otro con la misma rampa suave con que se mezclan las poses. Así pasa por donde lo
 * pondría una persona y no da la vuelta por arriba.
 */
function alfasDeTransicion(u, inicio, fin) {
  return u.map((uf) => [0, 1].map((i) => {
    const [a, b] = [inicio.alfas?.[i] ?? null, fin.alfas?.[i] ?? null];
    if (a === null || b === null) return a ?? b;
    return a + envolverAngulo(b - a) * suaveCruces(uf);
  }));
}

const suaveCruces = (t) => t * t * (3 - 2 * t);
const envolverAngulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Cada vector de la serie cambiado por el de mayor norma a menos de `radio` s. */
/**
 * Cada vector de la serie cambiado por el de mayor norma a menos de `radio` s. Con `lejos` (> radio), las muestras
 * entre `radio` y `lejos` cuentan a la mitad (la última ronda en el clip: así lo que pide un cuadro llega a la mitad
 * de su vecino, lo que cubre el instante de en medio al interpolar, sin separar de más todo el cuadro vecino).
 */
function dilatarVectores(serie, tiempos, radio, lejos = radio) {
  return serie.map((v, f) => {
    let mejor = v;
    for (let g = 0; g < serie.length; g++) {
      const dt = Math.abs(tiempos[g] - tiempos[f]);
      const w = dt <= radio + 1e-9 ? serie[g] : dt <= lejos + 1e-9 ? escalar(serie[g], 0.5) : null;
      if (w && norma(w) > norma(mejor)) mejor = w;
    }
    return mejor;
  });
}

/** Cada número de la serie cambiado por el mayor a menos de `radio` s (a la mitad hasta `lejos`), y luego promediado (núcleo coseno): nunca queda por debajo. */
function dilatarYSuavizar(serie, tiempos, radio, lejos = radio) {
  const dilatada = serie.map((v, f) => {
    let mejor = v;
    for (let g = 0; g < serie.length; g++) {
      const dt = Math.abs(tiempos[g] - tiempos[f]);
      const w = dt <= radio + 1e-9 ? serie[g] : dt <= lejos + 1e-9 ? 0.5 * serie[g] : -Infinity;
      if (w > mejor) mejor = w;
    }
    return mejor;
  });
  return suavizarSerie(dilatada.map((v) => [v, 0, 0]), tiempos, radio).map((v) => v[0]);
}

/**
 * Lo que hay que mover la muñeca del brazo `b` (con sus piezas) para que la mano, el antebrazo y el brazo
 * queden fuera del cuerpo: se empuja en la normal de la superficie, con la palanca de la pieza.
 */
function fueraDelCuerpo(b, cuerpo, palma, depurar = null) {
  let estadoB = b;
  let piezas = b.piezas;
  let total = CERO;
  const atorada = new Set(); // piezas que no salen moviendo la muñeca (las resuelve el codo)
  for (let k = 0; k < 6; k++) {
    let movio = false;
    for (const parte of ["mano", "antebrazo", "brazoBajo"]) {
      if (atorada.has(parte)) continue;
      const c = contactoEnSdf(piezas[parte], cuerpo, PASO_SDF_RESOLVER);
      if (c.prof <= -HOLGURA_CRUCES * 0.5) continue;
      const alcance = alcanceDeMuneca(parte === "brazoBajo" ? "brazo" : parte, c.primA, c.s, estadoB, c.punto);
      if (alcance < ALCANCE_MINIMO) continue;
      const normal = cuerpo.salida ? cuerpo.salida(c.punto) : normalDeSdf(cuerpo.sdf, c.punto);
      if (depurar) depurar({ parte, prof: c.prof, alcance, normal });
      const d = escalar(normal, Math.min((c.prof + HOLGURA_CRUCES) / alcance, RECORRIDO_MAXIMO));
      const r = moverEstado(estadoB, d);
      // si casi no salió (el codo no se aparta), se deshace y se deja al codo
      const despues = contactoEnSdf(r.pz[parte], cuerpo, PASO_SDF_RESOLVER).prof;
      if (c.prof - despues < 0.3 * (c.prof + HOLGURA_CRUCES)) { atorada.add(parte); continue; }
      total = sumar(total, d);
      [estadoB, piezas] = [r.b, r.pz];
      movio = true;
    }
    if (!movio) break;
  }
  return total;
}

/**
 * Donde el codo choca (el brazo, el codo o el antebrazo dentro del cuerpo o del otro brazo), otro codo cercano
 * (codoNatural con el costo de choque). Lo que se aparta es un ángulo alrededor del eje hombro–muñeca que se suma a
 * `delta` (por cuadro y brazo): repartido suave en el tiempo y sin pasar de VELOCIDAD_CODO (rad/s, en el tiempo del
 * clip), así un cuadro solo no se dispara (antes un codo guardado se apartaba de sus dos vecinos hasta 14 cm). Los
 * cuadros bloqueados (la tabla) no se mueven. Devuelve si cambió algo.
 */
function ajustarCodos(poses, tiempos, ctx, correccion, estado, fijos, bloqueo, delta) {
  const n = poses.length;
  let algo = false;
  for (const i of [0, 1]) {
    const cambio = new Array(n).fill(0);
    for (let f = 0; f < n; f++) {
      const b = estado[f][i];
      if (!b?.mano || bloqueo[f][i] >= 1 || b.alfa == null) continue;
      const otro = estado[f][1 - i];
      if (choqueDelCodo(b, fijos[f], otro)(b.codo) < CHOQUE_PARA_BUSCAR) continue;
      const nuevo = ctx.brazo(poses[f], i, {
        correccion: correccion(f, i), buscar: true, alfaAnterior: b.alfa, paso: PASO_BUSCAR_CODO, soloCerca: true,
        choque: (b0) => choqueDelCodo(b0, fijos[f], otro),
      });
      if (nuevo?.alfa != null) cambio[f] = envolverAngulo(nuevo.alfa - b.alfa);
    }
    if (cambio.every((c) => Math.abs(c) < 1e-6)) continue;
    algo = true;
    const suave = suavizarSerie(dilatarVectores(cambio.map((c) => [c, 0, 0]), tiempos, SUAVIZAR_CRUCES), tiempos, SUAVIZAR_CRUCES).map((v) => v[0]);
    const fija = bloqueo.map((x) => x[i] >= 1);
    const serie = delta.map((d, f) => [d[i] + (fija[f] ? 0 : suave[f]), 0, 0]);
    limitarVelocidad(serie, tiempos, VELOCIDAD_CODO, fija).forEach((v, f) => { delta[f][i] = v[0]; });
  }
  return algo;
}

const VELOCIDAD_CODO = Math.PI * 2; // rad/s: lo más rápido que se aparta el codo por los choques (360°/s)

/**
 * El costo de choque de un codo (para codoNatural): el codo, el cuarto de abajo del brazo y el antebrazo
 * (sin la punta de la muñeca, que se separa moviéndola) dentro del torso o del pantalón, o contra el brazo,
 * el antebrazo y la palma del otro brazo (`otro`, su estado). `b`: {hombro, hombros, k, muneca}.
 */
export function choqueDelCodo(b, fijo, otro) {
  const { k } = b;
  const hacia = unitario(restar(b.hombro, b.hombros));
  const articulacion = sumar(b.hombro, escalar(hacia, -BRAZO.adentroHombro * k));
  const [rb, rc, ra] = [BRAZO.brazo * k, BRAZO.codo * k, BRAZO.antebrazo * k];
  const otros = [];
  if (otro?.codo) {
    const otroArt = sumar(otro.hombro, escalar(unitario(restar(otro.hombro, otro.hombros)), -BRAZO.adentroHombro * otro.k));
    otros.push(prim(otroArt, otro.codo, BRAZO.brazo * otro.k), prim(otro.codo, otro.muneca, BRAZO.antebrazo * otro.k));
    if (otro.mano) otros.push(prim(otro.mano.puntos[0], otro.mano.puntos[9], 0.4 * norma(restar(otro.mano.puntos[9], otro.mano.puntos[0]))));
  }
  const marco = fijo.marco;
  return (codo) => {
    let c = 0;
    let cb = 0;
    const dentro = (q, r) => {
      const d = r + HOLGURA_CRUCES - Math.min(sdRevolucionRapida(q, marco, PERFIL_TORSO), sdRevolucionRapida(q, marco, PERFIL_PANTALON));
      if (d > 0) c += d * d;
    };
    dentro(codo, rc);
    dentro(mezclar(articulacion, codo, 0.75), rb);
    for (const t of [0.3, 0.55, 0.8]) dentro(mezclar(codo, b.muneca, t), ra);
    if (otros.length) {
      for (const P of [prim(articulacion, codo, rb), prim(codo, b.muneca, ra)]) {
        for (const Q of otros) {
          const d = profundidadPrimitivas(P, Q) + HOLGURA_CRUCES;
          if (d > 0) cb += d * d;
        }
      }
    }
    return PESO_CHOQUE_CODO * (c + cb);
  };
}

/**
 * Las partes de la separación entre brazos. Un episodio es una racha de cuadros en que alguna pieza de un
 * brazo toca alguna del otro (con un cuadro de más a cada lado); los episodios que se enciman o quedan a
 * menos de JUNTAR_EPISODIOS s forman un grupo, y por grupo se decide UNA vez:
 *   - quién pasa por delante (así el orden de adelante a atrás es el mismo para todas las piezas): nunca
 *     el que la tabla para señalar tiene tocando o apuntando, ni el de una letra (bloqueo); si no, el de la
 *     mano que toca el antebrazo o el brazo del otro (BRAZO: la mano baja por delante del otro antebrazo);
 *     si las dos o ninguna, el que ya iba más adelante;
 *   - la dirección FIJA `u` en que se aparta (de la derecha a la izquierda: el izquierdo se mueve hacia +u y
 *     el derecho hacia −u): adelante, sin la parte a lo largo de la pieza del otro (de frente se ve igual y
 *     nunca va hacia el pecho). Si en el grupo solo se tocan las dos manos y de lado (palma con palma), en
 *     la dirección del contacto y la mitad cada una.
 * En cada cuadro, el de adelante recorre lo justo para que ninguna pieza suya toque las del otro.
 */
function partesDeContacto(estado, tiempos, bloqueo, palma, depurar = null) {
  const n = estado.length;
  const piezas = estado.map((par) => par.map((b) => b?.piezas ?? null));
  const contactos = piezas.map(([I, D]) => (I && D ? paresEntreBrazos(I, D).filter((c) => c.prof > -0.003 && !(c.a === "brazo" && c.b === "brazo")) : []));
  const grupos = [];
  let actual = null;
  for (let f = 0; f < n; f++) {
    if (!contactos[f].length) continue;
    if (!actual || tiempos[f] - tiempos[actual.ultimo] > JUNTAR_EPISODIOS) {
      actual = { primero: f, ultimo: f, voto: [0, 0], z: 0, lateral: true, normal: [0, 0, 0], adelanteDe: [[0, 0, 0], [0, 0, 0]], bloqueo: [0, 0], hondos: [] };
      grupos.push(actual);
    }
    actual.ultimo = f;
    actual.hondos.push({ f, prof: Math.max(...contactos[f].map((c) => c.prof)) });
    for (const c of contactos[f]) {
      const w = Math.max(c.prof + 0.003, 1e-4);
      if (c.a === "mano" && c.b !== "mano") actual.voto[0] += w;
      if (c.b === "mano" && c.a !== "mano") actual.voto[1] += w;
      actual.z += w * (c.puntoA[2] - c.puntoB[2]); // > 0: la pieza izquierda va más adelante
      if (!(c.a === "mano" && c.b === "mano") || Math.abs(c.normal[2]) > 0.5) actual.lateral = false;
      actual.normal = sumar(actual.normal, escalar(c.normal, w));
      // adelante, sin la parte a lo largo de la pieza del otro si es un antebrazo o un brazo (una mano no
      // tiene un eje claro: ahí, adelante)
      const adelanteDe = (prim0, nombre) => (nombre !== "mano" && prim0.a !== prim0.b ? porDelante(unitario(restar(prim0.b, prim0.a))) : [0, 0, 1]);
      actual.adelanteDe[0] = sumar(actual.adelanteDe[0], escalar(adelanteDe(c.primB, c.b), w));
      actual.adelanteDe[1] = sumar(actual.adelanteDe[1], escalar(adelanteDe(c.primA, c.a), w));
    }
    actual.bloqueo = [Math.max(actual.bloqueo[0], bloqueo[f][0]), Math.max(actual.bloqueo[1], bloqueo[f][1])];
  }
  const partes = [];
  for (const g of grupos) {
    const puede = [g.bloqueo[0] < 1, g.bloqueo[1] < 1];
    if (!puede[0] && !puede[1]) continue;
    let u;
    let pesos;
    if (g.lateral && puede[0] && puede[1] && norma(g.normal) > 1e-9) {
      [u, pesos] = [unitario(g.normal), [0.5, 0.5]];
    } else {
      const opcion = (quien) => {
        const adelante = norma(g.adelanteDe[quien]) > 1e-6 ? unitario(g.adelanteDe[quien]) : [0, 0, 1];
        return quien === 0 ? [adelante, [1, 0]] : [escalar(adelante, -1), [0, 1]];
      };
      let quien;
      if (g.bloqueo[0] > 0 && g.bloqueo[1] <= 0) quien = 1;
      else if (g.bloqueo[1] > 0 && g.bloqueo[0] <= 0) quien = 0;
      else {
        // el que menos tiene que moverse en los cuadros más hondos (a igualdad, la mano que toca el antebrazo
        // o el brazo del otro, o el que ya iba adelante)
        const hondos = [...g.hondos].sort((x, y) => y.prof - x.prof).slice(0, 3);
        const costo = [0, 1].map((q) => {
          const [uq, pq] = opcion(q);
          return hondos.reduce((suma, { f }) => suma + recorridoEn(estado[f], piezas[f], null, null, uq, pq), 0);
        });
        const preferido = g.voto[0] !== g.voto[1] ? (g.voto[0] > g.voto[1] ? 0 : 1) : g.z >= 0 ? 0 : 1;
        quien = costo[1 - preferido] < 0.8 * costo[preferido] ? 1 - preferido : preferido;
      }
      if (!puede[quien]) quien = 1 - quien;
      [u, pesos] = opcion(quien);
    }
    partes.push({ u, pesos, desde: Math.max(0, g.primero - 1), hasta: Math.min(n - 1, g.ultimo + 1), t: new Array(n).fill(0) });
  }
  if (depurar) depurar({ partes: partes.map((p) => ({ desde: p.desde, hasta: p.hasta, u: p.u.map((v) => +v.toFixed(3)), pesos: p.pesos })) });
  return partes;
}

// Las parejas de piezas entre los dos brazos que se separan moviendo la muñeca (dos brazos, arriba del
// codo, los aparta el codo).
const PARES_ENTRE_BRAZOS = ["mano", "antebrazo", "brazo"].flatMap((a) => ["mano", "antebrazo", "brazo"].map((b) => [a, b])).filter(([a, b]) => !(a === "brazo" && b === "brazo"));

/** Los contactos entre las piezas del brazo izquierdo `I` y las del derecho `D` (normal de D hacia I), el más hondo primero. */
function paresEntreBrazos(I, D) {
  const salida = [];
  for (const a of ["mano", "antebrazo", "brazo"]) {
    for (const b of ["mano", "antebrazo", "brazo"]) {
      if (!I[a] || !D[b]) continue;
      const c = contactoPiezas(I[a], D[b]);
      if (c.prof > -Infinity) salida.push({ ...c, a, b });
    }
  }
  return salida.sort((x, y) => y.prof - x.prof);
}

/**
 * Cuánto hay que mover las muñecas (el izquierdo `pesos[0]`·t hacia +u y el derecho `pesos[1]`·t hacia −u)
 * para que la pieza `a` del izquierdo y la `b` del derecho queden a HOLGURA_CRUCES: se avanza a pasos y luego
 * se afina a la mitad (el codo se queda quieto en la prueba; se vuelve a poner con el estado).
 */
function recorridoEn(est, pz, a, b, u, pesos) {
  if (!pz[0] || !pz[1]) return 0;
  const pares = a ? [[a, b]] : PARES_ENTRE_BRAZOS;
  const prof = (t) => {
    const I = pesos[0] > 0 ? moverEstado(est[0], escalar(u, t * pesos[0])).pz : pz[0];
    const D = pesos[1] > 0 ? moverEstado(est[1], escalar(u, -t * pesos[1])).pz : pz[1];
    let max = -Infinity;
    for (const [x, y] of pares) if (I[x] && D[y]) max = Math.max(max, profundidadPiezas(I[x], D[y]));
    return max;
  };
  const meta = -HOLGURA_CRUCES;
  const inicial = prof(0);
  if (inicial <= meta) return 0;
  let [bajo, alto] = [0, null];
  let mejor = [inicial, 0];
  for (let t = 0.01; t <= RECORRIDO_MAXIMO + 1e-9; t += 0.01) {
    const d = prof(t);
    if (d <= meta) { alto = t; break; }
    if (d < mejor[0] - 1e-4) mejor = [d, t];
    bajo = t;
  }
  // en esa dirección no se separan: lo que más los separa (y si moverse no ayuda, nada)
  if (alto === null) return mejor[0] < inicial - 0.002 ? mejor[1] : 0;
  for (let k = 0; k < 5; k++) {
    const medio = (bajo + alto) / 2;
    if (prof(medio) <= meta) alto = medio; else bajo = medio;
  }
  return alto;
}

/**
 * Cuánto mueve la muñeca el punto de contacto de la pieza `nombre` del brazo `b` (1: igual que la muñeca).
 * La mano, todo; el antebrazo con el codo quieto, su fracción desde el codo; y, como el codo también se
 * vuelve a poner, al menos la fracción del punto en la recta del hombro a la muñeca (con el brazo casi
 * estirado, el codo no puede apartarse y lo único que sirve es mover la muñeca).
 */
function alcanceDeMuneca(nombre, prim0, s, b, punto0) {
  if (nombre === "mano") return 1;
  if (!prim0 || !b) return 0;
  const eje = restar(b.muneca, b.hombro);
  const palanca = acotar(punto(restar(punto0, b.hombro), eje) / Math.max(punto(eje, eje), 1e-9), 0, 1);
  if (nombre === "antebrazo") {
    if (prim0.a === prim0.b) return 1; // la esfera de la muñeca
    return Math.max(prim0.rb < prim0.ra ? s : 0.1 * s, palanca); // el antebrazo (se afina hacia la muñeca) o el puño
  }
  return palanca; // el brazo
}

const RECORRIDO_MAXIMO = 0.12; // m: lo más que se mueve una muñeca por una pareja
const JUNTAR_EPISODIOS = 0.3; // s
const ALCANCE_MINIMO = 0.3; // con menos, mover la muñeca casi no aparta el punto: lo resuelve el codo

/** La dirección «por delante» de una pieza que toca el eje `eje` (unitario): adelante (+z) sin la parte a lo largo del eje. */
function porDelante(eje) {
  return perpendicular([0, 0, 1], eje, [0, 1, 0]);
}
