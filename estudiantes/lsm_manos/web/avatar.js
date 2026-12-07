// Avatar 3D que seña: recibe tokens (glosas y deletreo) y anima un cuerpo estilizado.
//
// Los datos siguen docs/FORMATOS.md: metros, origen entre los hombros, x a la
// izquierda de la persona, y arriba, z hacia la cámara. Es el mismo sistema
// que el de three.js con la cámara de frente, así que no hay que reflejar nada.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import {
  DEDOS, anatomizar, codoCercano, codoEnAlfa, codoEntre, codoNatural, cruz, escalar, espejo, limitarMuneca, manoConAngulos, manoRelajada, marcoMano, medio, mezclar,
  mezclarMano, norma, perpendicular, promediarManos, punto, restar, fueraDeCapsula, fueraDeElipsoide, separarManos, sumar, suavizarEmpuje,
  unitario,
} from "./cinematica.js";
import { OPCIONES_CRUCES, cuerpoFijo, resolverCruces } from "./colision.js";
import {
  OPCIONES_MANO, colocarEnTransicion, excesoDeMano, extremoDeTransicion, guiaDePose, limitarMano, marcoDeReferencia, mezclarPlan, planearDedos, planearMano,
  referenciasDelClip, replanearMano, topesConPeso,
} from "./limites.js";
import {
  OPCIONES_SENALAR, acercarAlAlcance, apuntaEnElAire, corregirClip, entradaDeTabla, fueraDePiezas, marcoCabeza, piezasEnMundo, radiosDeMuestras,
} from "./senalar.js";
import {
  APLANADO_TORSO, BRAZO, CARA_UNICA, CUELLO, FINO, PERFIL_PANTALON, PERFIL_TORSO, PIEZAS_CABEZA, RADIO_DEDO, RADIO_NUDILLOS, VOLUMENES_PALMA,
} from "./cuerpo.js";

// Largo de la palma (muñeca → nudillo del medio) con que se dibuja toda mano. Las
// grabaciones miden distinto; un poco más grande que la real (~0.09 m) para que la
// forma se lea a la distancia de la cámara, como en otros avatares de señas.
const PALMA_AVATAR = 0.105;
const RADIO_ANTEBRAZO = BRAZO.antebrazo; // m, con hombros de 0.36 m (se escala con k)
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
  // N18 (limites.js): la mano se mezcla con su giro y su doblez respecto al antebrazo como números (una
  // transición nunca toma el camino largo respecto al antebrazo), y los dedos por sus ángulos.
  if (OPCIONES_MANO.activo) mezclarPlan(pose, a, b, t);
  // N18 (colision.js): lo que se mueve cada muñeca para no atravesar nada. El codo guardado no se mezcla aquí
  // (una transición que no armó construirLinea busca el codo al dibujar, como antes): entre dos cuadros del
  // clip lo pone poseDeClip, y en una transición, conPlanDeTransicion.
  if (a.correcciones || b.correcciones) {
    pose.correcciones = [0, 1].map((m) => {
      const [ca, cb] = [a.correcciones?.[m] ?? null, b.correcciones?.[m] ?? null];
      return ca || cb ? mezclar(ca ?? [0, 0, 0], cb ?? [0, 0, 0], t) : null;
    });
  }
  return pose;
}

function copiarPose(pose) {
  const copia = { cuerpo: pose.cuerpo.map((p) => [...p]), manos: pose.manos.map((m) => m && m.map((p) => [...p])) };
  if (pose.desplazamientos) copia.desplazamientos = [...pose.desplazamientos];
  for (const campo of ["antebrazos", "dedos", "guias", "limites", "limitesGiro", "marcosRef", "correcciones", "codos"]) if (pose[campo]) copia[campo] = [...pose[campo]]; // N18
  if (pose.codosEntre) copia.codosEntre = pose.codosEntre;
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
  // N18: los largos del brazo y del antebrazo de cada lado con que se dibuja siempre: en las transiciones las
  // poses mezcladas encogían el antebrazo hasta 8 %. Las animaciones ya traen largos fijos (0.28 y 0.25 m,
  // animaciones.py) y este es ese valor. Si en los datos un hueso varía más de VARIACION_DE_LARGO, no vienen
  // de ese esqueleto (los clips hechos a mano de las pruebas): ese brazo usa los largos de cada pose (null).
  const cuadros = Object.values(datos.glosas).flatMap((g) => g.cuadros);
  const largo = (br, a, b) => {
    const orden = cuadros.map((c) => norma(restar(c.cuerpo[br[a]], c.cuerpo[br[b]]))).sort((x, y) => x - y);
    const q = (p) => orden[Math.min(orden.length - 1, Math.floor(p * orden.length))];
    return q(0.95) - q(0.05) > VARIACION_DE_LARGO ? null : q(0.5);
  };
  const largos = Object.fromEntries(Object.entries(brazos).map(([lado, br]) => {
    const [brazo, antebrazo] = [largo(br, "hombro", "codo"), largo(br, "codo", "muneca")];
    return [lado, brazo !== null && antebrazo !== null ? { brazo, antebrazo } : null];
  }));
  // (los de antes de N18: la mediana de los dos brazos juntos, para el reposo con OPCIONES_CRUCES apagado)
  const ambos = (a, b) => mediana(cuadros.flatMap((c) => Object.values(brazos).map((br) => norma(restar(c.cuerpo[br[a]], c.cuerpo[br[b]])))));
  const comunes = { brazo: ambos("hombro", "codo"), antebrazo: ambos("codo", "muneca") };
  return { lugar, brazos, p: (pose, mp) => pose.cuerpo[lugar.get(mp)], largos, comunes };
}

