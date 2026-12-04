import { test } from "node:test";
import assert from "node:assert/strict";

import {
  FALANGES, MUNECA_MAXIMA, anatomizar, codoNatural, cruz, espejo, limitarMuneca, manoRelajada, norma, punto,
  repartirFlexion, restar, fueraDeElipsoide, separarManos, sumar, unitario, DISTANCIA_ENTRE_MANOS,
} from "../../web/cinematica.js";
import { GIRO_ANTEBRAZO, cuaternionDeMarco, giroDeAntebrazo, limitarGiro, marcoDeCuaternion, marcoMano as marcoDe, mezclarMano, promediarManos, slerp } from "../../web/cinematica.js";

const cerca = (a, b, tolerancia = 1e-6) => Math.abs(a - b) < tolerancia;

/** Igual que `quiralidad` de animaciones.py: > 0 en una mano derecha. */
function quiralidad(mano) {
  const n = unitario(cruz(restar(mano[5], mano[0]), restar(mano[17], mano[0])));
  const centro = [0, 5, 9, 13, 17].reduce((s, i) => s.map((v, k) => v + mano[i][k] / 5), [0, 0, 0]);
  return [8, 12, 16, 20].reduce((s, t) => s + punto(restar(mano[t], centro), n), 0) / 4 / norma(restar(mano[9], mano[0]));
}

/** Puño derecho con la palma a la cámara (el mismo de tests/test_animaciones.py). */
function punoDerecho() {
  const mano = Array.from({ length: 21 }, () => [0, 0, 0]);
  for (const [base, x] of [[5, 0.03], [9, 0], [13, -0.015], [17, -0.03]]) {
    mano[base] = [x, 0.09, 0];
    [[x, 0.11, 0.02], [x, 0.09, 0.04], [x, 0.07, 0.04]].forEach((p, i) => { mano[base + 1 + i] = p; });
  }
  [[0.03, 0.02, 0.01], [0.05, 0.04, 0.02], [0.04, 0.06, 0.04], [0.02, 0.07, 0.05]].forEach((p, i) => { mano[1 + i] = p; });
  return mano.map((p) => [p[0] + 0.1, p[1] - 0.2, p[2] + 0.3]);
}

test("la mano anatómica conserva la muñeca, mide la palma pedida y tiene falanges fijas", () => {
  const { puntos } = anatomizar(punoDerecho(), { derecha: true, palma: 0.1 });
  assert.deepEqual(puntos[0], punoDerecho()[0]);
  assert.ok(cerca(norma(restar(puntos[9], puntos[0])), 0.1));
  for (const [base, largos] of Object.entries(FALANGES)) {
    const b = Number(base);
    largos.forEach((largo, i) => assert.ok(cerca(norma(restar(puntos[b + i + 1], puntos[b + i])), largo * 0.1)));
  }
});

test("sigue siendo un puño derecho y la izquierda es su espejo", () => {
  const derecha = anatomizar(punoDerecho(), { derecha: true, palma: 0.1 }).puntos;
  assert.ok(quiralidad(derecha) > 0.2);
  const izquierda = anatomizar(punoDerecho().map(espejo), { derecha: false, palma: 0.1 }).puntos;
  izquierda.forEach((p, i) => p.forEach((v, k) => assert.ok(cerca(v, espejo(derecha[i])[k]))));
});

test("un dedo doblado hacia el dorso se endereza hasta el límite", () => {
  const datos = punoDerecho();
  [[0.03, 0.11, -0.04], [0.03, 0.12, -0.08], [0.03, 0.13, -0.11]].forEach((p, i) => { datos[6 + i] = [p[0] + 0.1, p[1] - 0.2, p[2] + 0.3]; });
  const { puntos } = anatomizar(datos, { derecha: true, palma: 0.1 });
  const z = unitario(cruz(restar(puntos[5], puntos[17]), restar(puntos[9], puntos[0])));
  // la punta del índice no queda más de 20° detrás del plano de la palma
  const atras = -punto(unitario(restar(puntos[8], puntos[5])), z);
  assert.ok(atras < Math.sin((22 * Math.PI) / 180), `atrás ${atras}`);
});

test("la mano relajada es derecha y tiene los dedos un poco doblados", () => {
  const mano = manoRelajada(0.1);
  assert.ok(quiralidad(mano) > 0.05);
});

