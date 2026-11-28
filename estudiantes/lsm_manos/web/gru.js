// Pase hacia adelante del modelo de palabras que exporta lsm.palabras.exportar: las
// GRU de src/redneuronal/recurrente.py y la cabeza lineal de modelos.py, con las
// mismas ecuaciones (ver los docstrings en Python).

import { conGeometria } from "./secuencias.js";

function matVec(M, v) {
  return M.map((fila) => fila.reduce((s, w, j) => s + w * v[j], 0));
}

const sigma = (x) => 0.5 * (1 + Math.tanh(0.5 * x));

export function softmax(z) {
  const max = Math.max(...z);
  const e = z.map((v) => Math.exp(v - max));
  const suma = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / suma);
}

/** Estados h_1..h_T de una GRU (sin la capa de salida) sobre filas ya listas para la red. */
function estadosGRU(p, { media, desv }, x) {
  const n = p.U_z.length;
  let h = new Array(n).fill(0);
  const estados = [];
  for (const fila of x) {
    const xt = fila.map((v, j) => (v - media[j]) / desv[j]);
    const pre = (g) => matVec(p[`W_${g}`], xt).map((v, i) => v + p[`b_${g}`][i]);
    const uz = matVec(p.U_z, h);
    const ur = matVec(p.U_r, h);
    const z = pre("z").map((v, i) => sigma(v + uz[i]));
    const r = pre("r").map((v, i) => sigma(v + ur[i]));
    const uh = matVec(p.U_h, h.map((v, i) => r[i] * v));
    const c = pre("h").map((v, i) => Math.tanh(v + uh[i]));
    h = h.map((v, i) => (1 - z[i]) * v + z[i] * c[i]);
    estados.push(h);
  }
  return estados;
}

/** Media, desviación, mínimo, máximo y medias por tramos de cada columna (resumen_temporal en modelos.py). */
export function resumenTemporal(x, tramos = []) {
  const T = x.length;
  const columna = (j, a = 0, b = T) => x.slice(a, b).map((fila) => fila[j]);
  const media = (v) => v.reduce((s, a) => s + a, 0) / v.length;
  const columnas = x[0].map((_, j) => columna(j));
  const partes = [
    columnas.map(media),
    columnas.map((v) => { const m = media(v); return Math.sqrt(media(v.map((a) => (a - m) ** 2))); }),
    columnas.map((v) => Math.min(...v)),
    columnas.map((v) => Math.max(...v)),
  ];
  for (const m of tramos) {
    // Mismos cortes que np.linspace(0, T, m + 1).astype(int).
    const cortes = Array.from({ length: m + 1 }, (_, k) => (k === m ? T : Math.floor(k * (T / m))));
    for (let k = 0; k < m; k++) partes.push(columnas.map((_, j) => media(columna(j, cortes[k], cortes[k + 1]))));
  }
  return partes.flat();
}

/**
 * modelo (palabras.json, ver docs/FORMATOS.md): un ensamble de GRU (`grus`) y, si
 * hay, una cabeza lineal sobre el resumen temporal (`lineal`), con una sola capa de
 * salida params = { V, c } sobre sus resúmenes puestos uno tras otro.
 * x: T filas de D números (features crudas de secuencias.js, sin estandarizar).
 * Devuelve { probabilidades, estados, resumen }: estados h_1..h_T de la primera GRU
 * (para dibujar la red) y resumen, la entrada de la capa de salida (para adaptarla).
 */
export function adelanteGRU(modelo, x) {
  const xGeometria = conGeometria(x);
  const resumen = [];
  let estadosDibujo = null;
  for (const gru of modelo.grus) {
    const entrada = gru.geometria ? xGeometria : x;
    const estados = estadosGRU(gru.params, gru.estandar, gru.invertir ? [...entrada].reverse() : entrada);
    estadosDibujo ??= estados;
    const h = estados[estados.length - 1];
    resumen.push(...h, ...h.map((_, i) => estados.reduce((s, e) => s + e[i], 0) / estados.length));
  }
  if (modelo.lineal) {
    const { geometria, tramos, estandar } = modelo.lineal;
    const F = resumenTemporal(geometria ? xGeometria : x, tramos);
    resumen.push(...F.map((v, j) => (v - estandar.media[j]) / estandar.desv[j]));
  }
  // La temperatura τ (calibrada en el experimento P5) solo suaviza la confianza
  // que se muestra; no cambia cuál glosa gana.
  const p = modelo.params;
  return { probabilidades: salida(p.V, p.c, resumen, modelo.temperatura ?? 1), estados: estadosDibujo, resumen };
}

/** ŷ = softmax((V resumen + c) / τ). */
export function salida(V, c, resumen, tau = 1) {
  return softmax(matVec(V, resumen).map((v, k) => (v + c[k]) / tau));
}

/** Las k glosas más probables: [{ glosa, probabilidad }]. */
export function mejoresGlosas(modelo, probabilidades, k = 3) {
  return probabilidades
    .map((p, i) => ({ glosa: modelo.glosas[i], probabilidad: p }))
    .sort((a, b) => b.probabilidad - a.probabilidad)
    .slice(0, k);
}
