// N18 · Límites del avatar: lo que una mano humana puede hacer respecto a su antebrazo, venga de donde
// venga el clip. Sin three.js (se prueba con node).
//
// La orientación de la mano respecto al antebrazo se separa en tres partes, cada una con su tope humano:
//   1. giro del antebrazo (pronación–supinación) alrededor del antebrazo: 0 = neutro (con el codo
//      doblado, el pulgar hacia el hombro, como al dar la mano), + = supinación (palma arriba);
//   2. doblez hacia la palma (+) o hacia el dorso (−), sobre el eje meñique → índice de la mano;
//   3. doblez de lado, sobre la normal de la palma: hacia el meñique (+) o hacia el pulgar (−).
// Es mano = antebrazo · Ry(giro) · Rx(palma) · Rz(lado), con el lado en (−90°, 90°]. Los topes se aplican
// siempre con la misma regla (sin cambiar de regla en un ángulo, que crea brincos): el giro se acota y el
// doblez se lleva a una elipse por cuadrante (palma/dorso × pulgar/meñique).
//
// Qué se calcula una vez por clip (prepararClip de avatar.js, como la tabla para señalar) y se guarda:
//   - planearMano: el giro de cada mano en todo el clip con programación dinámica (como el clip se conoce
//     antes de reproducirlo), con el volteo de palma de MediaPipe como opción, escogiendo con el error
//     que queda DESPUÉS de los topes; luego el doblez dentro de sus topes. Gira la mano del clip.
//   - planearDedos: los ángulos de los dedos con sus rangos, una velocidad máxima en °/s y, donde los datos
//     no son confiables (cambios imposibles, formas raras, mano vista de canto), acercados a lo que
//     muestran los cuadros confiables vecinos o, si no hay, a una mano relajada.
//   - referenciasDelClip: el antebrazo con que se mide cada cuadro (el codo que pondrá la página).
// Al dibujar solo se interpola (mezclarPlan, en mezclarPoses: el giro y el doblez como números, así
// una transición nunca toma el camino largo) y limitarMano revisa los topes con el antebrazo del plan
// llevado hacia el dibujado (marcoDeReferencia); el codo, además, se acomoda antes que torcer la mano
// (excesoDeMano, en codoNatural). Las letras del deletreo y los cuadros en que la tabla para señalar toca
// o apunta conservan el cono de antes (peso 0).
import {
  MAX_PASO_CODO, MUNECA_MAXIMA, angulosDeMano, codoNatural, cruz, escalar, espejo, limitarMuneca, manoRelajada, marcoMano, mezclar, norma, punto,
  restar, sumar, unitario, cuaternionDeMarco, marcoDeCuaternion, slerp,
} from "./cinematica.js";

const grados = (g) => (g * Math.PI) / 180;
const acotar = (v, bajo, alto) => Math.min(Math.max(v, bajo), alto);
const envolver = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const suave = (t) => { const u = acotar(t, 0, 1); return u * u * (3 - 2 * u); };

/** Con `activo: false` el avatar dibuja como antes de N18 (para comparar y para las pruebas). */
export const OPCIONES_MANO = { activo: true };

// Topes humanos (radianes). Pronación–supinación ~85° + 90° (unos 175° en total); la muñeca se dobla
// ~75° hacia la palma, ~65° hacia el dorso, ~20° hacia el pulgar y ~30° hacia el meñique.
export const TOPES_MANO = {
  pronacion: grados(85), supinacion: grados(90), palma: grados(75), dorso: grados(65), pulgar: grados(20), menique: grados(30),
};
// Con el codo casi recto el plano del codo (de donde sale el giro neutro) casi no existe, y el hombro
// también puede girar la mano: el tope de giro se abre poco a poco entre estas dos flexiones del codo.
export const FLEX_SIN_TOPE = grados(8);
export const FLEX_CON_TOPE = grados(20);
// Velocidades máximas (rad/s), en el tiempo del clip: no dependen de los cuadros por segundo de la pantalla.
export const VELOCIDAD_GIRO = grados(720);
export const VELOCIDAD_DEDOS = grados(720);

// ---------- Marco del antebrazo y descomposición (brazo derecho; el izquierdo se refleja) ----------

/**
 * Marco del antebrazo de un brazo derecho [x, y, z]: y del codo a la muñeca, x la dirección neutra del
 * pulgar (del codo hacia el hombro, sin la parte a lo largo del antebrazo) y z = x × y. Con el brazo casi
 * recto se suma un poco de «adelante» para que no brinque (colgando, el pulgar neutro va adelante).
 */
export function marcoAntebrazo(hombro, codo, muneca) {
  const y = unitario(restar(muneca, codo));
  const quitarY = (v) => restar(v, escalar(y, punto(v, y)));
  const x = unitario(sumar(quitarY(restar(hombro, codo)), escalar(quitarY([0, 0, 1]), 0.005)));
  return [x, y, cruz(x, y)];
}

// Cuándo el antebrazo dibujado y el del plan se parecen (ángulo entre los dos): hasta 30° se mide con
// el dibujado y desde 60° con el del plan, pasando poco a poco. En las transiciones de hoy el codo de
// las poses mezcladas encoge el antebrazo de los datos (hasta 5 cm en PIJAMA) y el dibujado apunta a
// cualquier lado: seguirlo hacía girar la mano 10,000 °/s.
const PARECIDO = [Math.cos(grados(60)), Math.cos(grados(30))];

/**
 * El marco del plan F llevado hacia el antebrazo dibujado (de `codo` a `muneca`) por el giro más corto,
 * todo si los dos se parecen y nada si no (así el giro neutro viaja con el antebrazo sin torcerse).
 */
function marcoConReferencia(codo, muneca, F) {
  const y = unitario(restar(muneca, codo));
  const c = acotar(punto(F[1], y), -1, 1);
  const w = suave((c - PARECIDO[0]) / (PARECIDO[1] - PARECIDO[0]));
  if (w <= 0) return F;
  const eje = cruz(F[1], y);
  if (norma(eje) < 1e-9) return F;
  const angulo = w * Math.acos(c);
  const e = unitario(eje);
  const [co, si] = [Math.cos(angulo), Math.sin(angulo)];
  const girar = (v) => sumar(sumar(escalar(v, co), escalar(cruz(e, v), si)), escalar(e, punto(e, v) * (1 - co)));
  return F.map(girar);
}

/** Flexión del codo (0 = recto), en radianes. */
export const flexionDelCodo = (hombro, codo, muneca) =>
  Math.acos(acotar(punto(unitario(restar(codo, hombro)), unitario(restar(muneca, codo))), -1, 1));

