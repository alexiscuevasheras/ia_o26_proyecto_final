// Uso: node herramientas/comparar_b6.mjs captura.json [modelos/palabras.json]
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { TraductorEnVivo } from "../web/en_vivo.js";
import { Segmentador } from "../web/segmentador.js";
import { descompactar } from "../web/gru.js";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export function comparar(sesion, modelo, ClaseSegmentador = Segmentador) {
  if (sesion.tipo !== "captura_b6" || sesion.version !== 1 || !sesion.intentos?.length) throw Error("Captura B6 vacía o incompatible");
  if (sesion.alias === "p4") throw Error("p4 está reservada para la prueba final");
  return sesion.intentos.map((intento, i) => {
    if (!intento.cuadros?.length || !intento.esperadas?.length || !(intento.aspecto > 0)) throw Error(`Intento ${i + 1} inválido`);
    const filas = {};
    for (const [nombre, regla] of Object.entries({ anterior: { subirEnUnCuadro: 0.5, bajar: 1.25, cuadrosParaTerminar: 4 }, actual: {} })) {
      const traductor = new TraductorEnVivo(modelo, null);
      traductor.segmentador = new ClaseSegmentador(regla);
      const salidas = [];
      for (const cuadro of intento.cuadros) {
        const e = traductor.agregar(cuadro, intento.aspecto);
        if (e) salidas.push({ tipo: e.tipo, glosa: e.glosa ?? null, t: cuadro.t });
      }
      filas[nombre] = { salidas, diferencia_cantidad: salidas.length - intento.esperadas.length,
        pendiente_al_terminar: traductor.segmentador.enSena };
    }
    return { intento: i + 1, esperadas: intento.esperadas, ...filas };
  });
}

if (process.argv[1]?.endsWith("comparar_b6.mjs")) {
  // Cuarto argumento opcional: módulo de otra revisión, sin sustituir el código web.
  const rutaSegmentador = process.argv[4] ? pathToFileURL(resolve(process.argv[4])) : new URL("../web/segmentador.js", import.meta.url);
  const { Segmentador: ClaseSegmentador } = await import(rutaSegmentador.href);
  const bytes = readFileSync(process.argv[3] ?? "modelos/palabras.json");
  const sesion = JSON.parse(readFileSync(process.argv[2], "utf8"));
  console.log(JSON.stringify({ modelo_sha256: createHash("sha256").update(bytes).digest("hex"),
    segmentador_sha256: createHash("sha256").update(readFileSync(rutaSegmentador)).digest("hex"),
    errores_captura: sesion.errores ?? [],
    captura_sha256: createHash("sha256").update(readFileSync(process.argv[2])).digest("hex"),
    nota: "Diferencias de cantidad no distinguen fusiones de omisiones. Revisar salidas y referencias antes de concluir.",
    intentos: comparar(sesion, descompactar(JSON.parse(bytes)), ClaseSegmentador) }, null, 2));
}