/** Pose de descanso: cabeza y torso promedio de todos los cuadros, brazos colgando. */
function crearReposo(datos, esqueleto, relajada) {
  const cuadros = Object.values(datos.glosas).flatMap((g) => g.cuadros);
  const n = datos.cuerpo_indices.length;
  const cuerpo = Array.from({ length: n }, (_, i) =>
    escalar(cuadros.reduce((s, c) => sumar(s, c.cuerpo[i]), [0, 0, 0]), 1 / cuadros.length));
  const manos = [null, null];
  for (const [lado, br] of Object.entries(esqueleto.brazos)) {
    const { brazo, antebrazo } = (OPCIONES_CRUCES.activo && esqueleto.largos[lado]) || esqueleto.comunes;
    const afuera = lado === "izq" ? 1 : -1;
    cuerpo[br.codo] = sumar(cuerpo[br.hombro], [0.02 * afuera, -brazo, 0]);
    cuerpo[br.muneca] = sumar(cuerpo[br.codo], [0.01 * afuera, -antebrazo, 0.04]);
    manos[br.mano] = orientarMano(relajada, cuerpo[br.codo], cuerpo[br.muneca], lado === "izq");
  }
  // N18: el antebrazo con que se mide la mano del reposo al mezclarla (limites.js, mezclarPlan).
  const antebrazos = [null, null];
  for (const br of Object.values(esqueleto.brazos)) antebrazos[br.mano] = { hombro: cuerpo[br.hombro], codo: cuerpo[br.codo], muneca: cuerpo[br.muneca] };
  const pose = { cuerpo, manos, antebrazos };
  fijarCodos(pose, esqueleto); // N18: el codo del reposo (el mismo al que llegaba la página dibujándolo)
  return { pose, ...((OPCIONES_CRUCES.activo && esqueleto.largos.der) || esqueleto.comunes) }; // brazo y antebrazo del lado que deletrea
}

/**
 * N18: deja en una pose quieta (el reposo, una letra) `codos`, el codo de cada brazo al que llega
 * codoNatural dibujándola muchos cuadros seguidos: así una transición sale de él y llega a él sin brincos.
 */
function fijarCodos(pose, esqueleto) {
  if (!OPCIONES_CRUCES.activo || OPCIONES_CRUCES.soloLargos) return pose;
  pose.codos = Object.entries(esqueleto.brazos).map(([lado, br]) => {
    let alfa = null;
    let codo = null;
    for (let k = 0; k < 40; k++) {
      const b = calcularBrazo(pose, esqueleto, lado, br, { buscar: true, alfaAnterior: alfa });
      if (!b.mano) return null;
      codo = b.codo;
      if (alfa !== null && Math.abs(b.alfa - alfa) < 1e-6) break;
      alfa = b.alfa;
    }
    return codo;
  });
  return pose;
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
  const fps = opciones.fps ?? 15;
  // N18: el codo del plan de la mano y de la tabla, con los largos fijos con que se dibuja
  const codo = { polo: POLO_CODO, torso: TORSO_CODO, ...(OPCIONES_CRUCES.activo ? { largos: esqueleto.largos } : {}) };
  const corregir = () => {
    if (!entrada) return;
    const cuerpo = { p: esqueleto.p, brazos: esqueleto.brazos, palma: PALMA_AVATAR, fps, visibles, codo };
    clip.plan = corregirClip(clip, entrada, cuerpo, opciones.formas ?? {}); // ventanas y pesos, para medir
  };
  if (!OPCIONES_MANO.activo) {
    corregir();
    return clip;
  }
  // N18 (limites.js): todo una vez por clip, la primera vez que se usa (planearSiFalta), también las de la tabla
  // para señalar: planearlas al cargar hacía tardar la carga 2.8 s en un teléfono lento (CPU frenada 4×).
  clip.pendiente = () => planearClip(clip, esqueleto, visibles, { fps, codo }, corregir);
  return clip;
}

/** N18: el plan de la mano de un clip que aún no se ha usado (prepararClip). */
function planearSiFalta(clip) {
  if (clip?.pendiente) {
    const planear = clip.pendiente;
    delete clip.pendiente;
    planear();
  }
  return clip;
}

/**
 * N18 (limites.js): el giro y el doblez de cada mano planeados en todo el clip, dentro de los topes
 * humanos; luego la tabla para señalar (`corregir`), que parte de manos posibles; luego los dedos y el
 * antebrazo con que se mezcla cada cuadro.
 */
function planearClip(clip, esqueleto, visibles, { fps, codo }, corregir) {
  const visto = [0, 1].map((m) => visibles.map((v) => v[m]));
  clip.giros = planearMano(clip, esqueleto.brazos, visto, { fps, codo });
  corregir();
  const plan = clip.plan;
  // Donde la tabla toca o apunta, la mano queda con el cono de antes (la tabla ya la dejó ahí tocando o
  // apuntando con él, y decide su orientación); pasa poco a poco a los topes en sus rampas. Al apuntar en
  // el aire el tope de giro sigue (girar la mano sobre su eje casi no mueve el índice). Tampoco se tocan
  // ahí los dedos: ya tocan o apuntan con esa forma.
  const pesoTabla = (i, fases = plan?.fases ?? []) => Math.max(0, ...fases.map((f) => f.pesos[i]));
  clip.forEach((c, i) => {
    [c.limites, c.limitesGiro] = [[1, 1], [1, 1]];
    if (!plan) return;
    c.limites[plan.mano] = 1 - pesoTabla(i);
    c.limitesGiro[plan.mano] = 1 - pesoTabla(i, plan.fases.filter((f) => !apuntaEnElAire(f.entrada)));
  });
  const fijos = [0, 1].map((m) => clip.map((c, i) => Boolean(plan && plan.mano === m && (pesoTabla(i) > 0 || c.desplazamientos?.[m]))));
  clip.confianzaDedos = planearDedos(clip, { fps, fijos });
  referenciasDelClip(clip, esqueleto.brazos, { fps, codo });
  // N18 (colision.js): que nada se atraviese en el clip, con largos de hueso fijos. Se guarda, por cuadro, lo
  // que se mueve cada muñeca y el codo; al dibujar solo se interpola (como la tabla y el giro).
  if (OPCIONES_CRUCES.activo && !OPCIONES_CRUCES.soloLargos) resolverClip(clip, esqueleto, fps, { visto, fijos });
}