/** La mano H (columnas [x, y, z]) escrita en el marco F: M[i][j] = F_i · H_j. */
const enMarco = (F, H) => F.map((f) => H.map((h) => punto(f, h)));

/** M = Ry(giro) · Rx(palma) · Rz(lado), por filas. */
function matriz(giro, palma, lado) {
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(giro), Math.sin(giro), Math.cos(palma), Math.sin(palma), Math.cos(lado), Math.sin(lado)];
  return [
    [ca * cc + sa * sb * sc, -ca * sc + sa * sb * cc, sa * cb],
    [cb * sc, cb * cc, -sb],
    [-sa * cc + ca * sb * sc, sa * sc + ca * sb * cc, ca * cb],
  ];
}

/** {giro, palma, lado} exactos de M, con el lado en (−π/2, π/2]. */
function descomponer(M) {
  let palma = Math.asin(acotar(-M[1][2], -1, 1));
  let giro = Math.atan2(M[0][2], M[2][2]);
  let lado = Math.atan2(M[1][0], M[1][1]);
  if (Math.abs(lado) > Math.PI / 2) [giro, palma, lado] = [envolver(giro + Math.PI), envolver(Math.PI - palma), envolver(lado + Math.PI)];
  return { giro, palma, lado };
}

/** El doblez (palma, lado) que deja la dirección de los dedos de M con el giro dado: lo demás de M es giro sobre la mano. */
function dobladoCon(M, giro) {
  const [ca, sa] = [Math.cos(giro), Math.sin(giro)];
  const y = [M[0][1], M[1][1], M[2][1]]; // los dedos (columna y), en el marco del antebrazo
  const yp = [ca * y[0] - sa * y[2], y[1], sa * y[0] + ca * y[2]]; // Ry(−giro) · y
  return { palma: Math.atan2(yp[2], yp[1]), lado: Math.asin(acotar(-yp[0], -1, 1)) };
}

/**
 * Los topes del giro con el codo doblado `flex`: con el codo casi recto se abren poco a poco hasta no
 * acotar (un poco más de media vuelta a cada lado, porque el giro se mide cerca de la guía).
 */
export function topesDeGiro(flex, topes = TOPES_MANO) {
  const abierto = 1 - suave((flex - FLEX_SIN_TOPE) / (FLEX_CON_TOPE - FLEX_SIN_TOPE));
  const todo = grados(200);
  return [-topes.pronacion - Math.max(0, todo - topes.pronacion) * abierto, topes.supinacion + Math.max(0, todo - topes.supinacion) * abierto];
}

/** El doblez llevado a la elipse de su cuadrante (palma/dorso × pulgar/meñique); igual si ya cabe. */
export function acotarDoblez(palma, lado, topes = TOPES_MANO) {
  const p = palma >= 0 ? topes.palma : topes.dorso;
  const l = lado >= 0 ? topes.menique : topes.pulgar;
  const e = (palma / p) ** 2 + (lado / l) ** 2;
  return e <= 1 ? [palma, lado] : [palma / Math.sqrt(e), lado / Math.sqrt(e)];
}

/**
 * El error (radianes) que queda con el giro dado después de los topes, con la mano M de los datos y con
 * ella volteada (girada 180° sobre su propio eje: el volteo de palma por dorso de MediaPipe). Las dos
 * tienen los dedos hacia el mismo lado, así que el doblez es el mismo y solo cambia el giro sobre la mano.
 */
function erroresCon(M, giro) {
  const { palma, lado } = dobladoCon(M, giro);
  const [p, l] = acotarDoblez(palma, lado);
  const N = matriz(giro, p, l);
  const columna = (j) => M[0][j] * N[0][j] + M[1][j] * N[1][j] + M[2][j] * N[2][j];
  const [c0, c1, c2] = [columna(0), columna(1), columna(2)];
  const angulo = (traza) => Math.acos(acotar((traza - 1) / 2, -1, 1));
  return [angulo(c0 + c1 + c2), angulo(-c0 + c1 - c2)];
}

/** Columnas del marco F · M. */
const marcoDe = (F, M) => [0, 1, 2].map((j) => sumar(sumar(escalar(F[0], M[0][j]), escalar(F[1], M[1][j])), escalar(F[2], M[2][j])));

/** Gira la mano anatómica ({puntos, palmares}) sobre la muñeca, del marco H al marco H2 (columnas). */
function girarDeA(mano, H, H2) {
  const w = mano.puntos[0];
  const rotar = (v) => {
    const local = H.map((h) => punto(h, v));
    return sumar(sumar(escalar(H2[0], local[0]), escalar(H2[1], local[1])), escalar(H2[2], local[2]));
  };
  return { ...mano, puntos: mano.puntos.map((p) => sumar(w, rotar(restar(p, w)))), palmares: mano.palmares?.map(rotar) ?? [] };
}

const reflejarMano = (mano) => ({ ...mano, puntos: mano.puntos.map(espejo), palmares: mano.palmares?.map(espejo) ?? [] });
const reflejarRef = ({ hombro, codo, muneca }) => ({ hombro: espejo(hombro), codo: espejo(codo), muneca: espejo(muneca) });

/**
 * {giro, palma, lado} (radianes) de la mano `puntos` (21) respecto al antebrazo `ref` ({hombro, codo,
 * muneca}); `derecha`: brazo derecho (el izquierdo se refleja, así los ángulos significan lo mismo).
 */
export function angulosEnAntebrazo(puntos, ref, derecha) {
  if (!derecha) return angulosEnAntebrazo(puntos.map(espejo), reflejarRef(ref), true);
  return descomponer(enMarco(marcoAntebrazo(ref.hombro, ref.codo, ref.muneca), marcoMano(puntos)));
}

/** La representación de `b` (±2π) para ir desde `a`: la más corta que menos sale de [bajo, alto]. */
export function caminoHacia(a, b, [bajo, alto]) {
  let mejor = b;
  let costo = Infinity;
  for (const c of [b - 2 * Math.PI, b, b + 2 * Math.PI]) {
    const exceso = Math.max(0, Math.max(a, c) - alto, bajo - Math.min(a, c));
    const k = Math.abs(c - a) + 2 * exceso;
    if (k < costo) [mejor, costo] = [c, k];
  }
  return mejor;
}

// ---------- Límite al dibujar ----------