test("el codo respeta los largos del brazo y alinea el antebrazo con la mano", () => {
  const hombro = [-0.18, 0, 0];
  const muneca = [-0.1, -0.05, 0.3];
  const comun = { hombro, muneca, brazo: 0.28, antebrazo: 0.25, polo: [-0.4, -1, -0.2] };
  const ejeMano = unitario([0.3, 0.9, 0.3]); // dedos arriba: el antebrazo debe venir de abajo
  const { codo } = codoNatural({ ...comun, ejeMano });
  assert.ok(cerca(norma(restar(codo, hombro)), 0.28, 1e-6));
  assert.ok(cerca(norma(restar(muneca, codo)), 0.25, 1e-6));
  assert.ok(codo[1] <= hombro[1] + 1e-9, "el codo no sube sobre el hombro");
  const doblez = Math.acos(punto(unitario(restar(muneca, codo)), ejeMano));
  assert.ok(doblez < (60 * Math.PI) / 180, `doblez ${doblez}`);
});

test("lo que una articulación no puede doblar pasa a las otras", () => {
  const rangos = [[-20, 90], [0, 105], [-5, 80]];
  assert.deepEqual(repartirFlexion([35, 145, 10], rangos), [75, 105, 10]);
  assert.deepEqual(repartirFlexion([85, 150, 75], rangos), [90, 105, 80]); // un puño imposible se queda en el máximo
  assert.deepEqual(repartirFlexion([-40, 20, 0], rangos), [-20, 20, 0]); // la hiperextensión solo se recorta
});

test("la muñeca no se dobla más del límite y la forma de la mano no cambia", () => {
  const mano = anatomizar(punoDerecho(), { derecha: true, palma: 0.1 });
  const muneca = mano.puntos[0];
  const eje = unitario(restar(mano.puntos[9], muneca));
  const doblez = (m, codo) => Math.acos(punto(unitario(restar(muneca, codo)), unitario(restar(m.puntos[9], m.puntos[0]))));
  // Muñeca doblada 90° (antebrazo perpendicular a la mano) y casi 180° (mano hacia el codo).
  const lado = unitario(cruz(eje, [1, 0, 0]));
  const codoDeLado = restar(muneca, lado.map((v) => 0.25 * v));
  const codoAtras = [muneca[0] + 0.25 * eje[0], muneca[1] + 0.25 * eje[1] + 0.01, muneca[2] + 0.25 * eje[2]];
  for (const c of [codoDeLado, codoAtras]) {
    const limitada = limitarMuneca(mano, c, muneca);
    assert.ok(doblez(limitada, c) <= MUNECA_MAXIMA + 1e-6);
    assert.ok(cerca(norma(restar(limitada.puntos[0], muneca)), 0));
    for (const [a, b] of [[0, 9], [5, 8], [1, 4], [9, 17]]) {
      assert.ok(cerca(norma(restar(limitada.puntos[a], limitada.puntos[b])), norma(restar(mano.puntos[a], mano.puntos[b]))));
    }
    assert.ok(cerca(norma(limitada.palmares[2]), norma(mano.palmares[2])));
  }
  // Dentro del límite no se toca.
  const codoAlineado = restar(muneca, eje.map((v) => 0.25 * v));
  assert.equal(limitarMuneca(mano, codoAlineado, muneca), mano);
});

test("separarManos aparta dos manos encimadas hasta que solo se tocan, y no mueve las separadas", () => {
  const mano = anatomizar(manoRelajada(0.105), { derecha: true, palma: 0.105 }).puntos;
  const otra = mano.map((p) => sumar(p, [0.01, 0.005, 0])); // casi la misma posición: se atraviesan
  const [da, db] = separarManos(mano, otra);
  const distancia = (a, b) => Math.min(...a.flatMap((p) => b.map((q) => norma(restar(p, q)))));
  const separada = distancia(mano.map((p) => sumar(p, da)), otra.map((q) => sumar(q, db)));
  assert.ok(separada >= DISTANCIA_ENTRE_MANOS - 1e-3, `quedaron a ${separada}`);
  assert.ok(separada < DISTANCIA_ENTRE_MANOS + 0.02, "se apartan lo justo, no de más");
  assert.ok(cerca(norma(da), norma(db)), "cada mano se mueve la mitad");
  const lejos = mano.map((p) => sumar(p, [0.5, 0, 0]));
  assert.ok(separarManos(mano, lejos).every((d) => norma(d) === 0));
});

test("fueraDeElipsoide saca la mano hundida en la cara y deja en paz la que está afuera", () => {
  const mano = anatomizar(manoRelajada(0.105), { derecha: true, palma: 0.105 }).puntos;
  const centroMano = mano.reduce((s, p) => sumar(s, p), [0, 0, 0]).map((v) => v / mano.length);
  const cara = { centro: sumar(centroMano, [0, 0, -0.06]), ejes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], radios: [0.09, 0.11, 0.1] };
  const d = fueraDeElipsoide(mano, cara);
  assert.ok(d[2] > 0.05, "sale hacia adelante, por donde ya estaba");
  const lejos = { ...cara, centro: sumar(centroMano, [0, 0, -1]) };
  assert.equal(norma(fueraDeElipsoide(mano, lejos)), 0);
});

// ---------- N12: unir manos girando ----------