/**
 * N18 (colision.js): los cruces del clip. Donde algo se mueve rápido entre dos cuadros (la muñeca más de
 * MOVIMIENTO_PARA_MEDIO), se revisa también la pose de en medio: ahí una mano podía pasar por el antebrazo
 * del otro aunque en los dos cuadros quedara afuera. Se guarda en cada cuadro lo que se mueve cada muñeca y el
 * codo; al dibujar se interpola.
 */
function resolverClip(clip, esqueleto, fps, { visto, fijos }) {
  const poses = [];
  const tiempos = [];
  const guardar = [];
  const medios = []; // [índice en poses, cuadro de después]
  const lados = Object.entries(esqueleto.brazos);
  clip.forEach((pose, f) => {
    if (f > 0) {
      const previa = clip[f - 1];
      const rapido = Object.values(esqueleto.brazos).some((br) => norma(restar(pose.cuerpo[br.muneca], previa.cuerpo[br.muneca])) > MOVIMIENTO_PARA_MEDIO);
      if (rapido) {
        const medio = mezclarPoses(previa, pose, 0.5);
        // su codo de partida: entre los de los dos cuadros (los del plan de la mano), girando
        medio.codos = lados.map(([lado, br]) => {
          const [a, b] = [previa.antebrazos?.[br.mano]?.codo, pose.antebrazos?.[br.mano]?.codo];
          return a && b ? calcularBrazo(medio, esqueleto, lado, br, { codoEntre: [a, b, 0.5] }).codo : null;
        });
        medios.push([poses.length, f]);
        poses.push(medio);
        tiempos.push((f - 0.5) / fps);
      }
    }
    guardar.push(poses.length);
    poses.push(pose);
    tiempos.push(f / fps);
  });
  // Antes de la última ronda (el codo ya apartado y la muñeca casi separada), la mano se planea otra vez con el
  // antebrazo que de verdad se va a dibujar (limites.js, replanearMano): así queda dentro de sus topes respecto a
  // él, con el giro a lo más VELOCIDAD_GIRO, y no se gira al dibujar. La última ronda separa con esas manos.
  const replanear = (estado) => {
    const codos = [[], []];
    const munecas = [[], []];
    clip.forEach((_, f) => lados.forEach(([, br], i) => {
      const b = estado[guardar[f]][i];
      codos[br.mano][f] = b?.mano ? b.codo : null;
      munecas[br.mano][f] = b?.mano ? b.muneca : null;
    }));
    replanearMano(clip, esqueleto.brazos, visto, { fps, codos, munecas, fijos });
    for (const [k, f] of medios) {
      const nuevo = mezclarPoses(clip[f - 1], clip[f], 0.5);
      for (const campo of ["manos", "guias", "dedos", "marcosRef", "limites", "limitesGiro"]) poses[k][campo] = nuevo[campo];
    }
  };
  const resuelto = resolverCruces(poses, tiempos, { ...contextoCruces(esqueleto), replanear: OPCIONES_MANO.activo ? replanear : null });
  clip.forEach((pose, f) => {
    pose.correcciones = resuelto.correcciones[guardar[f]].map((c) => (norma(c) > 1e-6 ? c : null));
    pose.codos = resuelto.codos[guardar[f]];
  });
}

const MOVIMIENTO_PARA_MEDIO = 0.02; // m entre dos cuadros del clip
const VARIACION_DE_LARGO = 0.01; // m (crearEsqueleto)

/** N18: lo que colision.js necesita del avatar para resolver los cruces de una secuencia de poses. */
function contextoCruces(esqueleto) {
  const lados = Object.entries(esqueleto.brazos);
  return {
    palma: PALMA_AVATAR,
    brazo: (pose, i, opciones) => calcularBrazo(pose, esqueleto, lados[i][0], lados[i][1], opciones),
    fijo: (pose) => {
      const p = (mp) => esqueleto.p(pose, mp);
      return cuerpoFijo(p, marcoCabeza(p));
    },
    // la mano que la tabla tiene tocando o apuntando (también en sus rampas: ahí la mano y el antebrazo son los que
    // dejó la tabla, y no se vuelven a planear), o la de una letra, no se mueve
    bloqueo: (pose, i) => ((pose.limites?.[lados[i][1].mano] ?? 1) < 1 ? 1 : 0),
    // el codo de partida: el de la pose (plan de cruces); donde la tabla toca o apunta, el que dejó la tabla
    // (con él quedó tocando o apuntando); si no, el que escogió el plan de la mano (referenciasDelClip)
    // (su ángulo en el círculo de los largos fijos, sin la separación: colision.js lo aparta desde ahí)
    alfaDePose: (pose, i) => {
      const m = lados[i][1].mano;
      let q = pose.antebrazos?.[m]?.codo ?? null;
      if ((pose.limites?.[m] ?? 1) < 1 && pose.codosTabla?.[m]) q = pose.codosTabla[m];
      if (pose.codos?.[m]) q = pose.codos[m];
      return q ? calcularBrazo(pose, esqueleto, lados[i][0], lados[i][1], { correccion: null, codo: q }).alfa : null;
    },
  };
}

// Muestras por segundo (del tiempo de la línea, no de la pantalla) con que se resuelve una transición, y con que se
// recorre el codo de las letras (construirLinea).
const MUESTRAS_TRANSICION = 60;
const MUESTRAS_LETRA = 60;