/**
 * La mano anatómica ({puntos, palmares}) girada sobre la muñeca lo justo para que su giro, su doblez
 * hacia la palma o el dorso y su doblez de lado queden dentro de los topes humanos, respecto al antebrazo
 * dibujado (`hombro`, `codo`, `muneca`). Sin memoria del cuadro anterior: `guia` ({giro, palma, lado},
 * del plan del clip, mezclado en las transiciones) dice de qué lado está la mano cuando una medida da
 * casi media vuelta (sin ella, cerca de 180° no se sabe hacia dónde regresarla).
 * `marcoRef` (opcional, marcoDeReferencia de la pose): de él sale el giro neutro, y del antebrazo
 * dibujado, hacia dónde va el antebrazo. En el clip el codo del plan y el dibujado son casi el mismo; en
 * una transición el codo dibujado puede dar un brinco (el brazo se estira o se encoge), y medir el giro
 * con él hacía que la mano diera media vuelta en un cuadro.
 * `peso` (0–1) es cuánto valen los topes del doblez: con 0, en vez de ellos, el cono parejo de
 * limitarMuneca de antes (las letras del deletreo, que conservan su forma, y los cuadros en que la tabla
 * para señalar toca o apunta, que ya dejó la mano donde debe); entre 0 y 1 se pasa de uno a otro
 * abriendo poco a poco la elipse y cerrando el cono. `pesoGiro` (0–1), lo mismo para el tope del giro
 * (0 solo en las letras). Si la mano ya cabe, devuelve la misma mano.
 */
export function limitarMano(mano, { hombro, codo, muneca, derecha, guia = null, peso = 1, pesoGiro = 1, topes = TOPES_MANO, marcoRef = null }) {
  if (!mano) return mano;
  if (peso <= 0 && pesoGiro <= 0) return limitarMuneca(mano, codo, muneca);
  const efectivos = topesConPeso(peso, pesoGiro, topes);
  let nueva;
  if (derecha) nueva = limitarDerecha(mano, hombro, codo, muneca, guia, efectivos, marcoRef);
  else {
    const reflejada = limitarDerecha(reflejarMano(mano), espejo(hombro), espejo(codo), espejo(muneca), guia, efectivos, marcoRef);
    nueva = reflejada && reflejarMano(reflejada);
  }
  const limitada = nueva ?? mano;
  return peso >= 1 ? limitada : limitarMuneca(limitada, codo, muneca, MUNECA_MAXIMA + (Math.PI - MUNECA_MAXIMA) * peso);
}

/** Los topes con `peso` (doblez) y `pesoGiro` < 1: abiertos hasta no acotar nada con peso 0. */
export function topesConPeso(peso = 1, pesoGiro = 1, topes = TOPES_MANO) {
  if (peso >= 1 && pesoGiro >= 1) return topes;
  const abrir = (tope) => tope + (2 * Math.PI - tope) * (1 - peso);
  return {
    pronacion: topes.pronacion + 2 * Math.PI * (1 - pesoGiro), supinacion: topes.supinacion + 2 * Math.PI * (1 - pesoGiro),
    palma: abrir(topes.palma), dorso: abrir(topes.dorso), pulgar: abrir(topes.pulgar), menique: abrir(topes.menique),
  };
}

/** limitarMano en un brazo derecho; null si no hay que girar nada. */
function limitarDerecha(mano, hombro, codo, muneca, guia, topes, marcoRef) {
  const F = marcoRef ? marcoConReferencia(codo, muneca, marcoRef) : marcoAntebrazo(hombro, codo, muneca);
  const H = marcoMano(mano.puntos);
  const M = enMarco(F, H);
  const exacto = descomponer(M);
  let { giro, palma } = exacto;
  const { lado } = exacto;
  if (guia) {
    // del lado de la guía: la medida y el plan casi nunca difieren media vuelta (solo ahí brincaría)
    giro = guia.giro + envolver(giro - guia.giro);
    palma = guia.palma + envolver(palma - guia.palma);
  }
  const [bajo, alto] = topesDeGiro(flexionDelCodo(hombro, codo, muneca), topes);
  const [pDentro, lDentro] = acotarDoblez(palma, lado, topes);
  if (giro >= bajo && giro <= alto && pDentro === palma && lDentro === lado) return null; // ya cabe
  // Con la mano doblada ~90° hacia la palma o el dorso, el giro y el doblez de lado giran casi sobre el
  // mismo eje y su reparto es ruido: ahí se toma el giro de la guía (o, sin guía, el que no dobla de
  // lado), pasando poco a poco. Solo pasa fuera de los topes del doblez (|palma| > 75°).
  const w = suave((Math.abs(Math.cos(palma)) - 0.1) / 0.15);
  const sinLado = guia ? guia.giro : giro - Math.sin(palma) * lado;
  const giroUsado = w * giro + (1 - w) * sinLado;
  const giroC = acotar(giroUsado, bajo, alto);
  const cambiaGiro = Math.abs(giroC - giro) > 1e-9;
  let [p, l] = [palma, lado];
  if (cambiaGiro) {
    const nuevo = dobladoCon(M, giroC); // el doblez que deja los dedos donde estaban, con el giro nuevo
    [p, l] = [palma + envolver(nuevo.palma - palma), nuevo.lado];
  }
  const [pc, lc] = acotarDoblez(p, l, topes);
  if (!cambiaGiro && pc === p && lc === l) return null;
  return girarDeA(mano, H, marcoDe(F, matriz(giroC, pc, lc)));
}

/**
 * Para codoNatural: una función codo → cuánto (radianes) quedaría la mano (21 puntos) fuera de los topes
 * de giro y de doblez con ese codo. Con la `guia`, del lado del plan. Así el codo (el hombro, que gira
 * el brazo) se acomoda antes que torcer la mano, como hace una persona.
 */
export function excesoDeMano(puntos, hombro, muneca, derecha, guia = null, topes = TOPES_MANO) {
  const R = derecha ? (v) => v : espejo;
  const [h, w] = [R(hombro), R(muneca)];
  const H = marcoMano(derecha ? puntos : puntos.map(espejo));
  return (codo) => {
    const c = R(codo);
    const M = enMarco(marcoAntebrazo(h, c, w), H);
    let { giro, palma, lado } = descomponer(M);
    if (guia) [giro, palma] = [guia.giro + envolver(giro - guia.giro), guia.palma + envolver(palma - guia.palma)];
    const [bajo, alto] = topesDeGiro(flexionDelCodo(h, c, w), topes);
    const [pc, lc] = acotarDoblez(palma, lado, topes);
    return Math.max(0, giro - alto, bajo - giro) + Math.hypot(palma - pc, lado - lc);
  };
}

// ---------- Plan del giro por clip ----------

/**
 * Planea el giro (programación dinámica sobre una rejilla de giros, en todo el clip). `costo(f, s)`:
 * cuánto cuesta el giro s (grados) en el cuadro f; `permitido(f, s)`: si s cabe en los topes del cuadro;
 * `paso`: lo más que cambia de un cuadro al siguiente (grados). La rejilla da la vuelta completa (con el
 * codo recto el giro no se acota), y el cambio entre cuadros se mide por el camino corto.
 * Devuelve el giro planeado de cada cuadro (grados, en (−180, 180]).
 */
