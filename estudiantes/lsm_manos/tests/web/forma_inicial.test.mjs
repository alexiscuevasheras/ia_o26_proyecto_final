// N18, ronda 5 · Lo que la integrante pidió en la revisión de la ronda 4, con clips sintéticos (tests/web/clips_ronda5.mjs) y el avatar
// real (avatar.js sin navegador):
//   - la forma de los dedos se queda como empieza: un intento (abre, cierra, vuelve a abrir, como el índice de TÍA) y un cambio a
//     media seña que no se queda (FEO) se quitan, aunque todos sus cuadros salgan bien vistos (la forma estable de la ronda 4 no los
//     tocaba); un cambio que se queda hasta el final (algo femenino), una forma que dura claramente, la mano que todavía se forma y
//     un clip que empieza con la mano relajada quedan como en la ronda 4;
//   - la mano no se voltea por una racha de lecturas malas de la palma (METRO), y sus vecinas no se contaminan al suavizar;
//   - con lo nuevo apagado, el avatar dibuja exactamente como el de la ronda 4 (su huella guardada); las letras y la tabla para
//     señalar no cambian.
// Las de lo nuevo revisan también que con lo de la ronda 4 (la opción apagada) fallan: así se ve que prueban lo nuevo.
// Con LSM_ANIMACIONES=<animaciones.json> corren también las de datos de verdad.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { angulosDeMano, marcoMano, norma, restar } from "../../web/cinematica.js";
import { cargarAvatar, dibujarLinea } from "../../herramientas/avatar_sin_navegador.mjs";
import { huellaRonda4, NUEVO_RONDA5 } from "../../herramientas/huella_ronda4.mjs";
import { cambioSostenido, dobladoDeDedos, idaYVuelta, vaYRegresa } from "../../herramientas/medir_forma.mjs";
import { anguloEntreMarcos } from "../../herramientas/mano_medidas.mjs";
import { L_FORMA, PUNO, clipDeFormas, datosCon, medio3, medioDe, metro } from "./clips_ronda4.mjs";
import {
  CLIPS_HUELLA_R5, INDICE, INDICE_A_MEDIAS, cambioQueNoSeQueda, cercaDeRelajada, cambioQueSeQueda, empiezaRelajada, formaClara, formandose, garraPunoGarra,
  intento, metroCorta, metroRacha,
} from "./clips_ronda5.mjs";

const RAIZ = process.env.AVATAR_RAIZ ?? new URL("../..", import.meta.url).pathname;
const RUTA_REAL = process.env.LSM_ANIMACIONES;
const A = await cargarAvatar(RAIZ);
const G = 180 / Math.PI;

/** Corre `f` con OPCIONES_MANO cambiadas (y las deja como estaban). */
function conOpciones(cambios, f) {
  const guardado = { ...A.L.OPCIONES_MANO };
  Object.assign(A.L.OPCIONES_MANO, cambios);
  try { return f(); } finally { Object.assign(A.L.OPCIONES_MANO, guardado); }
}
const RONDA4 = Object.fromEntries(NUEVO_RONDA5.mano.map((k) => [k, false]));
const enRonda4 = (f) => conOpciones(RONDA4, f);

// ---------- La forma que se queda como empieza ----------

const planear = (formas, opciones = {}) => { const clip = clipDeFormas(formas); A.L.planearDedos(clip, { fps: 15, ...opciones }); return clip; };
/** Lo doblado del índice (nudillo + medio + punta, grados) planeado en cada cuadro de la mano derecha. */
const indice3 = (clip, campo = "dedos") => clip.map((c) => G * (c[campo][1].angulos[5][0] + c[campo][1].angulos[5][2] + c[campo][1].angulos[5][3]));
const indiceDe = (mano) => { const a = angulosDeMano(mano, true).angulos[5]; return G * (a[0] + a[2] + a[3]); };
/** Los dedos planeados (índice y medio) ahora y en la ronda 4. */
const dosVersiones = (formas) => {
  const [ahora, antes] = [planear(formas), enRonda4(() => planear(formas))];
  return { ahora: { indice: indice3(ahora), medio: medio3(ahora) }, antes: { indice: indice3(antes), medio: medio3(antes) } };
};

