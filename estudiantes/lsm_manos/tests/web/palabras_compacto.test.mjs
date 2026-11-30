import { test } from "node:test";
import assert from "node:assert/strict";
import { descompactar } from "../../web/gru.js";

test("decodifica float16 y deja intacto un modelo en listas", () => {
  const bytes = new Uint8Array([0x00, 0x3c, 0x00, 0xc0]); // 1, -2 en little endian
  const matriz = { forma: [1, 2], float16: Buffer.from(bytes).toString("base64") };
  const modelo = { pesos: "float16", grus: [{ params: { W_z: matriz } }], tcns: [],
    params: { V: matriz, c: [0, 1] } };
  const abierto = descompactar(modelo);
  assert.deepEqual(abierto.params.V, [[1, -2]]);
  assert.deepEqual(abierto.grus[0].params.W_z, [[1, -2]]);
  assert.deepEqual(abierto.params.c, [0, 1]);
  assert.equal(descompactar(abierto), abierto);
});

test("rechaza una matriz incompleta", () => {
  assert.throws(() => descompactar({ pesos: "float16", grus: [], tcns: [],
    params: { V: { forma: [2, 2], float16: "AA==" } } }), /truncada/);
});