export function planearGiros(n, costo, permitido, { rejilla = 5, paso = 48, suavidad = 0.5 } = {}) {
  if (!n) return [];
  const estados = [];
  for (let s = -180 + rejilla; s <= 180 + 1e-9; s += rejilla) estados.push(s);
  const E = estados.length;
  const alcance = Math.max(1, Math.floor(paso / rejilla + 1e-9));
  const caro = 1e12;
  const local = (f) => Float64Array.from(estados, (s) => (permitido(f, s) ? costo(f, s) : caro));
  let acumulado = local(0);
  const atras = [];
  for (let f = 1; f < n; f++) {
    const aqui = local(f);
    const previo = acumulado;
    const elegido = new Int16Array(E);
    acumulado = new Float64Array(E);
    for (let j = 0; j < E; j++) {
      let mejor = Infinity;
      for (let d = -alcance; d <= alcance; d++) {
        const i = (j + d + E) % E;
        const c = previo[i] + suavidad * (d * rejilla) ** 2;
        if (c < mejor) { mejor = c; elegido[j] = i; }
      }
      acumulado[j] = mejor + aqui[j];
    }
    atras.push(elegido);
  }
  let j = 0;
  for (let k = 1; k < E; k++) if (acumulado[k] < acumulado[j]) j = k;
  const salida = new Array(n);
  for (let f = n - 1; f >= 0; f--) {
    salida[f] = estados[j];
    if (f > 0) j = atras[f - 1][j];
  }
  return salida;
}

/** Media ponderada en el tiempo (núcleo gaussiano de `sigma` cuadros) de los valores con peso, más `extra` con peso `w0`. */
function rellenar(valores, pesos, sigma, extra = null, w0 = 0) {
  const n = valores.length;
  const r = Math.ceil(3 * sigma);
  return valores.map((v, f) => {
    let [suma, total] = [extra === null ? 0 : extra * w0, extra === null ? 0 : w0];
    for (let g = Math.max(0, f - r); g <= Math.min(n - 1, f + r); g++) {
      if (g === f) continue;
      const k = Math.exp(-0.5 * ((g - f) / sigma) ** 2) * pesos[g];
      suma += k * valores[g];
      total += k;
    }
    return total > 1e-9 ? suma / total : v;
  });
}

// Cuánto cuesta escoger la palma volteada (grados², como un error de 40°) y el gusto por el giro
// neutro: con pocos datos, la mano no se queda en un tope.
const COSTO_VOLTEO = 40 ** 2;
const GUSTO_NEUTRO = 0.002;

/**
 * El codo que pondrá la página en cada cuadro del clip para el brazo `br` (el mismo codoNatural, con el
 * del cuadro anterior deslizándose lo que se desliza a 60 cuadros/s). `ejeDe(f)`: eje de la mano;
 * `munecaDe(f)`: dónde queda la muñeca.
 */
function codosDelClip(clip, br, lado, ejeDe, munecaDe, { fps, codo: params }, excesoDe = null, alfas = null) {
  // Una búsqueda por cuadro del clip, que se desliza lo de los cuadros dibujados a 60 por segundo.
  const paso = MAX_PASO_CODO * Math.max(1, Math.round(60 / fps));
  let alfa = null;
  return clip.map((pose, f) => {
    const [hombro, codoDatos, munecaDatos] = [br.hombro, br.codo, br.muneca].map((j) => pose.cuerpo[j]);
    // con los largos fijos con que se dibuja (parte de cruces de N18), si los hay
    const largos = params.largos?.[lado] ?? { brazo: norma(restar(codoDatos, hombro)), antebrazo: norma(restar(munecaDatos, codoDatos)) };
    const exceso = excesoDe ? excesoDe(f, hombro) : null;
    const elegido = codoNatural({
      hombro, muneca: munecaDe(f), ejeMano: ejeDe(f), ...largos, polo: params.polo[lado], alfaAnterior: alfa, torso: params.torso, excesoDeMano: exceso, paso,
    });
    alfa = elegido.alfa;
    if (alfas) alfas[f] = alfa;
    return elegido.codo;
  });
}

/**
 * Planea la orientación de las manos de un clip (cuadros ya suavizados, con las dos manos rellenas) y
 * gira cada mano del clip a la planeada. `brazos`: los del esqueleto; `vistos[m][f]`: si la mano m se vio
 * en el cuadro f (las copias de rellenarManos no son dato); `opciones`: {fps, codo: {polo, torso}}.
 * Guarda en cada cuadro `guias` (el plan, en radianes) y devuelve, por mano, el giro planeado (grados).
 *
 * Por cuadro: la confianza (solo para planear) es 0 en las copias, baja con el codo casi recto y cuando
 * los datos doblan la muñeca más de lo que se puede (la mano cortada en el borde del video sale de
 * cabeza). El giro sale de planearGiros con el costo = el error que queda después de los topes, con
 * la palma de los datos o volteada; el doblez es el que deja los dedos como en los datos con ese giro,
 * dentro de su elipse (en las copias, el de los cuadros vistos cercanos). La mano gira sobre la muñeca.
 */
export function planearMano(clip, brazos, vistos, opciones) {
  const n = clip.length;
  const fps = opciones.fps;
  const planes = [null, null];
  clip.forEach((pose) => { pose.guias = [null, null]; });
  for (const [lado, br] of Object.entries(brazos)) {
    const m = br.mano;
    if (!clip.some((c) => c.manos[m])) continue;
    const derecha = lado === "der";
    const datos = clip.map((c) => c.manos[m]); // las manos de los datos (no cambian entre pasadas)
    const nunca = !vistos[m].some(Boolean);
    let resultado = null;
    for (let pasada = 0; pasada < 2; pasada++) {
      // Primero el codo como lo pone la página con las manos de los datos; luego, con las manos ya
      // planeadas y acomodándose a sus topes (excesoDeMano), como lo pondrá al dibujarlas.
      const previo = resultado;
      const manosAhora = previo ? previo.manos : datos;
      const excesoDe = previo ? (f, hombro) => excesoDeMano(previo.manos[f], hombro, clip[f].cuerpo[br.muneca], derecha, previo.guias[f]) : null;
      const codos = codosDelClip(clip, br, lado, (f) => unitario(restar(manosAhora[f][9], manosAhora[f][0])), (f) => clip[f].cuerpo[br.muneca], opciones, excesoDe);
      resultado = planearBrazo(clip, br, derecha, datos, codos, vistos[m], nunca, fps);
    }
    resultado.manos.forEach((mano, f) => { clip[f].manos[m] = mano; clip[f].guias[m] = resultado.guias[f]; });
    planes[m] = resultado.giros;
  }
  return planes;
}