test("forma que se queda: un intento que abre, cierra y vuelve a abrir el índice (TÍA, bien visto) se quita", () => {
  const { ahora, antes } = dosVersiones(intento());
  const puno = indiceDe(PUNO);
  // (los cuadros del índice a medias: 7–9 y 18–20)
  const abiertos = [7, 8, 9, 18, 19, 20];
  const peor = Math.min(...abiertos.map((f) => ahora.indice[f]));
  assert.ok(peor >= puno - 30, `el índice se estira hasta ${peor.toFixed(0)}° (en el puño: ${puno.toFixed(0)}°)`);
  // (la ronda 4 lo dejaba: no hay cuadros poco confiables y la forma se repite, «es de la seña»)
  const antesPeor = Math.min(...abiertos.map((f) => antes.indice[f]));
  assert.ok(antesPeor < puno - 100, `con la ronda 4 el índice llega a ${antesPeor.toFixed(0)}°`);
  // (fuera de los dos intentos, lo de la ronda 4 tal cual)
  for (const f of [0, 1, 2, 3, 4, 13, 14, 24, 25, 26, 27]) assert.equal(ahora.indice[f], antes.indice[f], `cuadro ${f}`);
});

test("forma que se queda: un cambio a media seña que no se queda (FEO: 0.6 s abierta, bien vista, entre dos tramos de L) se quita", () => {
  const { ahora, antes } = dosVersiones(cambioQueNoSeQueda());
  const enL = medioDe(L_FORMA);
  const abiertos = Array.from({ length: 9 }, (_, k) => 7 + k);
  const peor = Math.min(...abiertos.map((f) => ahora.medio[f]));
  assert.ok(peor >= enL - 30, `el medio se estira hasta ${peor.toFixed(0)}° (en la L: ${enL.toFixed(0)}°)`);
  const antesPeor = Math.min(...abiertos.map((f) => antes.medio[f]));
  assert.ok(antesPeor < enL - 150, `con la ronda 4 el medio llega a ${antesPeor.toFixed(0)}°`);
});

test("forma que se queda: un cambio real que se queda hasta el final (algo femenino) se respeta, idéntico a la ronda 4", () => {
  const { ahora, antes } = dosVersiones(cambioQueSeQueda());
  assert.deepEqual(ahora, antes);
  const estirado = indiceDe(INDICE);
  for (let f = 20; f < 31; f++) assert.ok(Math.abs(ahora.indice[f] - estirado) <= 10, `cuadro ${f}: el índice en ${ahora.indice[f].toFixed(0)}° (estirado: ${estirado.toFixed(0)}°)`);
});

test("forma que se queda: una forma que dura claramente, la mano que todavía se forma y un clip que empieza relajado quedan como en la ronda 4", () => {
  // (0.8 s abierta entre dos tramos de L: FORMA_INICIAL.claro es 0.7 s)
  const clara = dosVersiones(formaClara());
  assert.deepEqual(clara.ahora, clara.antes, "la forma clara");
  // (casi relajada al empezar y el puño 0.4 s: la del inicio todavía se estaba formando, como en MECANICO)
  const forma = dosVersiones(formandose());
  assert.deepEqual(forma.ahora, forma.antes, "la mano que se forma");
  // (empieza con la mano relajada: no hay forma del inicio que se lea bien)
  const relajada = dosVersiones(empiezaRelajada());
  assert.deepEqual(relajada.ahora, relajada.antes, "empieza relajada");
});

