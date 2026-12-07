// Avatar 3D que seña: recibe tokens (glosas y deletreo) y anima un cuerpo estilizado.
//
// Los datos siguen docs/FORMATOS.md: metros, origen entre los hombros, x a la
// izquierda de la persona, y arriba, z hacia la cámara. Es el mismo sistema
// que el de three.js con la cámara de frente, así que no hay que reflejar nada.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import {
  DEDOS, anatomizar, codoNatural, cruz, escalar, espejo, limitarMuneca, manoRelajada, marcoMano, medio, mezclar,
  mezclarMano, norma, perpendicular, promediarManos, punto, restar, fueraDeCapsula, fueraDeElipsoide, separarManos, sumar, suavizarEmpuje,
  unitario,
} from "./cinematica.js";
import {
  OPCIONES_SENALAR, acercarAlAlcance, corregirClip, entradaDeTabla, fueraDePiezas, marcoCabeza, piezasEnMundo, radiosDeMuestras,
} from "./senalar.js";
import { APLANADO_TORSO, CARA_UNICA, FINO, MEDIO_GROSOR_PALMA, PERFIL_TORSO, PIEZAS_CABEZA, RADIO_DEDO } from "./cuerpo.js";

// Largo de la palma (muñeca → nudillo del medio) con que se dibuja toda mano. Las
// grabaciones miden distinto; un poco más grande que la real (~0.09 m) para que la
// forma se lea a la distancia de la cámara, como en otros avatares de señas.
const PALMA_AVATAR = 0.105;
const RADIO_ANTEBRAZO = 0.041; // m, con hombros de 0.36 m (se escala con k)
const RADIOS_MUESTRAS = radiosDeMuestras(PALMA_AVATAR); // grosor de cada muestra de la mano, para no hundirla en la cabeza
// El grosor de los dedos (RADIO_DEDO, FINO), el torso y las piezas de la cabeza están en cuerpo.js:
// senalar.js toca y choca con las mismas medidas que se dibujan.

// Tiempos en segundos (a velocidad 1×).
const TRANSICION = 0.25;
const CAMBIO_LETRA = 0.12;
const LETRA = 0.35;
const LETRA_CON_TRAZO = 0.8;
const A_REPOSO = 0.5;
// m sobre el punto de mano más alto de los datos: la mano dibujada es más grande que la medida.
const MARGEN_MANO_ALTA = 0.04;

// Las letras con movimiento no están en D1: se hacen con una forma estática parecida más un trazo.
// K y P comparten configuración en la LSM; Q y X son aproximaciones nuestras, sin validar con intérpretes.
const BASE_DE_MOVIMIENTO = { J: "I", Ñ: "N", Z: "D", K: "P", Q: "G", X: "D" };
// Trazos de la muñeca (metros) desde la vista de quien seña; +x es su izquierda.
const TRAZOS = {
  J: [[0, 0, 0], [0, -0.05, 0], [0.015, -0.075, 0.01], [0.035, -0.06, 0.01]],
  Z: [[0.03, 0.03, 0], [-0.03, 0.03, 0], [0.03, -0.03, 0], [-0.03, -0.03, 0]],
  Ñ: [[0, 0, 0], [0.015, 0, 0], [-0.015, 0, 0], [0.015, 0, 0], [0, 0, 0]],
  K: [[0, -0.02, 0], [0, 0.04, 0]],
  Q: [[0, 0, 0], [0, -0.04, 0.02]],
  X: [[0, 0, 0], [0, -0.02, 0.04]],
};
const DIGRAFOS = new Set(["LL", "RR", "CH"]);

// Dónde se deletrea: muñeca derecha frente al hombro derecho, relativa a ese hombro.
const ESPACIO_DELETREO = [0.04, -0.06, 0.28];
const POLO_CODO = { izq: [0.4, -1, -0.2], der: [-0.4, -1, -0.2] }; // el codo cae hacia abajo y afuera
// Volumen del torso que el codo no atraviesa (metros, desde el centro de los hombros).
const TORSO_CODO = { ancho: 0.15, frente: 0.1, abajo: -0.5 };

const COLORES = {
  piel: 0xd9a27e, una: 0xf0c4b0, ropa: 0x3d5a80, pantalon: 0x2f3237, cabello: 0x2b2118, rasgos: 0x2a2226, ojos: 0xf4f1ec,
};

const suave = (t) => t * t * (3 - 2 * t);

function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)];
}

// ---------- Poses: {cuerpo: [[x,y,z] × n], manos: [izquierda, derecha]} ----------

// Girando, no punto por punto: mover cada punto en línea recta aplasta una mano que gira (N12).
const mezclarManos = mezclarMano;

function mezclarPoses(a, b, t) {
  const pose = {
    cuerpo: a.cuerpo.map((p, i) => mezclar(p, b.cuerpo[i], t)),
    manos: [0, 1].map((m) => mezclarManos(a.manos[m], b.manos[m], t)),
  };
  // Tabla para señalar (senalar.js): cuánto se mueve cada muñeca. Las manos del clip ya vienen
  // giradas, así que se mezcla lo que se ve, también en las transiciones entre glosas o al reposo.
  if (a.desplazamientos || b.desplazamientos) {
    pose.desplazamientos = [0, 1].map((m) => {
      const [da, db] = [a.desplazamientos?.[m] ?? null, b.desplazamientos?.[m] ?? null];
      return da || db ? mezclar(da ?? [0, 0, 0], db ?? [0, 0, 0], t) : null;
    });
  }
  return pose;
}