/**
 * Una pasada de planearMano para un brazo, con los codos dados. `extra` (replanearMano): {munecas, fijos}: las
 * muñecas de cada cuadro (si no, las de los datos) y los cuadros cuya mano no se toca (la tabla para señalar):
 * ahí el plan sigue el giro que ya tiene la mano, para llegar a él sin brincos.
 */
function planearBrazo(clip, br, derecha, datos, codos, visto, nunca, fps, { munecas = null, fijos = null } = {}) {
  const n = clip.length;
  const G = 180 / Math.PI;
  const R = (v) => (derecha ? v : espejo(v));
  const munecaDe = (f) => munecas?.[f] ?? clip[f].cuerpo[br.muneca];
  const F = clip.map((pose, f) => marcoAntebrazo(R(pose.cuerpo[br.hombro]), R(codos[f]), R(munecaDe(f))));
  const flex = clip.map((pose, f) => flexionDelCodo(pose.cuerpo[br.hombro], codos[f], munecaDe(f)));
  const H = datos.map((mano) => marcoMano(derecha ? mano : mano.map(espejo)));
  const M = H.map((h, f) => enMarco(F[f], h));
  const fijo = (f) => Boolean(fijos?.[f]);
  const giroFijo = M.map((m, f) => (fijo(f) ? descomponer(m).giro * G : 0));
  const confianza = M.map((m, f) => {
    if (!nunca && !visto[f]) return 0;
    const doblez = Math.acos(acotar(m[1][1], -1, 1)); // entre el antebrazo y los dedos
    const codo = 0.25 + 0.75 * suave((flex[f] - grados(5)) / grados(10));
    return codo * (1 - 0.8 * suave((doblez - grados(110)) / grados(40)));
  });

  const costoDe = (f, s) => {
    if (fijo(f)) return 1e3 * envolver((s - giroFijo[f]) / G) ** 2;
    if (confianza[f] <= 0) return GUSTO_NEUTRO * s * s;
    const [d, v] = erroresCon(M[f], s / G);
    return confianza[f] * Math.min((d * G) ** 2, (v * G) ** 2 + COSTO_VOLTEO) + GUSTO_NEUTRO * s * s;
  };
  const topes = flex.map((x) => topesDeGiro(x).map((v) => v * G));
  const dentro = (f, v) => v >= topes[f][0] - 1e-9 && v <= topes[f][1] + 1e-9;
  const permitido = (f, s) => fijo(f) || dentro(f, s) || dentro(f, s - 360) || dentro(f, s + 360);
  const giros = planearGiros(n, costoDe, permitido, { paso: (VELOCIDAD_GIRO * G) / fps });
  // El doblez con el giro planeado: el que deja los dedos como en los datos, sin brincos de ±360° en el
  // clip (un solo lado para todo el clip, el que menos se pasa de los topes) y, en los cuadros con poca
  // confianza, el de los vistos cercanos. Luego, dentro de su elipse.
  const crudo = M.map((m, f) => dobladoCon(m, giros[f] / G));
  const palmas = [];
  crudo.forEach(({ palma }, f) => { palmas.push(f ? palmas[f - 1] + envolver(palma - palmas[f - 1]) : palma); });
  const excesoCon = (k) => palmas.reduce((s, p) => s + Math.max(0, p + k - TOPES_MANO.palma, -TOPES_MANO.dorso - (p + k)), 0);
  const desplazar = [-2 * Math.PI, 0, 2 * Math.PI].reduce((a, k) => (excesoCon(k) < excesoCon(a) ? k : a), 0);
  const sigma = 0.15 * fps;
  const pal = palmas.map((p) => p + desplazar);
  const lad = crudo.map((c) => c.lado);
  const [palR, ladR] = [rellenar(pal, confianza, sigma), rellenar(lad, confianza, sigma)];
  const manos = [];
  const guias = [];
  for (let f = 0; f < n; f++) {
    if (fijo(f)) {
      // la mano como está; su guía, sus ángulos en este antebrazo (del lado del plan)
      const a = descomponer(M[f]);
      const giro = giros[f] / G + envolver(a.giro - giros[f] / G);
      manos.push(datos[f]);
      guias.push({ giro, palma: a.palma, lado: a.lado });
      continue;
    }
    const c = confianza[f];
    const [p, l] = acotarDoblez(c * pal[f] + (1 - c) * palR[f], c * lad[f] + (1 - c) * ladR[f]);
    const giro = giros[f] / G;
    const H2 = marcoDe(F[f], matriz(giro, p, l));
    const mano = datos[f];
    const girada = derecha ? girarDeA({ puntos: mano }, H[f], H2).puntos
      : girarDeA({ puntos: mano.map(espejo) }, H[f], H2).puntos.map(espejo);
    manos.push(girada);
    guias.push({ giro, palma: p, lado: l });
  }
  return { manos, guias, giros, confianza };
}

/**
 * La mano del clip planeada otra vez (planearBrazo, desde la ya planeada) con el antebrazo que de verdad se dibuja:
 * `codos[m][f]` y `munecas[m][f]` (con el codo apartado y la muñeca separada por colision.js), sin tocar los cuadros
 * `fijos[m][f]` (la tabla para señalar), a los que el plan llega sin brincos. Así la mano queda dentro de sus topes
 * respecto a ese antebrazo, con el giro a lo más VELOCIDAD_GIRO en el tiempo del clip (antes, si la separación
 * ladeaba el antebrazo, la mano giraba con él al dibujar, y como eso se prendía y se apagaba con umbrales, brincaba
 * hasta 60° en un cuadro). Donde el antebrazo no cambió, la mano casi no cambia. Deja en cada cuadro `antebrazos[m]`
 * = el dibujado (con él se mezcla y se limita) y `guias[m]`. (Planear desde las manos de los datos, sin la primera
 * pasada, giraba más la mano y dejaba más brincos: 7 glosas contra 4 en el rescate.)
 */