test("forma que se queda: la mano que termina de formarse (garra → puño → garra, como MECANICO) y una mano que no se ve al empezar quedan como en la ronda 4", () => {
  // (la garra está lejos de la mano relajada y el puño más: el puño es la mano que termina de formarse, no un intento)
  const garra = dosVersiones(garraPunoGarra());
  assert.deepEqual(garra.ahora, garra.antes, "garra → puño → garra");
  const puno = medioDe(PUNO);
  for (const f of [8, 9, 10, 11]) assert.ok(Math.abs(garra.ahora.medio[f] - puno) <= 15, `cuadro ${f}: el medio en ${garra.ahora.medio[f].toFixed(0)}° (puño: ${puno.toFixed(0)}°)`);
  // (la mano no se ve los primeros 0.33 s: la forma del inicio no se leyó al empezar, FORMA_INICIAL.arranque)
  const formas = [...Array(5).fill(PUNO), ...intento()];
  const vistos = [formas.map(() => true), formas.map((_, f) => f >= 5)];
  const [ahora, antes] = [indice3(planear(formas, { vistos })), indice3(enRonda4(() => planear(formas, { vistos })))];
  assert.deepEqual(ahora, antes, "sin verse al empezar");
  // (la forma del inicio cerca de la mano relajada, a menos de FORMA_INICIAL.margen: puede ser la mano todavía formándose; la mano
  // relajada a media seña se queda, como en la ronda 4)
  const cerca = dosVersiones(cercaDeRelajada());
  assert.deepEqual(cerca.ahora, cerca.antes, "cerca de la relajada");
  assert.ok(Math.min(...ahora.slice(12, 15)) <= indiceDe(INDICE_A_MEDIAS) + 20, "el intento se queda, como en la ronda 4");
});

test("forma que se queda: con FORMA_INICIAL.claro menor que el cambio, el cambio se queda (el umbral decide)", () => {
  const guardado = A.L.FORMA_INICIAL.claro;
  A.L.FORMA_INICIAL.claro = 0.5;
  try {
    const { ahora, antes } = dosVersiones(cambioQueNoSeQueda());
    assert.deepEqual(ahora, antes);
  } finally { A.L.FORMA_INICIAL.claro = guardado; }
});

test("forma que se queda: la regla del cuerpo resuelve con los dedos de la ronda 3, y la tabla para señalar no se toca", () => {
  const formas = cambioQueNoSeQueda();
  const clip = planear(formas, { regla: true });
  const sinForma = conOpciones({ formaEstable: false, formaInicial: false }, () => planear(formas));
  assert.deepEqual(medio3(clip, "dedosRegla"), medio3(sinForma));
  assert.equal(clip[0].dedosRegla[0], null, "la mano izquierda no cambió: su dedosRegla es null");
  // (en la mano que corrige la tabla no se usa: ahí la forma la deja la tabla)
  const fijos = [[], formas.map((_, f) => f === 2)];
  assert.deepEqual(medio3(planear(formas, { fijos })), medio3(enRonda4(() => planear(formas, { fijos }))));
});

// ---------- El avatar entero ----------

/** Lo dibujado a 60 cuadros/s en los cuadros del clip: el marco de cada mano y lo doblado de sus dedos. */
function dibujar(datos, tokens) {
  const avatar = A.M.crear(datos);
  avatar.fijarVisible(avatar.reposo.pose);
  const salida = [];
  dibujarLinea(A.M, avatar.esqueleto, avatar.construirLinea(tokens), ({ indice, en, brazos }) => {
    salida.push({ indice, en, marcos: brazos.map((b) => (b.mano ? marcoMano(b.mano.puntos) : null)), dedos: brazos.map((b) => (b.mano ? dobladoDeDedos(b.mano.puntos) : null)), brazos });
  }, { fps: 60 });
  return salida;
}
const delClip = (cs) => cs.filter((c) => c.indice === 1);

test("en el avatar: la mano dibujada de TÍA ya no estira el índice a media seña", () => {
  const datos = datosCon({ INTENTO: CLIPS_HUELLA_R5().INTENTO });
  const indices = (cs) => delClip(cs).map((c) => c.dedos[1][1]);
  const ahora = indices(dibujar(datos, [{ tipo: "glosa", glosa: "INTENTO" }]));
  const antes = indices(enRonda4(() => dibujar(datos, [{ tipo: "glosa", glosa: "INTENTO" }])));
  const rango = (xs) => Math.max(...xs) - Math.min(...xs);
  assert.ok(rango(ahora) <= 40, `el índice dibujado va y viene ${rango(ahora).toFixed(0)}°`);
  assert.ok(rango(antes) > 120, `con la ronda 4: ${rango(antes).toFixed(0)}°`);
});