const girarZ = (g) => { const a = (g * Math.PI) / 180; return (p) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]]; };
const girarX = (g) => { const a = (g * Math.PI) / 180; return (p) => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)]; };
// Una mano de prueba con los dedos un poco doblados (no plana), con la muñeca en el origen.
const MANO_N12 = Array.from({ length: 21 }, (_, i) => [0.01 * ((i % 5) - 2), 0.02 * Math.floor(i / 4), 0.004 * (i % 3)]);
MANO_N12[0] = [0, 0, 0]; MANO_N12[5] = [0.03, 0.08, 0.002]; MANO_N12[9] = [0, 0.09, 0]; MANO_N12[17] = [-0.03, 0.07, 0.003];
const largoPalma = (m) => Math.hypot(...m[9].map((v, k) => v - m[0][k]));
const cercaManos = (a, b, tol = 1e-9) => a.every((p, i) => p.every((v, k) => Math.abs(v - b[i][k]) < tol));

test("cuaternión y marco van y vuelven", () => {
  for (const g of [0, 30, 120, 179, 181, 270]) {
    const marco = marcoDe(MANO_N12.map(girarX(40)).map(girarZ(g)));
    assert.ok(cercaManos(marcoDeCuaternion(cuaternionDeMarco(marco)), marco, 1e-9), `giro de ${g}°`);
  }
});

test("slerp va por el giro más corto y a velocidad constante", () => {
  const q0 = cuaternionDeMarco(marcoDe(MANO_N12));
  const q90 = cuaternionDeMarco(marcoDe(MANO_N12.map(girarZ(90))));
  const mitad = marcoDeCuaternion(slerp(q0, q90, 0.5));
  assert.ok(cercaManos(mitad, marcoDe(MANO_N12.map(girarZ(45))), 1e-9));
  assert.ok(cercaManos(marcoDeCuaternion(slerp(q0, q90.map((v) => -v), 0.5)), mitad, 1e-9), "−q es el mismo giro");
});

test("mezclarMano da las dos puntas y no aplasta una mano que gira", () => {
  const a = MANO_N12.map((p) => [p[0] + 0.1, p[1], p[2]]);
  const b = MANO_N12.map(girarZ(150)).map((p) => [p[0] - 0.05, p[1] + 0.2, p[2]]);
  assert.ok(cercaManos(mezclarMano(a, b, 0), a, 1e-12));
  assert.ok(cercaManos(mezclarMano(a, b, 1), b, 1e-12));
  const mitad = mezclarMano(a, b, 0.5);
  assert.ok(Math.abs(largoPalma(mitad) - largoPalma(a)) < 1e-12, "la palma conserva su largo");
  const recta = a.map((p, i) => p.map((v, k) => (v + b[i][k]) / 2));
  assert.ok(largoPalma(recta) < 0.3 * largoPalma(a), "punto por punto, la misma mezcla la aplasta");
  assert.ok(cercaManos(mitad.map((p) => p.map((v, k) => v - mitad[0][k])), MANO_N12.map(girarZ(75)), 1e-9), "a la mitad, medio giro");
});

test("mezclarMano sin giro es la mezcla de siempre, y con una mano faltante devuelve la otra", () => {
  const a = MANO_N12;
  const b = MANO_N12.map((p) => [p[0] + 0.1, p[1] - 0.05, p[2]]);
  const recta = a.map((p, i) => p.map((v, k) => v + 0.3 * (b[i][k] - v)));
  assert.ok(cercaManos(mezclarMano(a, b, 0.3), recta, 1e-12));
  assert.equal(mezclarMano(null, b, 0.5), b);
  assert.equal(mezclarMano(a, null, 0.5), a);
});

test("promediarManos no aplasta tres cuadros que giran y sin giro es el promedio de siempre", () => {
  const tres = [-25, 0, 25].map((g) => MANO_N12.map(girarZ(g)));
  const prom = promediarManos(tres, [1, 1, 1]);
  assert.ok(cercaManos(prom, MANO_N12, 1e-9), "el promedio de −25°, 0° y 25° es 0°, con la palma entera");
  const recta = MANO_N12.map((_, i) => [0, 1, 2].map((k) => (tres[0][i][k] + tres[1][i][k] + tres[2][i][k]) / 3));
  assert.ok(largoPalma(recta) < largoPalma(MANO_N12) * 0.97, "punto por punto se encoge");
  const movidas = [0, 0.01, 0.02].map((d) => MANO_N12.map((p) => [p[0] + d, p[1], p[2]]));
  assert.ok(cercaManos(promediarManos(movidas, [1, 1, 1]), movidas[1], 1e-12));
  assert.ok(cercaManos(promediarManos([null, movidas[1], movidas[2]], [1, 1, 1]),
    MANO_N12.map((p) => [p[0] + 0.015, p[1], p[2]]), 1e-12), "una mano faltante no cuenta");
  assert.equal(promediarManos([null, null], [1, 1]), null);
});