export function replanearMano(clip, brazos, vistos, { fps, codos, munecas, fijos }) {
  for (const [lado, br] of Object.entries(brazos)) {
    const m = br.mano;
    if (!clip.every((c, f) => c.manos[m] && codos[m]?.[f] && munecas[m]?.[f])) continue;
    const derecha = lado === "der";
    const datos = clip.map((c) => c.manos[m]);
    const nunca = !vistos[m].some(Boolean);
    const r = planearBrazo(clip, br, derecha, datos, codos[m], vistos[m], nunca, fps, { munecas: munecas[m], fijos: fijos[m] });
    // (en los cuadros de la tabla quedan la mano, la guía y el antebrazo de antes: ahí la mano puede ir doblada
    // cerca de 90°, donde el giro y el doblez de lado casi no se distinguen, y medirla con otro antebrazo cambiaba
    // cómo se mezcla entre dos cuadros)
    clip.forEach((pose, f) => {
      if (fijos[m]?.[f]) return;
      pose.manos[m] = r.manos[f];
      pose.guias[m] = r.guias[f];
      pose.antebrazos[m] = { ...pose.antebrazos[m], hombro: pose.cuerpo[br.hombro], codo: codos[m][f], muneca: munecas[m][f] };
    });
  }
}

/**
 * N18: la mano de una transición respecto al antebrazo que de verdad se dibuja (`hombro`, `codo`, `muneca`). `ext`
 * ({Fa, Fb, Aa, Ab}, de resolverTransicion de avatar.js): el marco del antebrazo dibujado en cada extremo y los
 * ángulos {giro, palma, lado} de la mano dibujada ahí (espacio derecho). En `s` (0–1, la rampa de la transición)
 * los ángulos se mezclan como números (por el camino corto dentro de los topes) y se ponen en el marco del
 * antebrazo dibujado: el de anatomía (giro neutro con el pulgar hacia el hombro) con el codo doblado, y con el
 * codo casi recto, el de los extremos mezclado y llevado al antebrazo por el giro más corto. Así la mano nunca
 * da la vuelta alrededor del antebrazo que se ve (antes se mezclaba con un antebrazo que podía apuntar a 118° del
 * dibujado, y la mano daba vueltas de 300–400°), y en los extremos sale la mano dibujada. Devuelve {mano, marco,
 * guia} (el marco y la guía, para limitarMano) o null.
 */
export function colocarEnTransicion(mano, { hombro, codo, muneca, derecha }, { Fa, Fb, Aa, Ab }, s) {
  if (!mano) return null;
  if (Math.max(Math.abs(Aa.palma), Math.abs(Ab.palma)) > PALMA_PARA_MEZCLAR) return null; // (como mezclarPlan)
  const R = derecha ? (v) => v : espejo;
  const [h, c, w] = [R(hombro), R(codo), R(muneca)];
  const y = unitario(restar(w, c));
  const Fs = s <= 0 ? Fa : s >= 1 ? Fb : marcoDeCuaternion(slerp(cuaternionDeMarco(Fa), cuaternionDeMarco(Fb), s));
  const Fmin = girarHacia(Fs, y);
  const Fanat = marcoAntebrazo(h, c, w);
  const peso = suave((flexionDelCodo(h, c, w) - FLEX_SIN_TOPE) / (FLEX_CON_TOPE - FLEX_SIN_TOPE));
  const torcer = peso * Math.atan2(punto(cruz(Fmin[0], Fanat[0]), y), punto(Fmin[0], Fanat[0]));
  const F = Fmin.map((v) => girarSobre(v, y, torcer));
  const giroB = caminoHacia(Aa.giro, Ab.giro, [-TOPES_MANO.pronacion, TOPES_MANO.supinacion]);
  const palmaB = caminoHacia(Aa.palma, Ab.palma, [-TOPES_MANO.dorso, TOPES_MANO.palma]);
  const guia = { giro: Aa.giro + (giroB - Aa.giro) * s, palma: Aa.palma + (palmaB - Aa.palma) * s, lado: Aa.lado + (Ab.lado - Aa.lado) * s };
  const enDerecha = derecha ? mano : reflejarMano(mano);
  const girada = girarDeA(enDerecha, marcoMano(enDerecha.puntos), marcoDe(F, matriz(guia.giro, guia.palma, guia.lado)));
  return { mano: derecha ? girada : reflejarMano(girada), marco: F, guia };
}

/** Los ángulos {giro, palma, lado} de la mano `puntos` en el marco del antebrazo dibujado, y ese marco (espacio derecho). */
export function extremoDeTransicion(puntos, { hombro, codo, muneca, derecha }) {
  const R = derecha ? (v) => v : espejo;
  const F = marcoAntebrazo(R(hombro), R(codo), R(muneca));
  return { F, A: angulosEnMarco(puntos, F, derecha) };
}

/** v girado `angulo` alrededor de `eje` (unitario). */
function girarSobre(v, eje, angulo) {
  const [co, si] = [Math.cos(angulo), Math.sin(angulo)];
  return sumar(sumar(escalar(v, co), escalar(cruz(eje, v), si)), escalar(eje, punto(eje, v) * (1 - co)));
}

/** El marco F girado por el giro más corto que lleva su y a `y`. */
function girarHacia(F, y) {
  const eje = cruz(F[1], y);
  const s = norma(eje);
  const c = acotar(punto(F[1], y), -1, 1);
  if (s < 1e-9) return c > 0 ? F : F.map((v) => girarSobre(v, F[0], Math.PI));
  const e = escalar(eje, 1 / s);
  const angulo = Math.atan2(s, c);
  return F.map((v) => girarSobre(v, e, angulo));
}

// ---------- Referencias del antebrazo para mezclar ----------

/**
 * Deja en cada cuadro del clip `antebrazos[m]` = {hombro, codo, muneca}: el antebrazo con que se miden
 * el giro y el doblez de la mano al mezclar (mezclarPlan). El codo es el que pondrá la página y la
 * muñeca, la de la mano más lo que la mueve la tabla para señalar.
 */
export function referenciasDelClip(clip, brazos, opciones) {
  clip.forEach((pose) => { pose.antebrazos = [null, null]; });
  for (const [lado, br] of Object.entries(brazos)) {
    const m = br.mano;
    if (!clip.every((c) => c.manos[m])) continue;
    const munecaDe = (f) => sumar(clip[f].cuerpo[br.muneca], clip[f].desplazamientos?.[m] ?? [0, 0, 0]);
    // Con los mismos topes que al dibujar (en las ventanas de la tabla, ninguno).
    const excesoDe = (f, hombro) => {
      const [peso, pesoGiro] = [clip[f].limites?.[m] ?? 1, clip[f].limitesGiro?.[m] ?? 1];
      return peso > 0 || pesoGiro > 0 ? excesoDeMano(clip[f].manos[m], hombro, munecaDe(f), lado === "der", clip[f].guias?.[m] ?? null, topesConPeso(peso, pesoGiro)) : null;
    };
    const alfas = [];
    const codos = codosDelClip(clip, br, lado, (f) => unitario(restar(clip[f].manos[m][9], clip[f].manos[m][0])), munecaDe, opciones, excesoDe, alfas);
    // (alfa: el codo en su círculo, para que la parte de cruces de N18, colision.js, parta de él)
    clip.forEach((pose, f) => { pose.antebrazos[m] = { hombro: pose.cuerpo[br.hombro], codo: codos[f], muneca: munecaDe(f), alfa: alfas[f] }; });
  }
}

