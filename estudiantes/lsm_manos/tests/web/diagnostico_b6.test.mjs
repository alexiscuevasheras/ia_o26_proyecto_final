import { test } from "node:test";
import assert from "node:assert/strict";
import { diagnosticar } from "../../herramientas/diagnosticar_b6.mjs";

test("distingue el límite de cuadros del cierre sin manos y no modifica la captura", () => {
  const cuerpo = Array.from({ length: 33 }, () => [0.5, 0.3, 0, 1]);
  cuerpo[11] = [0.6, 0.3, 0, 1]; cuerpo[12] = [0.4, 0.3, 0, 1];
  const mano = Array.from({ length: 21 }, (_, j) => [0.4 + 0.001 * j, 0.3 - 0.004 * j, 0]);
  const cuadros = Array.from({ length: 190 }, (_, i) => ({ t: i * 20, cuerpo,
    manos: [null, i < 180 ? mano : null] }));
  const entrada = { aspecto: 1, cuadros };
  const copia = structuredClone(entrada);
  const r = diagnosticar(entrada);
  assert.equal(r.cortes[0].motivo, "maximo_cuadros");
  assert.equal(r.cortes[0].cuadros_clip, 150);
  assert.equal(r.cortes[1].motivo, "reposo");
  assert.equal(r.cortes[1].cierre_sin_manos, true);
  assert.equal(r.pendiente_al_terminar, false);
  assert.deepEqual(entrada, copia);
});
