import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Adaptacion } from "../../web/adaptar.js";
import { salida } from "../../web/gru.js";

const paridad = JSON.parse(readFileSync(new URL("../../web/fixtures/paridad_palabras.json", import.meta.url)));
const copiaDelModelo = () => structuredClone(paridad.modelo);
const resumen = (modelo, semilla) => Array.from({ length: modelo.params.V[0].length }, (_, j) => Math.sin(semilla * 7.3 + j));

test("un ejemplo sube la probabilidad de su glosa", () => {
  const modelo = copiaDelModelo();
  const adaptacion = new Adaptacion(modelo);
  const r = resumen(modelo, 1);
  const glosa = modelo.glosas[2];
  const antes = salida(modelo.params.V, modelo.params.c, r)[2];
  adaptacion.agregar(r, glosa);
  const despues = salida(modelo.params.V, modelo.params.c, r)[2];
  assert.ok(despues > antes, `${despues} > ${antes}`);
});

test("quitar un ejemplo deja la red como si nunca se hubiera dado", () => {
  const modelo = copiaDelModelo();
  const adaptacion = new Adaptacion(modelo);
  adaptacion.agregar(resumen(modelo, 1), modelo.glosas[0]);
  const conUno = structuredClone(modelo.params);
  const segundo = adaptacion.agregar(resumen(modelo, 2), modelo.glosas[1]);
  adaptacion.quitar(segundo);
  assert.deepEqual(modelo.params, conUno);
  adaptacion.olvidar();
  assert.deepEqual(modelo.params, paridad.modelo.params);
});

test("una glosa que el modelo no conoce es un error", () => {
  const modelo = copiaDelModelo();
  assert.throws(() => new Adaptacion(modelo).agregar(resumen(modelo, 1), "NO-EXISTE"));
});