// ---------- Dedos por clip ----------

// La postura de dedos como una lista de números (radianes): 4 por dedo largo y 2 del pulgar.
const LARGOS = [5, 9, 13, 17];
const aLista = (d) => [...LARGOS.flatMap((b) => d.angulos[b]), ...d.angulos[1]];
const deLista = (v, pulgar) => ({ angulos: { 1: v.slice(16, 18), ...Object.fromEntries(LARGOS.map((b, k) => [b, v.slice(4 * k, 4 * k + 4)])) }, pulgar });
const RELAJADA = angulosDeMano(manoRelajada(1), true);
const RELAJADA_LISTA = aLista(RELAJADA);

// Cuándo la forma de una mano no es confiable (radianes): lo que hubo que recortar de los datos para
// meterlos en los rangos de las articulaciones y cuánto se aparta un ángulo de la mediana de sus vecinos
// (un cambio que va y regresa). Y la mano vista de canto: el ancho de los nudillos ÷ el largo de la palma.
const RECORTE = [grados(40), grados(110)];
const PICO = [grados(25), grados(60)];
const CANTO = [0.12, 0.28];
const PESO_RELAJADA = 0.25; // cuánto pesa la mano relajada frente a un cuadro vecino confiable

/** Confianza (0–1) de la forma de una mano de los datos, sin ver a sus vecinas. */
function confianzaDeForma(datos, dedos) {
  const ancho = norma(restar(datos[5], datos[17])) / Math.max(norma(restar(datos[9], datos[0])), 1e-9);
  return (1 - suave((dedos.exceso - RECORTE[0]) / (RECORTE[1] - RECORTE[0]))) * suave((ancho - CANTO[0]) / (CANTO[1] - CANTO[0]));
}

/**
 * Acota a `paso` el cambio entre cuadros de cada serie, repartiéndolo entre los dos. `fijos(j)`: los cuadros de la
 * serie j que no se mueven.
 */
function acotarVelocidad(series, paso, fijosDe) {
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    let cambio = false;
    for (const [j, s] of series.entries()) {
      const fijos = fijosDe(j);
      for (let f = 0; f + 1 < s.length; f++) {
        const d = s[f + 1] - s[f];
        const exceso = Math.abs(d) - paso;
        if (exceso <= 1e-12) continue;
        cambio = true;
        const [a, b] = [fijos[f] ? 0 : 1, fijos[f + 1] ? 0 : 1];
        if (!a && !b) continue;
        s[f] += (Math.sign(d) * exceso * a) / (a + b);
        s[f + 1] -= (Math.sign(d) * exceso * b) / (a + b);
      }
    }
    if (!cambio) break;
  }
}

/**
 * Planea los dedos de cada mano del clip y deja en cada cuadro `dedos[m]` ({angulos, pulgar} de
 * angulosDeMano): rangos por articulación (los de anatomizar), velocidad máxima VELOCIDAD_DEDOS en el
 * tiempo del clip, y en los cuadros poco confiables, la forma de los vecinos confiables (o la relajada si
 * no hay). `fijos[m][f]`: cuadros cuya forma no se toca (los que corrige la tabla para señalar): ahí solo se acota la
 * velocidad de los dedos que no son el índice.
 * Devuelve, por mano, la confianza de cada cuadro.
 */
export function planearDedos(clip, { fps, fijos = [[], []] }) {
  const n = clip.length;
  const confianzas = [null, null];
  clip.forEach((pose) => { pose.dedos = [null, null]; });
  for (const m of [0, 1]) {
    if (!clip.every((c) => c.manos[m])) continue;
    const derecha = m === 1;
    const dedos = clip.map((c) => angulosDeMano(c.manos[m], derecha));
    const listas = dedos.map(aLista);
    const pulgares = dedos.map((d) => d.pulgar);
    const fijo = clip.map((_, f) => Boolean(fijos[m]?.[f]));
    // Confianza: forma (recorte y canto) y picos (respecto a la mediana de ±2 cuadros).
    const forma = clip.map((c, f) => confianzaDeForma(derecha ? c.manos[m] : c.manos[m].map(espejo), dedos[f]));
    const confianza = listas.map((v, f) => {
      if (fijo[f]) return 1;
      let pico = 0;
      for (let j = 0; j < v.length; j++) {
        const vecinos = [];
        for (let g = Math.max(0, f - 2); g <= Math.min(n - 1, f + 2); g++) vecinos.push(listas[g][j]);
        vecinos.sort((a, b) => a - b);
        pico = Math.max(pico, Math.abs(v[j] - vecinos[Math.floor(vecinos.length / 2)]));
      }
      return forma[f] * (1 - suave((pico - PICO[0]) / (PICO[1] - PICO[0])));
    });
    const sigma = 0.12 * fps;
    const J = RELAJADA_LISTA.length;
    const series = Array.from({ length: J }, (_, j) => {
      const serie = listas.map((v) => v[j]);
      const relleno = rellenar(serie, confianza, sigma, RELAJADA_LISTA[j], PESO_RELAJADA);
      return serie.map((v, f) => confianza[f] * v + (1 - confianza[f]) * relleno[f]);
    });
    // El pulgar (dirección del metacarpiano) igual, componente por componente y normalizado.
    const comp = [0, 1, 2].map((k) => {
      const serie = pulgares.map((p) => p[k]);
      const relleno = rellenar(serie, confianza, sigma, RELAJADA.pulgar[k], PESO_RELAJADA);
      return serie.map((v, f) => confianza[f] * v + (1 - confianza[f]) * relleno[f]);
    });
    // Donde la tabla para señalar toca o apunta, el índice queda como lo dejó ella (con él toca o apunta); los
    // demás dedos sí tienen la velocidad máxima (antes, en EL, ELLOS o USTEDES se movían hasta 1,600 °/s).
    const paso = VELOCIDAD_DEDOS / fps;
    const sinFijos = clip.map(() => false);
    acotarVelocidad(series, paso, (j) => (j < 4 ? fijo : sinFijos));
    let pulgar = comp[0].map((_, f) => unitario([comp[0][f], comp[1][f], comp[2][f]]));
    // velocidad del metacarpiano del pulgar: se acerca al vecino si gira más que `paso` entre cuadros
    for (let vuelta = 0; vuelta < 20; vuelta++) {
      let cambio = false;
      for (let f = 0; f + 1 < n; f++) {
        const angulo = Math.acos(acotar(punto(pulgar[f], pulgar[f + 1]), -1, 1));
        if (angulo <= paso + 1e-12) continue;
        cambio = true;
        const t = (angulo - paso) / angulo;
        const [a, b] = [1, 1];
        const [pa, pb] = [pulgar[f], pulgar[f + 1]];
        if (a) pulgar[f] = unitario(mezclar(pa, pb, (t * a) / (a + b)));
        if (b) pulgar[f + 1] = unitario(mezclar(pb, pa, (t * b) / (a + b)));
      }
      if (!cambio) break;
    }
    clip.forEach((pose, f) => { pose.dedos[m] = deLista(series.map((s) => s[f]), pulgar[f]); });
    confianzas[m] = confianza;
  }
  return confianzas;
}