/** El ángulo del codo en el tiempo t, entre las muestras [t, alfa] (por el camino corto); null si no hay. */
function alfaEn(muestras, t) {
  if (!muestras?.length) return null;
  const j = muestras.findIndex(([tm]) => tm >= t - 1e-9);
  if (j < 0) return muestras.at(-1)[1];
  if (j === 0) return muestras[0][1];
  const [[ta, a], [tb, b]] = [muestras[j - 1], muestras[j]];
  if (a === null || b === null) return b ?? a;
  const w = (t - ta) / Math.max(tb - ta, 1e-9);
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * w;
}

/**
 * N18: los cruces de una transición de `dur` segundos de `desde` a `destino` (colision.js): {tiempos,
 * correcciones, codos} en muestras del tiempo de la línea; null si no hace falta (entre dos letras).
 */
function resolverTransicion(desde, destino, dur, esqueleto) {
  if (!OPCIONES_CRUCES.activo || OPCIONES_CRUCES.soloLargos || !OPCIONES_MANO.activo || (desde.esLetra && destino.esLetra)) return null;
  const n = Math.max(4, Math.ceil(dur * MUESTRAS_TRANSICION));
  const tiempos = Array.from({ length: n + 1 }, (_, j) => (dur * j) / n);
  const lados = Object.entries(esqueleto.brazos);
  const extremo = (pose) => {
    let codos = [0, 1].map((m) => pose.codos?.[m] ?? (pose.codosEntre || pose.alfasLetra?.[m] != null ? calcularBrazo(pose, esqueleto, lados[m][0], lados[m][1], {}).codo : null));
    if (codos.some((c) => !c)) {
      const quieta = fijarCodos(copiarPose(pose), esqueleto).codos ?? [null, null];
      codos = codos.map((c, m) => c ?? quieta[m]);
    }
    // y el brazo como se dibuja en ese extremo: el ángulo del codo desde el polo (con la corrección de la pose), su
    // mano y su antebrazo (para colocarEnTransicion)
    const dibujados = lados.map(([lado, br], m) => (codos[m] ? calcularBrazo(pose, esqueleto, lado, br, { codo: codos[m] }) : null));
    return { correcciones: pose.correcciones ?? [null, null], codos, alfas: dibujados.map((b) => b?.alfa ?? null), dibujados };
  };
  const [inicio, fin] = [extremo(desde), extremo(destino)];
  // La mano en la transición: sus ángulos respecto al antebrazo dibujado, mezclados entre los de los dos extremos.
  const extremos = lados.map(([lado, br]) => {
    const [a, b] = [inicio.dibujados[br.mano], fin.dibujados[br.mano]];
    if (!a?.mano || !b?.mano) return null;
    const [ea, eb] = [a, b].map((x) => extremoDeTransicion(x.mano.puntos, { hombro: x.hombro, codo: x.codo, muneca: x.muneca, derecha: lado === "der" }));
    return { Fa: ea.F, Fb: eb.F, Aa: ea.A, Ab: eb.A };
  });
  const manos = [0, 1].map((m) => extremos[lados.findIndex(([, br]) => br.mano === m)]);
  const poses = tiempos.map((t) => Object.assign(mezclarPoses(desde, destino, suave(t / dur)), { enTransicion: true, manoTransicion: { extremos: manos, s: suave(t / dur) } }));
  const resuelto = resolverCruces(poses, tiempos, contextoCruces(esqueleto), { inicio, fin });
  return { tiempos, correcciones: resuelto.correcciones, codos: resuelto.codos, manos };
}

// N18: las transiciones ya resueltas, por pareja de poses (las de un clip y el reposo no cambian): repetir una frase
// no vuelve a resolverlas.
const TRANSICIONES = new WeakMap();

/** resolverTransicion, guardada por pareja (desde, destino) y duración. */
function transicionGuardada(desde, destino, dur, esqueleto) {
  let porDestino = TRANSICIONES.get(desde);
  if (!porDestino) TRANSICIONES.set(desde, (porDestino = new WeakMap()));
  const guardadas = porDestino.get(destino) ?? new Map();
  porDestino.set(destino, guardadas);
  if (!guardadas.has(dur)) guardadas.set(dur, resolverTransicion(desde, destino, dur, esqueleto));
  return guardadas.get(dur);
}

/** La pose de una transición con lo que resolvió resolverTransicion, en su tiempo t (interpolado). */
function conPlanDeTransicion(pose, plan, t) {
  if (!plan) return pose;
  const { tiempos } = plan;
  const f = Math.min(Math.max(t / tiempos.at(-1), 0), 1) * (tiempos.length - 1);
  const j = Math.min(Math.floor(f), tiempos.length - 2);
  const w = f - j;
  pose.correcciones = [0, 1].map((m) => mezclar(plan.correcciones[j][m], plan.correcciones[j + 1][m], w));
  delete pose.codos;
  pose.codosEntre = { a: plan.codos[j], b: plan.codos[j + 1], t: w };
  pose.enTransicion = true;
  pose.manoTransicion = { extremos: plan.manos, s: suave(Math.min(Math.max(t / tiempos.at(-1), 0), 1)) };
  return pose;
}

