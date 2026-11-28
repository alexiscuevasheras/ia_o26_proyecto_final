import { test } from "node:test";
import assert from "node:assert/strict";

import {
  FALANGES, anatomizar, codoNatural, cruz, espejo, manoRelajada, norma, punto, repartirFlexion, restar, unitario,
} from "../../web/cinematica.js";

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