test("sin voltear la mano: una racha de lecturas malas de la palma (METRO) no voltea la dibujada; tampoco la que va y regresa", () => {
  const volteo = (clip) => idaYVuelta(delClip(dibujar(datosCon({ METRO: clip }), [{ tipo: "glosa", glosa: "METRO" }])).map((c) => c.marcos[1]), 24).max;
  const ahora = volteo(metroRacha());
  assert.ok(ahora <= 30, `la mano gira ${ahora}° de ida y vuelta en 0.4 s`);
  // (la ronda 4, con la opción apagada, la seguía; y con la opción prendida de la ronda 4 la racha no se veía: solo «va y regresa»)
  const antes = enRonda4(() => volteo(metroRacha()));
  assert.ok(antes > ahora + 60, `con la ronda 4: ${antes}° (ahora ${ahora}°)`);
  assert.ok(volteo(metro()) <= 10, "la que va y regresa");
});

test("sin voltear la mano: con una racha solo gira la mano (el brazo queda idéntico a la ronda 4), y una racha corta no se toca", () => {
  // (la regla del cuerpo resuelve con la mano de la ronda 4; la mano se orienta otra vez al final, solo junto a la racha)
  const datos = datosCon({ METRO: metroRacha() });
  const tokens = [{ tipo: "glosa", glosa: "METRO" }];
  const [ahora, antes] = [dibujar(datos, tokens), enRonda4(() => dibujar(datos, tokens))];
  let [brazo, giro, lejos] = [0, 0, 0];
  const k = Math.max(1, Math.round(A.L.COHERENCIA.rampa * 15));
  ahora.forEach((c, j) => c.brazos.forEach((b, i) => {
    const o = antes[j].brazos[i];
    brazo = Math.max(brazo, norma(restar(b.muneca, o.muneca)), norma(restar(b.codo, o.codo)));
    if (!c.marcos[i] || !antes[j].marcos[i]) return;
    const d = anguloEntreMarcos(c.marcos[i], antes[j].marcos[i]);
    giro = Math.max(giro, d);
    // (la racha va del cuadro 11 al 16: lejos de ella, en el clip, la mano es la de la ronda 4)
    if (c.indice === 1 && (c.en * 15 < 11 - k - 1 || c.en * 15 > 16 + k + 1)) lejos = Math.max(lejos, d);
  }));
  assert.equal(brazo, 0, `la muñeca o el codo cambian ${(1000 * brazo).toFixed(2)} mm`);
  assert.ok(giro > 10, `la mano casi no cambia (${giro.toFixed(0)}°): no se arregló la racha`);
  assert.ok(lejos < 0.01, `lejos de la racha la mano cambia ${lejos.toFixed(3)}°`);
  // (dos cuadros de saltos: puede ser un giro rápido de la seña, como AYUDAR al subir el puño; queda como en la ronda 4)
  const corta = datosCon({ METRO: metroCorta() });
  const huella = (cs) => JSON.stringify(cs.map((c) => c.brazos.map((b) => [b.muneca, b.codo, b.mano?.puntos ?? null])));
  assert.equal(huella(dibujar(corta, tokens)), huella(enRonda4(() => dibujar(corta, tokens))));
  assert.deepEqual(A.L.rachasDeSaltos(metroCorta().map((c) => c.manos[1]), 15), []);
  assert.deepEqual(A.L.rachasDeSaltos(metroRacha().map((c) => c.manos[1]), 15), [{ desde: 11, hasta: 16 }]);
});

test("sin voltear la mano: un giro rápido de la seña (un salto y sigue) no se toca", () => {
  // (la mano gira 75° en un cuadro y se queda así: más de COHERENCIA.salto, pero sin racha; en metroRacha el cuadro 11 es el primero
  // de la racha)
  const racha = metroRacha();
  const clip = racha.map((_, f) => (f < 11 ? racha[0] : racha[11]));
  const confianza = A.L.coherenciaDeOrientacion(clip.map((c) => c.manos[1]), 15);
  assert.ok(Math.min(...confianza) > 0.99, `la confianza baja a ${Math.min(...confianza).toFixed(2)}`);
});