function copiarPose(pose) {
  const copia = { cuerpo: pose.cuerpo.map((p) => [...p]), manos: pose.manos.map((m) => m && m.map((p) => [...p])) };
  if (pose.desplazamientos) copia.desplazamientos = [...pose.desplazamientos];
  return copia;
}

/**
 * Coloca una forma de mano (derecha, cualquier orientación) en la muñeca, con los
 * dedos siguiendo al antebrazo y la palma hacia el cuerpo. La izquierda es su espejo.
 */
function orientarMano(forma, codo, muneca, esIzquierda) {
  if (!forma) return null;
  if (esIzquierda) return orientarMano(forma, espejo(codo), espejo(muneca), false).map(espejo);
  const [fx, fy, fz] = marcoMano(forma);
  const y = unitario(restar(muneca, codo));
  // fz sale por la palma; el brazo derecho está en −x, así que la palma mira a +x (al
  // cuerpo) y queda el pulgar adelante, como un brazo que cuelga relajado.
  const z = perpendicular([1, 0, 0], y, [0, 0, 1]);
  const x = cruz(y, z);
  return forma.map((p) => {
    const q = restar(p, forma[0]);
    const local = [punto(q, fx), punto(q, fy), punto(q, fz)];
    return sumar(muneca, sumar(sumar(escalar(x, local[0]), escalar(y, local[1])), escalar(z, local[2])));
  });
}

/** IK de dos huesos: el codo que deja la muñeca en `objetivo`, doblado hacia `polo`. */
function codoIK(hombro, objetivo, brazo, antebrazo, polo) {
  const eje = unitario(restar(objetivo, hombro));
  const d = Math.min(Math.max(norma(restar(objetivo, hombro)), Math.abs(brazo - antebrazo) + 1e-3), brazo + antebrazo - 1e-3);
  const coseno = (brazo ** 2 + d ** 2 - antebrazo ** 2) / (2 * brazo * d);
  const lado = perpendicular(polo, eje, [0, -1, 0]);
  const codo = sumar(hombro, escalar(sumar(escalar(eje, coseno), escalar(lado, Math.sqrt(1 - coseno ** 2))), brazo));
  return { codo, muneca: sumar(hombro, escalar(eje, d)) };
}

/** Punto en una poligonal de trazo, con cada tramo suavizado; u ∈ [0, 1]. */
function puntoDeTrazo(trazo, u) {
  const tramos = trazo.length - 1;
  const i = Math.min(Math.floor(u * tramos), tramos - 1);
  return mezclar(trazo[i], trazo[i + 1], suave(u * tramos - i));
}

// ---------- De los datos a clips listos para reproducir ----------

function crearEsqueleto(datos) {
  const lugar = new Map(datos.cuerpo_indices.map((mp, i) => [mp, i]));
  const brazos = {
    izq: { hombro: lugar.get(11), codo: lugar.get(13), muneca: lugar.get(15), mano: 0 },
    der: { hombro: lugar.get(12), codo: lugar.get(14), muneca: lugar.get(16), mano: 1 },
  };
  return { lugar, brazos, p: (pose, mp) => pose.cuerpo[lugar.get(mp)] };
}

/** Pose de descanso: cabeza y torso promedio de todos los cuadros, brazos colgando. */
function crearReposo(datos, esqueleto, relajada) {
  const cuadros = Object.values(datos.glosas).flatMap((g) => g.cuadros);
  const n = datos.cuerpo_indices.length;
  const cuerpo = Array.from({ length: n }, (_, i) =>
    escalar(cuadros.reduce((s, c) => sumar(s, c.cuerpo[i]), [0, 0, 0]), 1 / cuadros.length));
  const largo = (a, b) => mediana(cuadros.flatMap((c) =>
    Object.values(esqueleto.brazos).map((br) => norma(restar(c.cuerpo[br[a]], c.cuerpo[br[b]])))));
  const brazo = largo("hombro", "codo");
  const antebrazo = largo("codo", "muneca");

  const manos = [null, null];
  for (const [lado, br] of Object.entries(esqueleto.brazos)) {
    const afuera = lado === "izq" ? 1 : -1;
    cuerpo[br.codo] = sumar(cuerpo[br.hombro], [0.02 * afuera, -brazo, 0]);
    cuerpo[br.muneca] = sumar(cuerpo[br.codo], [0.01 * afuera, -antebrazo, 0.04]);
    manos[br.mano] = orientarMano(relajada, cuerpo[br.codo], cuerpo[br.muneca], lado === "izq");
  }
  return { pose: { cuerpo, manos }, brazo, antebrazo };
}

