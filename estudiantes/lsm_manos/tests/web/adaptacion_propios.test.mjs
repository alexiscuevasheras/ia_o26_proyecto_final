import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { curvaDeAdaptacion } from "../../herramientas/adaptacion_propios.mjs";

const paridad = JSON.parse(readFileSync(new URL("../../web/fixtures/paridad_palabras.json", import.meta.url)));

test("adaptar con repeticiones de la misma persona sube el top-1 en las demás", () => {
  const modelo = paridad.modelo;
  const D = modelo.params.V[0].length;
  // Tres glosas con un resumen propio cada una (más ruido): la red al azar no las conoce.
  const base = [0, 1, 2].map((g) => Array.from({ length: D }, (_, j) => Math.sin(7 * g + j)));
  const ejemplos = [];
  for (const [g, r] of base.entries()) {
    for (let n = 0; n < 6; n++) ejemplos.push({ resumen: r.map((v, j) => v + 0.05 * Math.cos(n * 13 + j)), k: g });
  }
  const curva = curvaDeAdaptacion(modelo, ejemplos, { ks: [0, 2], semillas: 2 });
  assert.equal(curva[0].senas_evaluadas, 18);
  assert.equal(curva[2].senas_evaluadas, 12); // 2 de 6 por glosa se usan para adaptar
  assert.ok(curva[2].top1 > curva[0].top1);
  assert.equal(curva[2].top1, 1);
});