test("las letras del deletreo se dibujan igual", () => {
  const datos = datosCon({ METRO: metroRacha() });
  const tokens = [{ tipo: "deletreo", letras: ["A", "B", "D"] }];
  const r = (v) => v.map((x) => Math.round(x * 1e6));
  const huella = (cs) => createHash("sha256").update(JSON.stringify(cs.map((c) => c.brazos.map((b) => [r(b.codo), r(b.muneca), b.mano ? b.mano.puntos.map(r) : null])))).digest("hex");
  assert.equal(huella(dibujar(datos, tokens)), huella(enRonda4(() => dibujar(datos, tokens))));
});

test("con lo nuevo de la ronda 5 apagado, el avatar dibuja exactamente como el de la ronda 4 (su huella guardada); con lo nuevo, no", async () => {
  // (tests/web/fixtures/huella_ronda4.json: herramientas/huella_ronda4.mjs con una copia de web/ de 36131f5)
  const guardada = JSON.parse(readFileSync(new URL("./fixtures/huella_ronda4.json", import.meta.url), "utf8"));
  assert.deepEqual(await huellaRonda4(RAIZ), guardada);
  // (y lo nuevo sí cambia el intento, el cambio que no se queda y la racha; lo femenino queda igual)
  const clips = CLIPS_HUELLA_R5();
  for (const [g, clip] of Object.entries(clips)) {
    const avatar = A.M.crear(datosCon({ [g]: clip }));
    avatar.fijarVisible(avatar.reposo.pose);
    const r = (v) => v.map((x) => Math.round(x * 1e6));
    const valores = [];
    dibujarLinea(A.M, avatar.esqueleto, avatar.construirLinea([{ tipo: "glosa", glosa: g }]), ({ brazos }) => valores.push(brazos.map((b) => [r(b.codo), r(b.muneca), b.mano ? b.mano.puntos.map(r) : null])), { fps: 60 });
    const igual = createHash("sha256").update(JSON.stringify(valores)).digest("hex") === guardada[g].huella;
    assert.equal(igual, g === "FEMENINO", `${g}: ${igual ? "igual" : "distinto"} que en la ronda 4`);
  }
});

// ---------- Con los datos de verdad ----------

const conDatos = { skip: !(RUTA_REAL && existsSync(RUTA_REAL)) && "sin LSM_ANIMACIONES" };

/** Por brazo, en los cuadros del clip: lo doblado de los dedos dibujados y su orientación. */
function trazoDe(datos, g) {
  const cs = delClip(dibujar(datos, [{ tipo: "glosa", glosa: g }]));
  return [0, 1].map((i) => ({ dedos: cs.filter((_, k) => k % 4 === 0).map((c) => c.dedos[i]), marcos: cs.map((c) => c.marcos[i]) }));
}

test("con los datos de verdad: FEO y TÍA del canal ya no cambian los dedos a media seña; lo femenino que se queda hasta el final, sí", conDatos, () => {
  const datos = JSON.parse(readFileSync(RUTA_REAL, "utf8"));
  const malas = [];
  const delCanal = (g) => datos.glosas[g]?.origen?.startsWith("canal-");
  if (delCanal("FEO")) {
    const [, der] = trazoDe(datos, "FEO");
    const r = vaYRegresa(der.dedos, 18);
    if (r.veces) malas.push(`FEO der: la forma va y regresa ${r.veces} vez(es), ${r.max}°`);
  }
  if (delCanal("TIA")) {
    const [izq, der] = trazoDe(datos, "TIA");
    const indice = izq.dedos.filter(Boolean).map((d) => d[1]);
    if (Math.min(...indice.slice(0, 20)) < 120) malas.push(`TIA izq: el índice se estira hasta ${Math.min(...indice.slice(0, 20)).toFixed(0)}°`);
    if (!(cambioSostenido(der.dedos) > 60)) malas.push(`TIA der: lo femenino no se queda (${cambioSostenido(der.dedos)}°)`);
  }
  // (las demás femeninas: si en la ronda 4 cambiaban de forma del principio al final, ahora también)
  for (const g of ["HERMANA", "PRIMA", "SOBRINA", "NOVIA", "ABUELA", "ESPOSA"].filter((x) => datos.glosas[x])) {
    const ahora = trazoDe(datos, g);
    const antes = enRonda4(() => trazoDe(datos, g));
    for (const i of [0, 1]) if (cambioSostenido(antes[i].dedos) > 60 && !(cambioSostenido(ahora[i].dedos) > 60)) malas.push(`${g} ${i ? "der" : "izq"}`);
  }
  assert.deepEqual(malas, []);
});