/** Donde no se vio una mano: la última vista (o la siguiente) movida con la muñeca; si nunca, la relajada. */
function rellenarManos(cuadros, br, lado, relajada) {
  const vistos = cuadros.flatMap((c, i) => (c.manos[br.mano] ? [i] : []));
  cuadros.forEach((c, i) => {
    if (c.manos[br.mano]) return;
    const muneca = c.cuerpo[br.muneca];
    if (vistos.length === 0) {
      c.manos[br.mano] = orientarMano(relajada, c.cuerpo[br.codo], muneca, lado === "izq");
      return;
    }
    const fuente = cuadros[vistos.findLast((v) => v < i) ?? vistos[0]];
    const mover = restar(muneca, fuente.cuerpo[br.muneca]);
    c.manos[br.mano] = fuente.manos[br.mano].map((p) => sumar(p, mover));
  });
}

// Promedio móvil de 3 cuadros. Se probó 5 con pesos triangulares: quitaba más temblor, pero
// promediar puntos de una mano que gira la encoge (cuadros con la palma aplastada de 20 a 29 %
// en UAEMex), y anatomizar sacaba de esa mano aplastada una forma «amorfa». Desde N12 las
// manos se promedian por giro y forma (promediarManos), así que ya no se aplastan.
const PESOS = [1, 1, 1];

/** Promedio móvil con `pesos` (centrado; en los bordes, con los vecinos que haya). */
function promedioMovil(serie, pesos) {
  const r = (pesos.length - 1) / 2;
  return serie.map((actual, i) => {
    let suma = actual.map(() => [0, 0, 0]);
    let total = 0;
    for (let k = -r; k <= r; k++) {
      const v = serie[i + k];
      if (!v) continue;
      suma = suma.map((s, j) => sumar(s, escalar(v[j], pesos[k + r])));
      total += pesos[k + r];
    }
    return suma.map((s) => escalar(s, 1 / total));
  });
}

/** Como promedioMovil, pero promediando giro y forma de cada mano (sin aplastarla al girar). */
function promedioMovilManos(serie, pesos) {
  const r = (pesos.length - 1) / 2;
  return serie.map((actual, i) => actual && promediarManos(pesos.map((_, k) => serie[i + k - r] ?? null), pesos));
}

/**
 * Quita el temblor de MediaPipe sin borrar el movimiento. La forma de cada mano se suaviza
 * respecto a su muñeca y se vuelve a poner en la muñeca del cuerpo ya suavizada: así la mano
 * no se despega del antebrazo.
 */
function suavizar(cuadros, esqueleto) {
  const cuerpo = promedioMovil(cuadros.map((c) => c.cuerpo), PESOS);
  const salida = cuadros.map((c, i) => ({ cuerpo: cuerpo[i], manos: [null, null] }));
  for (const br of Object.values(esqueleto.brazos)) {
    const formas = promedioMovilManos(cuadros.map((c) => c.manos[br.mano]?.map((p) => restar(p, c.manos[br.mano][0]))), PESOS);
    cuadros.forEach((c, i) => {
      if (c.manos[br.mano]) salida[i].manos[br.mano] = formas[i].map((q) => sumar(q, cuerpo[i][br.muneca]));
    });
  }
  return salida;
}

/** La mayor altura que alcanza un punto de mano en todos los clips. */
function manoMasAlta(clips) {
  let alto = -Infinity;
  for (const cuadros of clips.values()) {
    for (const { manos } of cuadros) for (const m of manos) if (m) for (const p of m) alto = Math.max(alto, p[1]);
  }
  return alto;
}

/**
 * Clip listo para reproducir. Con una entrada de la tabla para señalar (senalar.js), el clip se
 * corrige para que la mano toque o apunte donde dice la tabla; `opciones`: {fps, formas} (formas.indice:
 * la mano de la letra D, para las señas con el índice si en los datos sale doblado).
 */
function prepararClip(glosa, esqueleto, relajada, entrada = null, opciones = {}) {
  const cuadros = glosa.cuadros.map(copiarPose);
  const visibles = cuadros.map((c) => c.manos.map(Boolean)); // antes de rellenar: ¿la mano se vio en el video?
  for (const [lado, br] of Object.entries(esqueleto.brazos)) rellenarManos(cuadros, br, lado, relajada);
  const clip = suavizar(cuadros, esqueleto);
  if (entrada) {
    const cuerpo = { p: esqueleto.p, brazos: esqueleto.brazos, palma: PALMA_AVATAR, fps: opciones.fps ?? 15, visibles, codo: { polo: POLO_CODO, torso: TORSO_CODO } };
    clip.plan = corregirClip(clip, entrada, cuerpo, opciones.formas ?? {}); // ventanas y pesos, para medir
  }
  return clip;
}

/** Los clips de todas las glosas; los de la tabla para señalar (ACTIVAS, de un origen probado) van corregidos. */
function prepararClips(datos, esqueleto, relajada) {
  const opciones = { fps: datos.fps, formas: { indice: datos.letras?.D?.mano ?? null } };
  return new Map(Object.entries(datos.glosas).map(([g, glosa]) =>
    [g, prepararClip(glosa, esqueleto, relajada, entradaDeTabla(g, glosa.origen), opciones)]));
}

// ---------- Escena de three.js ----------