/** Los clips de todas las glosas; los de la tabla para señalar (ACTIVAS, de un origen probado) van corregidos. */
function prepararClips(datos, esqueleto, relajada) {
  const opciones = { fps: datos.fps, formas: { indice: datos.letras?.D?.mano ?? null } };
  const clips = new Map(Object.entries(datos.glosas).map(([g, glosa]) =>
    [g, prepararClip(glosa, esqueleto, relajada, entradaDeTabla(g, glosa.origen), opciones)]));
  // N18: quien pide un clip lo recibe ya planeado (clips.values() da los clips sin planear, para el encuadre).
  const tomar = clips.get.bind(clips);
  clips.get = (glosa) => planearSiFalta(tomar(glosa));
  return clips;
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

// Torso y pantalón (PERFIL_TORSO y PERFIL_PANTALON de cuerpo.js) como sólidos de revolución: perfil (radio, altura)
// en metros para un ancho de hombros de 0.36 m; luego se aplanan de frente a atrás. La camisa cae
// un poco sobre el pantalón, que sigue más abajo de lo que se ve: el encuadre es de intérprete,
// de la cintura para arriba.
const perfil = (puntos) => puntos.map(([r, y]) => new THREE.Vector2(r, y));

const GEOMETRIA = {
  esfera: new THREE.SphereGeometry(1, 32, 20),
  capsula: new THREE.CapsuleGeometry(1, 1, 8, 16),
  cilindro: new THREE.CylinderGeometry(1, 1, 1, 20),
  falange: new THREE.CylinderGeometry(FINO, 1, 1, 16), // arriba (la punta) más delgada
  torso: new THREE.LatheGeometry(perfil(PERFIL_TORSO), 48),
  pantalon: new THREE.LatheGeometry(perfil(PERFIL_PANTALON), 48),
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

// Los volúmenes de la palma (VOLUMENES_PALMA) están en cuerpo.js: colision.js choca con los mismos.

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
  [[5, 9], [9, 13], [13, 17]].forEach(([a, b], i) => colocarSegmento(mano.nudillos[i], puntos[a], puntos[b], RADIO_NUDILLOS * L));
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

/**
 * N18: un brazo como se dibuja, sin three.js: {lado, br, hombro, hombros, k, codo, muneca, mano, alfa, largos,
 * munecaTabla}. La muñeca es la de los datos más lo que la mueven la tabla para señalar (desplazamientos) y la
 * separación de colision.js (correcciones), dentro del alcance del brazo; el codo, con los largos fijos del
 * esqueleto, el que guardó el plan (codos, llevado al círculo de los largos fijos), el recorrido de una corrida de
 * letras (alfasLetra, construirLinea) o, si no hay, el de codoNatural desde el del cuadro anterior; luego la mano: en
 * una transición armada por construirLinea, puesta respecto a este antebrazo (manoTransicion), y dentro de sus
 * topes (limites.js).
 * `opciones`: {alfaAnterior, correccion (en vez de la de la pose), codo (punto, en vez del de la pose), alfa
 * (en vez del codo), buscar (codoNatural aunque haya plan), paso, soloCerca, choque (colision.js:
 * (brazo) → costo del codo)}.
 */
function calcularBrazo(pose, esqueleto, lado, br, opciones = {}) {
  const p = (mp) => esqueleto.p(pose, mp);
  const hombros = medio(p(11), p(12));
  const k = norma(restar(p(11), p(12))) / 0.36;
  const [hombro, codoDatos, munecaDatos] = [br.hombro, br.codo, br.muneca].map((j) => pose.cuerpo[j]);
  // (los fijos del esqueleto o, si los datos no vienen de un esqueleto de largos fijos, los de esta pose)
  const largos = esqueleto.largos[lado] ?? { brazo: norma(restar(codoDatos, hombro)), antebrazo: norma(restar(munecaDatos, codoDatos)) };
  const dedos = pose.dedos?.[br.mano];
  let mano = pose.manos[br.mano] && (dedos ? manoConAngulos(pose.manos[br.mano], { derecha: lado === "der", palma: PALMA_AVATAR }, dedos)
    : anatomizar(pose.manos[br.mano], { derecha: lado === "der", palma: PALMA_AVATAR }));
  const base = { lado, br, hombro, hombros, k, largos, izquierda: lado === "izq", polo: POLO_CODO[lado] };
  if (!mano) return { ...base, codo: codoDatos, muneca: munecaDatos, mano: null, alfa: null };
  // La muñeca: la tabla (con el alcance de antes, 98 %) y la separación, sin pasar del alcance del brazo.
  const desplazamiento = pose.desplazamientos?.[br.mano] ?? null;
  const correccion = opciones.correccion !== undefined ? opciones.correccion : pose.correcciones?.[br.mano] ?? null;
  let d = [0, 0, 0];
  if (desplazamiento) d = sumar(desplazamiento, acercarAlAlcance(sumar(munecaDatos, desplazamiento), hombro, largos.brazo + largos.antebrazo));
  const munecaTabla = sumar(munecaDatos, d); // (sin la separación: colision.js guarda lo que la separación mueve de verdad)
  if (correccion) d = sumar(d, correccion);
  d = sumar(d, acercarAlAlcance(sumar(munecaDatos, d), hombro, largos.brazo + largos.antebrazo - 0.002, 1));
  if (norma(d) > 0) mano = { ...mano, puntos: mano.puntos.map((q) => sumar(q, d)) };
  const muneca = mano.puntos[0];
  const guia = OPCIONES_MANO.activo ? guiaDePose(pose, br.mano) : null;
  const [peso, pesoGiro] = [pose.limites?.[br.mano] ?? 1, pose.limitesGiro?.[br.mano] ?? 1];
  const brazo = { hombro, muneca, ...largos, polo: POLO_CODO[lado] };
  const m = br.mano;
  const entre = opciones.codoEntre ?? (pose.codosEntre?.a[m] && pose.codosEntre?.b[m] ? [pose.codosEntre.a[m], pose.codosEntre.b[m], pose.codosEntre.t] : null);
  const planeado = opciones.buscar || opciones.alfa != null ? null
    : opciones.codo ?? pose.codos?.[m] ?? (entre ? codoEntre(brazo, entre[0], entre[1], entre[2]) : null);
  let codo;
  let alfa;
  if (opciones.alfa != null && !opciones.buscar) [codo, alfa] = [codoEnAlfa(brazo, opciones.alfa), opciones.alfa];
  else if (planeado) ({ codo, alfa } = codoCercano(brazo, planeado));
  else if (pose.alfasLetra?.[m] != null && !opciones.buscar) [codo, alfa] = [codoEnAlfa(brazo, pose.alfasLetra[m]), pose.alfasLetra[m]];
  else {
    const elegido = codoNatural({
      ...brazo, ejeMano: unitario(restar(mano.puntos[9], mano.puntos[0])), alfaAnterior: opciones.alfaAnterior ?? null,
      // con el costo de choque de colision.js la caja del torso ya no hace falta
      torso: opciones.choque ? null : TORSO_CODO, ...(opciones.paso ? { paso: opciones.paso } : {}), soloCerca: Boolean(opciones.soloCerca),
      choque: opciones.choque ? opciones.choque({ hombro, hombros, k, muneca }) : null,
      excesoDeMano: OPCIONES_MANO.activo && (peso > 0 || pesoGiro > 0) ? excesoDeMano(mano.puntos, hombro, muneca, lado === "der", guia, topesConPeso(peso, pesoGiro)) : null,
    });
    [codo, alfa] = [elegido.codo, elegido.alfa];
  }
  // En una transición armada por construirLinea, la mano se pone respecto al antebrazo que se dibuja, con sus
  // ángulos mezclados como números entre los de la mano dibujada en cada extremo (limites.js, colocarEnTransicion).
  // En el clip ya viene planeada con el antebrazo dibujado (resolverClip): no se gira al dibujar.
  let marcoRef = marcoDeReferencia(pose, br.mano);
  let guiaUsada = guia;
  const enTransicion = OPCIONES_MANO.activo ? pose.manoTransicion?.extremos?.[m] : null;
  if (enTransicion) {
    const puesta = colocarEnTransicion(mano, { hombro, codo, muneca, derecha: lado === "der" }, enTransicion, pose.manoTransicion.s);
    if (puesta) [mano, marcoRef, guiaUsada] = [puesta.mano, puesta.marco, puesta.guia];
  }
  mano = OPCIONES_MANO.activo
    ? limitarMano(mano, { hombro, codo, muneca, derecha: lado === "der", guia: guiaUsada, peso, pesoGiro, marcoRef })
    : limitarMuneca(mano, codo, muneca);
  return { ...base, codo, muneca, mano, alfa, munecaTabla };
}

function actualizarCuerpo(partes, pose, esqueleto) {
  const p = (mp) => esqueleto.p(pose, mp);
  const hombros = medio(p(11), p(12));
  const ancho = norma(restar(p(11), p(12)));
  const k = ancho / 0.36;

  const cabeza = actualizarCabeza(partes.cabeza, p);
  const baseCuello = sumar(hombros, [CUELLO.base[0] * k, CUELLO.base[1] * k, CUELLO.base[2]]);
  colocarSegmento(partes.cuello, baseCuello, sumar(cabeza.centro, escalar(cabeza.arriba, -CUELLO.arriba * cabeza.radio)), CUELLO.radio * k);

  const x = unitario(restar(p(11), p(12)));
  const y = perpendicular(restar(hombros, medio(p(23), p(24))), x, [0, 1, 0]);
  partes.torso.position.set(...hombros);
  orientarObjeto(partes.torso, x, y, cruz(x, y));
  partes.torso.scale.set(k, k, k * APLANADO_TORSO);
  partes.pantalon.position.copy(partes.torso.position);
  partes.pantalon.quaternion.copy(partes.torso.quaternion);
  partes.pantalon.scale.copy(partes.torso.scale);

  const piezasCabeza = piezasEnMundo(cabeza);
  let brazos;
  if (OPCIONES_CRUCES.activo) {
    // N18: largos fijos, la muñeca ya separada (colision.js, por clip y por transición) y el codo del plan.
    brazos = Object.entries(esqueleto.brazos).map(([lado, br], i) => {
      const b = calcularBrazo(pose, esqueleto, lado, br, { alfaAnterior: partes.alfasCodo[i] });
      if (b.mano) partes.alfasCodo[i] = b.alfa;
      return b;
    });
    // Red final, de milímetros: la mano fuera de las piezas de la cabeza; el codo la acompaña (mismo
    // ángulo, largos fijos), así el antebrazo no se estira.
    for (const b of brazos) {
      if (!b.mano) continue;
      const d = fueraDePiezas(b.mano.puntos, piezasCabeza, RADIOS_MUESTRAS, cabeza.centro);
      if (norma(d) < 1e-9) continue;
      b.muneca = sumar(b.muneca, d);
      b.mano = { ...b.mano, puntos: b.mano.puntos.map((q) => sumar(q, d)) };
      b.codo = codoCercano({ hombro: b.hombro, muneca: b.muneca, ...b.largos, polo: b.polo }, b.codo).codo;
    }
  } else {
    brazos = actualizarBrazosAntes(partes, pose, esqueleto, cabeza, piezasCabeza, k);
  }

  brazos.forEach(({ lado, br, hombro, codo, muneca, mano }, i) => {
    const piezas = partes.brazos[i];
    actualizarMano(partes.manos[br.mano], mano, lado === "izq");
    const hacia = unitario(restar(hombro, hombros));
    const articulacion = sumar(hombro, escalar(hacia, -BRAZO.adentroHombro * k)); // adentro: el hombro redondea el torso
    colocarEsfera(piezas.hombro, sumar(articulacion, [0, -BRAZO.bajaHombro * k, 0]), BRAZO.hombro * k);
    colocarSegmento(piezas.brazo, articulacion, codo, BRAZO.brazo * k);
    colocarEsfera(piezas.codo, codo, BRAZO.codo * k);
    colocarSegmento(piezas.antebrazo, codo, muneca, RADIO_ANTEBRAZO * k);
    colocarEsfera(piezas.muneca, muneca, BRAZO.antebrazo * FINO * k);
    // Puño de la manga a medio antebrazo: la manga es corta, el resto es piel.
    colocarSegmento(piezas.puno, codo, mezclar(codo, muneca, BRAZO.largoPuno), BRAZO.puno * k);
  });
}

/** Los brazos como antes de N18 (OPCIONES_CRUCES.activo = false): largos de los datos y empujes por cuadro dibujado. */
function actualizarBrazosAntes(partes, pose, esqueleto, cabeza, piezasCabeza, k) {
  const brazos = Object.entries(esqueleto.brazos).map(([lado, br], i) => {
    const [hombro, codoDatos, munecaDatos] = [br.hombro, br.codo, br.muneca].map((j) => pose.cuerpo[j]);
    // N18: los dedos con los ángulos planeados en el clip (limites.js); sin plan (letras, reposo), los de los datos.
    const dedos = pose.dedos?.[br.mano];
    let mano = pose.manos[br.mano] && (dedos ? manoConAngulos(pose.manos[br.mano], { derecha: lado === "der", palma: PALMA_AVATAR }, dedos)
      : anatomizar(pose.manos[br.mano], { derecha: lado === "der", palma: PALMA_AVATAR }));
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
      const guia = OPCIONES_MANO.activo ? guiaDePose(pose, br.mano) : null;
      const [peso, pesoGiro] = [pose.limites?.[br.mano] ?? 1, pose.limitesGiro?.[br.mano] ?? 1];
      const elegido = codoNatural({
        hombro, muneca, ejeMano: unitario(restar(mano.puntos[9], mano.puntos[0])),
        brazo: norma(restar(codoDatos, hombro)), antebrazo: norma(restar(munecaDatos, codoDatos)),
        polo: POLO_CODO[lado], alfaAnterior: partes.alfasCodo[i], torso: TORSO_CODO,
        // N18: el codo se acomoda antes que torcer la mano más allá de sus topes (no en las letras)
        excesoDeMano: OPCIONES_MANO.activo && (peso > 0 || pesoGiro > 0) ? excesoDeMano(mano.puntos, hombro, muneca, lado === "der", guia, topesConPeso(peso, pesoGiro)) : null,
      });
      codo = elegido.codo;
      partes.alfasCodo[i] = elegido.alfa;
      // N18: giro, doblez hacia la palma o el dorso y doblez de lado dentro de los topes humanos, con el
      // antebrazo del plan llevado hacia el dibujado (marcoDeReferencia); la guía (el plan del clip) dice de
      // qué lado está la mano. Las letras y donde la tabla toca o apunta (peso 0), el cono de antes.
      mano = OPCIONES_MANO.activo
        ? limitarMano(mano, { hombro, codo, muneca, derecha: lado === "der", guia, peso, pesoGiro, marcoRef: marcoDeReferencia(pose, br.mano) })
        : limitarMuneca(mano, codo, muneca);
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

  return brazos;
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
    // N18: la letra conserva su forma y su orientación (peso 0 de los topes nuevos) y se mezcla con su
    // propio antebrazo, así el paso de una seña a una letra une números y no brinca.
    pose.limites = [1, 1];
    pose.limites[br.mano] = 0;
    pose.limitesGiro = [1, 1];
    pose.limitesGiro[br.mano] = 0;
    pose.antebrazos = [...(pose.antebrazos ?? [null, null])];
    pose.antebrazos[br.mano] = { hombro, codo, muneca };
    if (pose.dedos) pose.dedos[br.mano] = null;
    if (pose.marcosRef) pose.marcosRef[br.mano] = null;
    if (pose.guias) pose.guias[br.mano] = null;
    // N18: la letra no tiene plan de codo (se busca al dibujar, como antes) y su mano no se separa
    pose.esLetra = true;
    if (pose.codos) pose.codos[br.mano] = null;
    delete pose.codosEntre;
    if (pose.correcciones) pose.correcciones[br.mano] = null;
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

  // N18: la línea se arma sin planear nada: cada segmento se prepara (su clip y su transición sin cruces, que es lo
  // que tarda) la primera vez que se dibuja, o antes, en los ratos libres (prepararEnEspera). Así darle
  // «reproducir» a una frase larga no congela la página: antes tardaba hasta 1 s en un teléfono lento.
  function construirLinea(tokens) {
    const segmentos = [];
    const visible = poseVisible;
    let ultima = () => visible; // (las poses de los extremos, como funciones: se piden al preparar)
    let ultimaEsLetra = Boolean(visible.esLetra);
    // N18: los segmentos de letras sin codo guardado (las letras sostenidas y el cambio de una letra a otra) buscan el
    // codo con codoNatural desde el del cuadro anterior; ese camino se recorre una vez, en muestras de 1/60 s del
    // tiempo de la línea (preparar), y al dibujar se interpola: a 60 cuadros por segundo es lo mismo que antes, y
    // a otros cuadros por segundo o velocidades ya no cambia (antes el codo cambiaba hasta 23 cm en la Ñ).
    const corridas = [];
    const enCorrida = (segmento, conLetra) => {
      if (!conLetra) return;
      let c = corridas.at(-1);
      if (!c || c.ultimo !== segmentos.length - 2) corridas.push((c = { primero: segmentos.length - 1, ultimo: null, muestras: null }));
      c.ultimo = segmentos.length - 1;
      segmento.corrida = c;
    };
    const irA = (destino, dur, info, { esLetra = false } = {}) => {
      const [desdeDe, destinoDe] = [ultima, destino];
      let preparado = null;
      const preparar = () => {
        if (preparado) return preparado;
        const [desde, hasta] = [desdeDe(), destinoDe()];
        // N18: la transición sin cruces, resuelta una vez (colision.js) y no por cuadro dibujado
        return (preparado = { desde, hasta, plan: transicionGuardada(desde, hasta, dur, esqueleto) });
      };
      const segmento = { dur, preparar, base: (t) => { const { desde, hasta, plan } = preparar(); return conPlanDeTransicion(mezclarPoses(desde, hasta, suave(t / dur)), plan, t); }, ...info };
      segmentos.push(segmento);
      enCorrida(segmento, esLetra && ultimaEsLetra);
      [ultima, ultimaEsLetra] = [destino, esLetra];
    };
    const sostener = (dur, pose, info, { preparar = null, esLetra = false } = {}) => {
      const segmento = { dur, base: pose, preparar, ...info };
      segmentos.push(segmento);
      enCorrida(segmento, esLetra);
      [ultima, ultimaEsLetra] = [() => segmento.pose(dur), esLetra];
    };

    tokens.forEach((token, i) => {
      if (token.tipo === "glosa") {
        const clip = () => clips.get(token.glosa); // (se planea la primera vez que se pide)
        const duracion = Math.max(datos.glosas[token.glosa].cuadros.length - 1, 1) / fps;
        irA(() => clip()[0], TRANSICION, { token: i });
        sostener(duracion, (t) => poseDeClip(clip(), t), { token: i }, { preparar: clip });
        return;
      }
      token.letras.flatMap(piezasDeLetra).forEach((pieza, k) => {
        const info = { token: i, letra: pieza.letra, nota: pieza.nota ?? null };
        const enTrazo = (u) => poseDeLetra(pieza.forma, pieza.trazo ? puntoDeTrazo(pieza.trazo, u) : [0, 0, 0]);
        const inicio = enTrazo(0);
        irA(() => inicio, k === 0 ? TRANSICION : CAMBIO_LETRA, info, { esLetra: true });
        const dur = pieza.trazo ? LETRA_CON_TRAZO : LETRA;
        sostener(dur, (t) => enTrazo(t / dur), info, { esLetra: true });
      });
    });
    irA(() => reposo.pose, A_REPOSO, { token: null });
    // Dónde empieza cada segmento en la línea, y su pose: la base más, en las corridas de letras, el codo recorrido.
    let inicio = 0;
    for (const segmento of segmentos) {
      segmento.inicio = inicio;
      inicio += segmento.dur;
      const { corrida } = segmento;
      if (!corrida) {
        segmento.pose = segmento.base;
        continue;
      }
      const prepararAntes = segmento.preparar;
      segmento.preparar = () => { prepararAntes?.(); recorrerCorrida(corrida, segmentos); };
      segmento.pose = (t) => {
        recorrerCorrida(corrida, segmentos);
        const pose = segmento.base(t);
        pose.alfasLetra = [null, null];
        pose.alfasLetra[esqueleto.brazos.der.mano] = alfaEn(corrida.muestras, segmento.inicio + t);
        return pose;
      };
    }
    return segmentos;
  }

  /** El codo de la mano que deletrea en una corrida de letras: codoNatural cuadro a cuadro, en muestras de 1/60 s. */
  function recorrerCorrida(corrida, segmentos) {
    if (corrida.muestras) return;
    const [lado, br] = ["der", esqueleto.brazos.der];
    const enLinea = (t) => {
      const segmento = segmentos.find((s) => t <= s.inicio + s.dur + 1e-9) ?? segmentos.at(-1);
      return segmento.corrida === corrida ? segmento.base(t - segmento.inicio) : segmento.pose(Math.min(t - segmento.inicio, segmento.dur));
    };
    const [desde, hasta] = [segmentos[corrida.primero].inicio, segmentos[corrida.ultimo].inicio + segmentos[corrida.ultimo].dur];
    // el codo del último cuadro antes de la corrida (como la página a 60 cuadros por segundo)
    let k = Math.ceil(desde * MUESTRAS_LETRA - 1e-9) - 1;
    let alfa = k >= 0 ? calcularBrazo(enLinea(k / MUESTRAS_LETRA), esqueleto, lado, br, {}).alfa : null;
    corrida.muestras = [];
    for (k += 1; k / MUESTRAS_LETRA <= hasta + 1e-9; k++) {
      const t = k / MUESTRAS_LETRA;
      alfa = calcularBrazo(enLinea(t), esqueleto, lado, br, { alfaAnterior: alfa }).alfa;
      corrida.muestras.push([t, alfa]);
    }
  }

  function poseDeClip(clip, t) {
    const f = Math.min(t * fps, clip.length - 1);
    const i = Math.floor(f);
    const [a, b] = [clip[i], clip[Math.min(i + 1, clip.length - 1)]];
    const pose = mezclarPoses(a, b, f - i);
    // N18: el codo guardado de los dos cuadros, girando sobre el círculo de los largos fijos (calcularBrazo)
    if (a.codos && b.codos) pose.codosEntre = { a: a.codos, b: b.codos, t: f - i };
    return pose;
  }

  // ----- Reproducción -----

  let linea = null;
  let tiempo = 0;
  let velocidad = 1;
  let actual = { token: null, letra: null, nota: null };
  let pausa = 0; // ms que se fueron en preparar segmentos: no cuentan como tiempo de la animación

  /** Prepara un segmento (su clip y su transición) y descuenta lo que tardó del tiempo de la animación. */
  function preparar(segmento) {
    if (!segmento?.preparar) return;
    const t0 = performance.now();
    segmento.preparar();
    pausa += performance.now() - t0;
  }

  /** Prepara los segmentos que siguen de la línea, uno por rato libre, para que al llegar a ellos ya estén. */
  function prepararEnEspera(laLinea) {
    const enEspera = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 30));
    let k = 0;
    const paso = () => {
      if (linea !== laLinea || k >= laLinea.length) return;
      preparar(laLinea[k++]);
      enEspera(paso);
    };
    enEspera(paso);
  }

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
        preparar(segmento);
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
    // (una pestaña dormida no salta toda la seña; lo que tardó preparar un segmento no se salta)
    const dt = Math.min(Math.max(0, ahora - antes - pausa) / 1000, 0.1);
    antes = ahora;
    pausa = 0;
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
      prepararEnEspera(linea);
    },
    set velocidad(valor) {
      velocidad = valor;
    },
  };
}