test("con los datos de verdad: la mano derecha de METRO ya no se voltea", conDatos, () => {
  const datos = JSON.parse(readFileSync(RUTA_REAL, "utf8"));
  // (el METRO del canal, el que revisó la integrante; el de la publicada es otro clip, sin racha de saltos)
  if (!datos.glosas.METRO?.origen?.startsWith("canal-")) return;
  const [, der] = trazoDe(datos, "METRO");
  const v = idaYVuelta(der.marcos, 24);
  assert.ok(v.max <= 60, `la mano derecha gira ${v.max}° de ida y vuelta en 0.4 s`);
});

test("con los datos de verdad, lo aprobado casi no cambia respecto a la ronda 4 (brazo y dedos) y el deletreo es idéntico", conDatos, () => {
  const datos = JSON.parse(readFileSync(RUTA_REAL, "utf8"));
  const trazar = (tokens) => {
    const avatar = A.M.crear(datos);
    avatar.fijarVisible(avatar.reposo.pose);
    const salida = [];
    dibujarLinea(A.M, avatar.esqueleto, avatar.construirLinea(tokens), ({ brazos }) => salida.push(brazos.map((b) => [b.muneca, b.codo, b.mano?.puntos ?? null])), { fps: 60 });
    return salida;
  };
  const diferencia = (tokens) => {
    const [a, b] = [trazar(tokens), enRonda4(() => trazar(tokens))];
    let [brazo, mano] = [0, 0];
    a.forEach((par, k) => par.forEach(([w, c, pts], i) => {
      const [w2, c2, pts2] = b[k][i];
      brazo = Math.max(brazo, norma(restar(w, w2)), norma(restar(c, c2)));
      if (pts && pts2) pts.forEach((q, j) => { mano = Math.max(mano, norma(restar(restar(q, w), restar(pts2[j], w2)))); });
    }));
    return { brazo, mano };
  };
  // (lo más que se apartan de la ronda 4 la muñeca o el codo, y la mano respecto a su muñeca: medido con comparar_dibujo.mjs, 0 mm
  // en las dos animaciones; ver NOTAS_ESTUDIO, N18, Parte 7)
  const TOPES = Object.fromEntries(["BRAZO", "CABEZA", "AÑO", "GUANTE", "AYUDAR", "POR-FAVOR", "ABRAZAR", "ACTOR", "CARPINTERO"].map((g) => [g, [0.001, 0.001]]));
  const malas = [];
  for (const [g, [tBrazo, tMano]] of Object.entries(TOPES)) {
    if (!datos.glosas[g]) continue;
    const d = diferencia([{ tipo: "glosa", glosa: g }]);
    if (d.brazo > tBrazo) malas.push(`${g}: el brazo ${(1000 * d.brazo).toFixed(1)} mm (tope ${1000 * tBrazo})`);
    if (d.mano > tMano) malas.push(`${g}: la mano ${(1000 * d.mano).toFixed(1)} mm (tope ${1000 * tMano})`);
  }
  const letras = ["H", "O", "L", "A"].filter((l) => datos.letras?.[l]);
  if (letras.length === 4) {
    const d = diferencia([{ tipo: "deletreo", letras }]);
    if (d.brazo > 0 || d.mano > 0) malas.push(`HOLA: ${(1000 * d.brazo).toFixed(1)} / ${(1000 * d.mano).toFixed(1)} mm`);
  }
  assert.deepEqual(malas, []);
});