/** La postura de dedos `a` a fracción t de `b` (números; el metacarpiano del pulgar, normalizado). */
export function mezclarDedos(a, b, t) {
  const [la, lb] = [aLista(a), aLista(b)];
  return deLista(la.map((v, j) => v + (lb[j] - v) * t), unitario(mezclar(a.pulgar, b.pulgar, t)));
}

// ---------- Mezclar poses (transiciones y entre cuadros del clip) ----------

const PALMA_PARA_MEZCLAR = grados(80);

/** La forma de una mano en su propio marco (x al índice, y a los dedos, z a la palma). */
function local(mano) {
  const [x, y, z] = marcoMano(mano);
  return mano.map((p) => { const d = restar(p, mano[0]); return [punto(d, x), punto(d, y), punto(d, z)]; });
}

/**
 * El marco de referencia del antebrazo de la mano m de una pose, en el espacio de una mano derecha (la
 * izquierda reflejada): el que dejó mezclarPlan o, si no, el de sus antebrazos (codo del plan).
 */
export function marcoDeReferencia(pose, m) {
  if (pose.marcosRef?.[m]) return pose.marcosRef[m];
  const ref = pose.antebrazos?.[m];
  if (!ref) return null;
  const r = m === 1 ? ref : reflejarRef(ref);
  return marcoAntebrazo(r.hombro, r.codo, r.muneca);
}

/** {giro, palma, lado} de la mano `puntos` respecto al marco F (espacio derecho). */
function angulosEnMarco(puntos, F, derecha) {
  return descomponer(enMarco(F, marcoMano(derecha ? puntos : puntos.map(espejo))));
}

/**
 * Completa `pose` (ya mezclada por mezclarPoses de avatar.js entre `a` y `b` a fracción t) con lo de
 * N18: cada mano con su giro y su doblez respecto al antebrazo mezclados como números (sale exacta en
 * t = 0 y t = 1, y en medio nunca toma el camino largo respecto al antebrazo, aunque la mano gire mucho
 * en el mundo), y el marco del antebrazo de referencia girando del de una pose al de la otra (suave,
 * aunque el codo dibujado dé un brinco); además la guía para limitarMano, el peso de los topes (0 en
 * las letras) y los dedos (como números). Solo cambia las manos con antebrazo de referencia en las dos poses.
 */
export function mezclarPlan(pose, a, b, t) {
  pose.limites = [0, 1].map((m) => (a.limites?.[m] ?? 1) * (1 - t) + (b.limites?.[m] ?? 1) * t);
  pose.limitesGiro = [0, 1].map((m) => (a.limitesGiro?.[m] ?? 1) * (1 - t) + (b.limitesGiro?.[m] ?? 1) * t);
  pose.guias = [null, null];
  pose.dedos = [null, null];
  pose.marcosRef = [null, null];
  const rango = [-TOPES_MANO.pronacion, TOPES_MANO.supinacion];
  const rangoPalma = [-TOPES_MANO.dorso, TOPES_MANO.palma];
  for (const m of [0, 1]) {
    const [ma, mb] = [a.manos[m], b.manos[m]];
    if (!ma || !mb) continue;
    const derecha = m === 1;
    if (a.dedos?.[m] || b.dedos?.[m]) {
      const [da, db] = [a.dedos?.[m] ?? angulosDeMano(ma, derecha), b.dedos?.[m] ?? angulosDeMano(mb, derecha)];
      pose.dedos[m] = t <= 0 ? da : t >= 1 ? db : mezclarDedos(da, db, t);
    }
    const [Fa, Fb] = [marcoDeReferencia(a, m), marcoDeReferencia(b, m)];
    if (!Fa || !Fb) continue;
    const F = t <= 0 ? Fa : t >= 1 ? Fb : marcoDeCuaternion(slerp(cuaternionDeMarco(Fa), cuaternionDeMarco(Fb), t));
    pose.marcosRef[m] = F;
    const [Aa, Ab] = [angulosEnMarco(ma, Fa, derecha), angulosEnMarco(mb, Fb, derecha)];
    // Con la mano doblada cerca de 90° (solo pasa donde no hay topes: en las ventanas de la tabla) el giro
    // y el doblez de lado casi no se distinguen y sus números saltan: ahí se mezcla girando en el mundo,
    // como antes. Se decide por pareja de poses, así que en sus extremos sigue saliendo cada pose tal cual.
    if (Math.max(Math.abs(Aa.palma), Math.abs(Ab.palma)) > PALMA_PARA_MEZCLAR) continue;
    const giroB = caminoHacia(Aa.giro, Ab.giro, rango);
    const palmaB = caminoHacia(Aa.palma, Ab.palma, rangoPalma);
    const A = { giro: Aa.giro + (giroB - Aa.giro) * t, palma: Aa.palma + (palmaB - Aa.palma) * t, lado: Aa.lado + (Ab.lado - Aa.lado) * t };
    pose.guias[m] = A;
    if (t <= 0 || t >= 1) continue; // en los extremos, la mano de la pose tal cual
    const R = derecha ? (v) => v : espejo;
    const H = marcoDe(F, matriz(A.giro, A.palma, A.lado));
    const [la, lb] = [local(ma.map(R)), local(mb.map(R))];
    const w = mezclar(ma[0], mb[0], t);
    pose.manos[m] = la.map((p, i) => {
      const q = mezclar(p, lb[i], t);
      return sumar(w, R(sumar(sumar(escalar(H[0], q[0]), escalar(H[1], q[1])), escalar(H[2], q[2]))));
    });
  }
  return pose;
}

/** La guía de una pose que no salió de mezclarPoses (el reposo, una letra sostenida): sus ángulos. */
export function guiaDePose(pose, m) {
  if (pose.guias?.[m]) return pose.guias[m];
  const F = marcoDeReferencia(pose, m);
  return F && pose.manos[m] ? angulosEnMarco(pose.manos[m], F, m === 1) : null;
}