function crearMateriales() {
  const material = (hex, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6, ...extra });
  return {
    piel: material(COLORES.piel, { roughness: 0.5 }),
    ropa: material(COLORES.ropa, { roughness: 0.85 }),
    pantalon: material(COLORES.pantalon, { roughness: 0.9 }),
    cabello: material(COLORES.cabello, { roughness: 0.9 }),
    rasgos: material(COLORES.rasgos, { roughness: 0.3 }),
    una: material(COLORES.una, { roughness: 0.3 }),
    ojos: material(COLORES.ojos, { roughness: 0.25 }),
  };
}

// Torso (PERFIL_TORSO de cuerpo.js) y pantalón como sólidos de revolución: perfil (radio, altura)
// en metros para un ancho de hombros de 0.36 m; luego se aplanan de frente a atrás. La camisa cae
// un poco sobre el pantalón, que sigue más abajo de lo que se ve: el encuadre es de intérprete,
// de la cintura para arriba.
const perfil = (puntos) => puntos.map(([r, y]) => new THREE.Vector2(r, y));
const PERFIL_PANTALON = perfil([[0.0, -1.0], [0.145, -1.0], [0.145, -0.55], [0.14, -0.46], [0.0, -0.46]]);

const GEOMETRIA = {
  esfera: new THREE.SphereGeometry(1, 32, 20),
  capsula: new THREE.CapsuleGeometry(1, 1, 8, 16),
  cilindro: new THREE.CylinderGeometry(1, 1, 1, 20),
  falange: new THREE.CylinderGeometry(FINO, 1, 1, 16), // arriba (la punta) más delgada
  torso: new THREE.LatheGeometry(perfil(PERFIL_TORSO), 48),
  pantalon: new THREE.LatheGeometry(PERFIL_PANTALON, 48),
  cabello: new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI * PIEZAS_CABEZA.cabello.casquete),
};