// ---------- N12: giro del antebrazo ----------

// Brazo derecho (x < 0) con el codo doblado y el antebrazo hacia adelante (+z): en giro
// neutro, como al dar la mano, el pulgar va arriba y la palma mira al centro del cuerpo (+x).
const BRAZO_DER = { hombro: [-0.2, 0, 0], codo: [-0.2, -0.28, 0], muneca: [-0.2, -0.28, 0.25], derecha: true };
const girarEnZ = (g) => (p) => { const a = (g * Math.PI) / 180; return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]]; };
// Mano derecha neutra en ese brazo: y (muñeca → nudillo del medio) por el antebrazo,
// x (meñique → índice) hacia arriba, así z = x × y = +x sale por la palma hacia el centro.
function manoNeutra(grados = 0) {
  const local = [[0, 0, 0], ...Array.from({ length: 20 }, (_, i) => [0.004 * (i % 3), 0.01 * ((i % 5) - 2), 0.02 + 0.004 * i])];
  local[5] = [0, 0.03, 0.08]; local[9] = [0, 0, 0.09]; local[17] = [0, -0.03, 0.07];
  // local: (x hacia el centro, y arriba, z adelante); girar alrededor del antebrazo (+z).
  const puntos = local.map(girarEnZ(grados)).map((p) => [p[0] + BRAZO_DER.muneca[0], p[1] + BRAZO_DER.muneca[1], p[2] + BRAZO_DER.muneca[2]]);
  return { puntos, palmares: [girarEnZ(grados)([1, 0, 0])] };
}
const enGrados = (r) => (r * 180) / Math.PI;

test("el giro del antebrazo es 0 en neutro y sigue al giro de la mano", () => {
  assert.ok(Math.abs(enGrados(giroDeAntebrazo(manoNeutra(0).puntos, BRAZO_DER))) < 1e-6);
  for (const g of [-150, -90, -30, 45, 90, 170]) {
    assert.ok(Math.abs(Math.abs(enGrados(giroDeAntebrazo(manoNeutra(g).puntos, BRAZO_DER))) - Math.abs(g)) < 1e-6, `${g}°`);
  }
});

test("limitarGiro no toca un giro posible y refleja uno imposible en el límite", () => {
  const sinCambio = manoNeutra(60);
  assert.equal(limitarGiro(sinCambio, BRAZO_DER), sinCambio, "60° es posible: la misma mano");
  for (const [g, esperado] of [[120, 60], [180, 0], [-135, -45]]) {
    const limitada = limitarGiro(manoNeutra(g), BRAZO_DER);
    const resultado = enGrados(giroDeAntebrazo(limitada.puntos, BRAZO_DER));
    assert.ok(Math.abs(Math.abs(resultado) - Math.abs(esperado)) < 1e-6, `${g}° → ${resultado}°`);
    assert.ok(Math.abs(resultado) <= enGrados(GIRO_ANTEBRAZO) + 1e-9);
    // Solo gira sobre el antebrazo: la muñeca no se mueve y la forma no cambia.
    assert.deepEqual(limitada.puntos[0], manoNeutra(g).puntos[0]);
    const largo = (m) => Math.hypot(...m.puntos[9].map((v, k) => v - m.puntos[0][k]));
    assert.ok(Math.abs(largo(limitada) - largo(manoNeutra(g))) < 1e-12);
  }
});

test("una mano que da una vuelta completa sobre la muñeca se queda meciéndose dentro del rango, sin saltos", () => {
  let anterior = null;
  for (let g = 0; g <= 360; g += 10) {
    const r = enGrados(giroDeAntebrazo(limitarGiro(manoNeutra(g), BRAZO_DER).puntos, BRAZO_DER));
    assert.ok(Math.abs(r) <= 90 + 1e-6);
    if (anterior !== null) assert.ok(Math.abs(r - anterior) <= 10 + 1e-6, `salto en ${g}°: ${anterior} → ${r}`);
    anterior = r;
  }
});

test("en el brazo recto (colgando) el neutro es la palma hacia el muslo", () => {
  const colgando = { hombro: [-0.18, 0, 0], codo: [-0.2, -0.28, 0], muneca: [-0.22, -0.56, 0], derecha: true };
  // Mano derecha colgando con la palma hacia el centro (+x): y hacia abajo, z = x × y = +x → x = (0, 0, 1)·…
  const puntos = Array.from({ length: 21 }, () => [...colgando.muneca]);
  puntos[9] = [-0.22, -0.65, 0]; puntos[5] = [-0.22, -0.64, 0.03]; puntos[17] = [-0.22, -0.63, -0.03];
  assert.ok(Math.abs(enGrados(giroDeAntebrazo(puntos, colgando))) < 10);
});