function malla(padre, geometria, material) {
  const m = new THREE.Mesh(geometria, material);
  m.castShadow = true;
  m.receiveShadow = true;
  padre.add(m);
  return m;
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const EJE_Y = new THREE.Vector3(0, 1, 0);

/** Un cilindro (radio 1, alto 1) de a a b; las uniones las tapan esferas. */
function colocarSegmento(m, a, b, radio) {
  tmpA.set(...a);
  tmpB.set(...b).sub(tmpA);
  const largo = tmpB.length();
  m.position.set(...medio(a, b));
  m.quaternion.setFromUnitVectors(EJE_Y, tmpB.divideScalar(largo || 1));
  m.scale.set(radio, Math.max(largo, 1e-4), radio);
}

function colocarEsfera(m, p, radio) {
  m.position.set(...p);
  m.scale.setScalar(radio);
}

/** Orienta un objeto con la base (x, y, z) dada en coordenadas del mundo. */
function orientarObjeto(objeto, x, y, z) {
  objeto.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
}

/**
 * Cabeza en coordenadas locales de radio ~1: cráneo, cabello, orejas, ojos, cejas y nariz. Las
 * piezas que se tocan (PIEZAS_CABEZA de cuerpo.js) son las mismas con que senalar.js mide la piel.
 */
function crearCabeza(escena, materiales) {
  const cabeza = new THREE.Group();
  const pieza = (nombre, geometria, material) => {
    const { centro, radios, giroX } = PIEZAS_CABEZA[nombre];
    const m = malla(cabeza, geometria, material);
    m.position.set(...centro);
    m.scale.set(...radios);
    if (giroX !== undefined) m.rotation.x = giroX;
    return m;
  };
  pieza("craneo", GEOMETRIA.esfera, materiales.piel);
  pieza("menton", GEOMETRIA.esfera, materiales.piel);
  pieza("cabello", GEOMETRIA.cabello, materiales.cabello);
  pieza("oreja_izq", GEOMETRIA.esfera, materiales.piel);
  pieza("oreja_der", GEOMETRIA.esfera, materiales.piel);
  for (const lado of [-1, 1]) {
    const ojo = malla(cabeza, GEOMETRIA.esfera, materiales.ojos);
    ojo.position.set(0.3 * lado, 0.08, 0.8);
    ojo.scale.set(0.13, 0.11, 0.08);
    const iris = malla(cabeza, GEOMETRIA.esfera, materiales.rasgos);
    iris.position.set(0.3 * lado, 0.07, 0.87);
    iris.scale.set(0.065, 0.075, 0.03);
    const ceja = malla(cabeza, GEOMETRIA.capsula, materiales.cabello);
    ceja.position.set(0.3 * lado, 0.27, 0.84);
    ceja.rotation.z = Math.PI / 2 + 0.12 * lado;
    ceja.scale.set(0.035, 0.16, 0.035);
  }
  pieza("nariz", GEOMETRIA.esfera, materiales.piel);
  const boca = malla(cabeza, GEOMETRIA.capsula, materiales.rasgos);
  boca.position.set(0, -0.38, 0.8);
  boca.rotation.z = Math.PI / 2;
  boca.scale.set(0.025, 0.14, 0.025);
  escena.add(cabeza);
  return cabeza;
}

// Volúmenes de la palma, en el marco de la mano (x al índice, y a los dedos, z a la palma)
// y en largos de palma: el cuerpo de la palma, el talón junto a la muñeca, la eminencia
// tenar (bajo el pulgar) y la hipotenar (del lado del meñique).
const VOLUMENES_PALMA = [
  { centro: [-0.04, 0.5, -0.01], radios: [0.3, 0.42, MEDIO_GROSOR_PALMA] },
  { centro: [-0.02, 0.12, 0.0], radios: [0.24, 0.16, MEDIO_GROSOR_PALMA] },
  { centro: [0.13, 0.36, 0.07], radios: [0.14, 0.24, 0.12] },
  { centro: [-0.2, 0.42, 0.05], radios: [0.1, 0.32, 0.1] },
];

/** Las piezas de una mano: palma de volúmenes suaves, falanges que se afinan y uñas. */
function crearMano(escena, materiales) {
  const piel = () => malla(escena, GEOMETRIA.esfera, materiales.piel);
  return {
    palma: VOLUMENES_PALMA.map(piel),
    nudillos: [0, 1, 2].map(() => malla(escena, GEOMETRIA.cilindro, materiales.piel)),
    falanges: DEDOS.map(() => [0, 1, 2].map(() => malla(escena, GEOMETRIA.falange, materiales.piel))),
    articulaciones: DEDOS.map(() => [0, 1, 2, 3].map(piel)),
    unas: DEDOS.map(() => malla(escena, GEOMETRIA.esfera, materiales.una)),
  };
}

function piezasDeMano(mano) {
  return [...mano.palma, ...mano.nudillos, ...mano.falanges.flat(), ...mano.articulaciones.flat(), ...mano.unas];
}

/** Dibuja la mano ya anatómica ({puntos, palmares} de cinematica.js); izquierda si `esIzquierda`. */
function actualizarMano(mano, anatomica, esIzquierda) {
  for (const m of piezasDeMano(mano)) m.visible = Boolean(anatomica);
  if (!anatomica) return;
  const { puntos, palmares } = anatomica;
  const L = PALMA_AVATAR;
  // Una mano izquierda es el espejo de una derecha, y su marco, el espejo del de esa derecha.
  const marco = marcoMano(esIzquierda ? puntos.map(espejo) : puntos);
  const [x, y, z] = esIzquierda ? marco.map(espejo) : marco;
  const enMano = (v) => sumar(puntos[0], escalar(sumar(sumar(escalar(x, v[0]), escalar(y, v[1])), escalar(z, v[2])), L));
  VOLUMENES_PALMA.forEach(({ centro, radios }, i) => {
    colocarEsfera(mano.palma[i], enMano(centro), 1);
    orientarObjeto(mano.palma[i], cruz(y, z), y, z); // un elipsoide no distingue x de −x
    mano.palma[i].scale.set(...escalar(radios, L));
  });
  [[5, 9], [9, 13], [13, 17]].forEach(([a, b], i) => colocarSegmento(mano.nudillos[i], puntos[a], puntos[b], 0.1 * L));
  DEDOS.forEach((base, d) => {
    const [radioBase] = RADIO_DEDO[d];
    const radios = [0, 1, 2, 3].map((k) => radioBase * FINO ** k * L);
    for (let k = 0; k < 3; k++) colocarSegmento(mano.falanges[d][k], puntos[base + k], puntos[base + k + 1], radios[k]);
    radios.forEach((r, k) => colocarEsfera(mano.articulaciones[d][k], puntos[base + k], r));
    const [penultimo, punta] = [puntos[base + 2], puntos[base + 3]];
    const largo = unitario(restar(punta, penultimo));
    const dorso = escalar(palmares[d], -1);
    const una = mano.unas[d];
    colocarEsfera(una, sumar(mezclar(penultimo, punta, 0.62), escalar(dorso, radios[3] * 0.72)), 1);
    const lado = cruz(largo, dorso);
    orientarObjeto(una, lado, largo, dorso);
    una.scale.set(radios[3] * 0.78, norma(restar(punta, penultimo)) * 0.42, radios[3] * 0.3);
  });
}

function crearCuerpo(escena) {
  const materiales = crearMateriales();
  return {
    cabeza: crearCabeza(escena, materiales),
    cuello: malla(escena, GEOMETRIA.cilindro, materiales.piel),
    torso: malla(escena, GEOMETRIA.torso, materiales.ropa),
    pantalon: malla(escena, GEOMETRIA.pantalon, materiales.pantalon),
    brazos: ["izq", "der"].map(() => ({
      hombro: malla(escena, GEOMETRIA.esfera, materiales.ropa),
      brazo: malla(escena, GEOMETRIA.cilindro, materiales.ropa),
      codo: malla(escena, GEOMETRIA.esfera, materiales.ropa),
      antebrazo: malla(escena, GEOMETRIA.falange, materiales.piel),
      muneca: malla(escena, GEOMETRIA.esfera, materiales.piel),
      puno: malla(escena, GEOMETRIA.cilindro, materiales.ropa),
    })),
    manos: [crearMano(escena, materiales), crearMano(escena, materiales)],
    alfasCodo: [null, null], // el codo de cada brazo en el cuadro anterior, para que no salte
    empujesCapsula: [null, null], // empuje de cada mano fuera del antebrazo ajeno en el cuadro anterior
  };
}

function actualizarCabeza(cabeza, p) {
  const marco = marcoCabeza(p); // senalar.js: el mismo marco sirve para saber dónde tocar
  cabeza.position.set(...marco.centro);
  cabeza.scale.setScalar(marco.radio);
  orientarObjeto(cabeza, marco.x, marco.arriba, marco.adelante);
  return marco;
}

function actualizarCuerpo(partes, pose, esqueleto) {
  const p = (mp) => esqueleto.p(pose, mp);
  const hombros = medio(p(11), p(12));
  const ancho = norma(restar(p(11), p(12)));
  const k = ancho / 0.36;

  const cabeza = actualizarCabeza(partes.cabeza, p);
  const baseCuello = sumar(hombros, [0, 0.05 * k, -0.01]);
  colocarSegmento(partes.cuello, baseCuello, sumar(cabeza.centro, escalar(cabeza.arriba, -0.6 * cabeza.radio)), 0.055 * k);

  const x = unitario(restar(p(11), p(12)));
  const y = perpendicular(restar(hombros, medio(p(23), p(24))), x, [0, 1, 0]);
  partes.torso.position.set(...hombros);
  orientarObjeto(partes.torso, x, y, cruz(x, y));
  partes.torso.scale.set(k, k, k * APLANADO_TORSO);
  partes.pantalon.position.copy(partes.torso.position);
  partes.pantalon.quaternion.copy(partes.torso.quaternion);
  partes.pantalon.scale.copy(partes.torso.scale);

  const piezasCabeza = piezasEnMundo(cabeza);
  const brazos = Object.entries(esqueleto.brazos).map(([lado, br], i) => {
    const [hombro, codoDatos, munecaDatos] = [br.hombro, br.codo, br.muneca].map((j) => pose.cuerpo[j]);
    let mano = pose.manos[br.mano] && anatomizar(pose.manos[br.mano], { derecha: lado === "der", palma: PALMA_AVATAR });
    let [codo, muneca] = [codoDatos, munecaDatos];
    // Tabla para señalar: senalar.js ya dejó en el clip la mano girada y cuánto se mueve la muñeca
    // para tocar o apuntar. Se mueve antes del codo, que así la acompaña, y sin pasar del 98 % del
    // alcance del brazo (en las transiciones los largos son los de poses mezcladas): más lejos,
    // codoNatural estiraba el antebrazo.
    const desplazamiento = mano && pose.desplazamientos?.[br.mano];
    if (desplazamiento) {
      const movido = sumar(munecaDatos, desplazamiento);
      const d = sumar(desplazamiento, acercarAlAlcance(movido, hombro, norma(restar(codoDatos, hombro)) + norma(restar(munecaDatos, codoDatos))));
      mano = { ...mano, puntos: mano.puntos.map((q) => sumar(q, d)) };
      muneca = mano.puntos[0];
    }
    if (mano) {
      // Los largos son los de los datos aunque la muñeca se mueva: el antebrazo no se estira.
      const elegido = codoNatural({
        hombro, muneca, ejeMano: unitario(restar(mano.puntos[9], mano.puntos[0])),
        brazo: norma(restar(codoDatos, hombro)), antebrazo: norma(restar(munecaDatos, codoDatos)),
        polo: POLO_CODO[lado], alfaAnterior: partes.alfasCodo[i], torso: TORSO_CODO,
      });
      codo = elegido.codo;
      partes.alfasCodo[i] = elegido.alfa;
      mano = limitarMuneca(mano, codo, muneca);
    }
    return { lado, br, hombro, codo, muneca, mano };
  });
  // Al final, ya con la muñeca limitada: una mano que toca la cara o la otra mano se aparta
  // con su muñeca unos centímetros; el codo se queda (el antebrazo cambia de largo imperceptiblemente).
  const mover = (b, d) => {
    b.muneca = sumar(b.muneca, d);
    b.mano = { ...b.mano, puntos: b.mano.puntos.map((q) => sumar(q, d)) };
  };
  const cara = {
    centro: cabeza.centro, ejes: [cabeza.x, cabeza.arriba, cabeza.adelante],
    radios: CARA_UNICA.map((v) => v * cabeza.radio), // el elipsoide único de antes (cráneo con la nariz)
  };
  if (OPCIONES_SENALAR.piezas) {
    // Cada pieza de la cabeza (cráneo, nariz, orejas, cabello) y cada muestra de la mano con su grosor:
    // el elipsoide único se tragaba las orejas y la punta del dedo no podía llegar a tocarlas.
    for (const b of brazos) if (b.mano) mover(b, fueraDePiezas(b.mano.puntos, piezasCabeza, RADIOS_MUESTRAS, cabeza.centro));
  } else {
    for (const b of brazos) if (b.mano) mover(b, fueraDeElipsoide(b.mano.puntos, cara));
  }
  if (brazos.every((b) => b.mano)) {
    // Primero cada mano fuera del antebrazo del otro brazo (con el empuje acotado y suavizado) y
    // luego las manos entre sí. Se probó también recordar la dirección de separación del cuadro
    // anterior: hacía brincar la muñeca al soltarla (brazos a más de 5 m/s de 0 a 21), así que no (N12).
    brazos.forEach((b, i) => {
      const otro = brazos[1 - i];
      const empuje = suavizarEmpuje(fueraDeCapsula(b.mano.puntos, otro.codo, otro.muneca, RADIO_ANTEBRAZO * k), partes.empujesCapsula[i]);
      partes.empujesCapsula[i] = empuje;
      mover(b, empuje);
    });
    separarManos(brazos[0].mano.puntos, brazos[1].mano.puntos).forEach((d, i) => mover(brazos[i], d));
  } else {
    partes.empujesCapsula = [null, null];
  }
  // Separar las manos o sacarlas del antebrazo ajeno puede volver a meterlas en la cabeza (CIEGO,
  // DERECHA): la cabeza se revisa otra vez al final, porque nada debe atravesarla.
  if (OPCIONES_SENALAR.piezas && OPCIONES_SENALAR.cabezaAlFinal) {
    for (const b of brazos) if (b.mano) mover(b, fueraDePiezas(b.mano.puntos, piezasCabeza, RADIOS_MUESTRAS, cabeza.centro));
  }

  brazos.forEach(({ lado, br, hombro, codo, muneca, mano }, i) => {
    const piezas = partes.brazos[i];
    actualizarMano(partes.manos[br.mano], mano, lado === "izq");
    const hacia = unitario(restar(hombro, hombros));
    const articulacion = sumar(hombro, escalar(hacia, -0.03 * k)); // adentro: el hombro redondea el torso
    colocarEsfera(piezas.hombro, sumar(articulacion, [0, -0.01 * k, 0]), 0.05 * k);
    colocarSegmento(piezas.brazo, articulacion, codo, 0.048 * k);
    colocarEsfera(piezas.codo, codo, 0.046 * k);
    colocarSegmento(piezas.antebrazo, codo, muneca, RADIO_ANTEBRAZO * k);
    colocarEsfera(piezas.muneca, muneca, 0.041 * FINO * k);
    // Puño de la manga a medio antebrazo: la manga es corta, el resto es piel.
    colocarSegmento(piezas.puno, codo, mezclar(codo, muneca, 0.18), 0.043 * k);
  });
}

function crearLuces(escena, centro) {
  escena.add(new THREE.HemisphereLight(0xfff4ea, 0x5a6070, 1.4));
  const principal = new THREE.DirectionalLight(0xffffff, 2.4);
  principal.position.set(0.9, 2.2, 2.4);
  principal.target.position.set(...centro);
  principal.castShadow = true;
  principal.shadow.mapSize.set(2048, 2048);
  Object.assign(principal.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.5, far: 8 });
  principal.shadow.bias = -0.0003;
  principal.shadow.radius = 4;
  const contra = new THREE.DirectionalLight(0xbfd4ff, 1.2); // luz de contorno que separa la figura del fondo
  contra.position.set(-1.5, 1.5, -2);
  escena.add(principal, principal.target, contra);
}

// ---------- El avatar ----------

/**
 * Crea el avatar en `canvas`. `eventos`: alCambiarToken(i | null),
 * alCambiarLetra(letra | null, nota | null), alTerminar(). Devuelve
 * {glosasDisponibles, reproducir(tokens), velocidad};
 * los tokens son {tipo: "glosa", glosa} o {tipo: "deletreo", letras: [...]}.
 */
export function crearAvatar(canvas, datos, eventos) {
  const esqueleto = crearEsqueleto(datos);
  const letras = datos.letras ?? {};
  const conMovimiento = new Set(datos.letras_con_movimiento ?? []);
  const manoGenerica = (letras.B ?? Object.values(letras)[0])?.mano ?? null;
  const relajada = manoRelajada(PALMA_AVATAR);
  const reposo = crearReposo(datos, esqueleto, relajada);
  const clips = prepararClips(datos, esqueleto, relajada);
  const fps = datos.fps;

  // Encuadre: de las manos en reposo a la coronilla, o más arriba si alguna seña sube la mano
  // sobre la cabeza (EL, ALTO, APRENDER); el torso sigue bajo el borde.
  const abajo = Math.min(...reposo.pose.manos.flatMap((m) => (m ? m.map((q) => q[1]) : [])),
    esqueleto.p(reposo.pose, 16)[1] - 0.2) - 0.03;
  const cabezaY = Math.max(esqueleto.p(reposo.pose, 0)[1] + 0.16, manoMasAlta(clips) + MARGEN_MANO_ALTA);
  const centro = [0, (cabezaY + abajo) / 2, 0];

  const escena = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camara = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
  const distancia = 1.08 * (cabezaY - abajo) / 2 / Math.tan(THREE.MathUtils.degToRad(16));
  camara.position.set(0, centro[1] + 0.05, distancia);
  const controles = new OrbitControls(camara, canvas);
  controles.target.set(...centro);
  Object.assign(controles, { enableDamping: true, enablePan: false, minDistance: 0.8, maxDistance: 6 });

  crearLuces(escena, centro);
  const partes = crearCuerpo(escena);

  new ResizeObserver(() => {
    const { clientWidth: ancho, clientHeight: alto } = canvas;
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
  }).observe(canvas);

  // ----- Deletreo -----

  function poseDeLetra(forma, desplazamiento) {
    const pose = copiarPose(reposo.pose);
    const br = esqueleto.brazos.der;
    const hombro = pose.cuerpo[br.hombro];
    const objetivo = sumar(sumar(hombro, ESPACIO_DELETREO), desplazamiento);
    const { codo, muneca } = codoIK(hombro, objetivo, reposo.brazo, reposo.antebrazo, POLO_CODO.der);
    pose.cuerpo[br.codo] = codo;
    pose.cuerpo[br.muneca] = muneca;
    pose.manos[br.mano] = forma && forma.map((q) => sumar(muneca, restar(q, forma[0])));
    return pose;
  }

  function piezasDeLetra(letra) {
    if (conMovimiento.has(letra)) {
      const forma = letras[BASE_DE_MOVIMIENTO[letra]]?.mano ?? manoGenerica;
      return [{ forma, trazo: TRAZOS[letra], letra, nota: "trazo aproximado" }];
    }
    if (letras[letra]) return [{ forma: letras[letra].mano, letra }];
    if (DIGRAFOS.has(letra)) {
      const nota = `${letra} no tiene forma en los datos: se deletrea ${[...letra].join(" + ")}`;
      return [...letra].flatMap(piezasDeLetra).map((pieza) => ({ ...pieza, letra, nota }));
    }
    return [{ forma: manoGenerica, letra, nota: `sin forma de mano para «${letra}»` }];
  }

  // ----- Línea de tiempo: segmentos {dur, pose(t), token, letra, nota} -----

  let poseVisible = reposo.pose;

  function construirLinea(tokens) {
    const segmentos = [];
    let ultima = poseVisible;
    const irA = (destino, dur, info) => {
      const desde = ultima;
      segmentos.push({ dur, pose: (t) => mezclarPoses(desde, destino, suave(t / dur)), ...info });
      ultima = destino;
    };
    const sostener = (dur, pose, info) => {
      segmentos.push({ dur, pose, ...info });
      ultima = pose(dur);
    };

    tokens.forEach((token, i) => {
      if (token.tipo === "glosa") {
        const clip = clips.get(token.glosa);
        const duracion = Math.max(clip.length - 1, 1) / fps;
        irA(clip[0], TRANSICION, { token: i });
        sostener(duracion, (t) => poseDeClip(clip, t), { token: i });
        return;
      }
      token.letras.flatMap(piezasDeLetra).forEach((pieza, k) => {
        const info = { token: i, letra: pieza.letra, nota: pieza.nota ?? null };
        const enTrazo = (u) => poseDeLetra(pieza.forma, pieza.trazo ? puntoDeTrazo(pieza.trazo, u) : [0, 0, 0]);
        irA(enTrazo(0), k === 0 ? TRANSICION : CAMBIO_LETRA, info);
        const dur = pieza.trazo ? LETRA_CON_TRAZO : LETRA;
        sostener(dur, (t) => enTrazo(t / dur), info);
      });
    });
    irA(reposo.pose, A_REPOSO, { token: null });
    return segmentos;
  }

  function poseDeClip(clip, t) {
    const f = Math.min(t * fps, clip.length - 1);
    const i = Math.floor(f);
    return mezclarPoses(clip[i], clip[Math.min(i + 1, clip.length - 1)], f - i);
  }

  // ----- Reproducción -----

  let linea = null;
  let tiempo = 0;
  let velocidad = 1;
  let actual = { token: null, letra: null, nota: null };

  function avisarCambios(segmento) {
    const siguiente = { token: segmento?.token ?? null, letra: segmento?.letra ?? null, nota: segmento?.nota ?? null };
    if (siguiente.token !== actual.token) eventos.alCambiarToken?.(siguiente.token);
    if (siguiente.letra !== actual.letra || siguiente.nota !== actual.nota) {
      eventos.alCambiarLetra?.(siguiente.letra, siguiente.nota);
    }
    actual = siguiente;
  }

  function poseEnTiempo() {
    let t = tiempo;
    for (const segmento of linea) {
      if (t <= segmento.dur) {
        avisarCambios(segmento);
        return segmento.pose(t);
      }
      t -= segmento.dur;
    }
    linea = null;
    avisarCambios(null);
    eventos.alTerminar?.();
    return reposo.pose;
  }

  let antes = performance.now();
  function cuadro(ahora) {
    const dt = Math.min((ahora - antes) / 1000, 0.1); // una pestaña dormida no salta toda la seña
    antes = ahora;
    if (linea) {
      tiempo += dt * velocidad;
      poseVisible = poseEnTiempo();
    }
    actualizarCuerpo(partes, poseVisible, esqueleto);
    controles.update();
    renderer.render(escena, camara);
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);

  return {
    glosasDisponibles: new Set(clips.keys()),
    reproducir(tokens) {
      linea = construirLinea(tokens);
      tiempo = 0;
    },
    set velocidad(valor) {
      velocidad = valor;
    },
  };
}
