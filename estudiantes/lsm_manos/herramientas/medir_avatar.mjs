// N12: mide el avatar tal como lo dibuja el navegador, sin navegador. Extrae las funciones reales
// de web/avatar.js (de la carpeta que se le pase, así se pueden comparar dos versiones) y las corre
// con stubs de three.js a 60 cuadros por segundo, con la línea de tiempo de la página:
// reposo -(TRANSICION)-> clip -(A_REPOSO)-> reposo. Por glosa y brazo mide la velocidad de giro de
// la mano dibujada (°/s y segundos a más de 450 °/s), la velocidad del codo y de la muñeca, y la
// fracción de cuadros en que hubo que limitar la muñeca porque los datos la doblaban más de 70°
// (la «mano caída»; se mide antes de limitarla, en todas las fases de la línea de tiempo).
//
// Uso (desde estudiantes/lsm_manos):
//   node herramientas/medir_avatar.mjs . modelos/animaciones.json salida.json [GLOSA ...]
//   (la primera ruta es la carpeta lsm_manos cuyo web/ se mide; las glosas listadas se vuelcan cuadro a cuadro)
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const [raiz, rutaDatos, rutaSalida, ...volcar] = process.argv.slice(2);
const C = await import(pathToFileURL(`${raiz}/web/cinematica.js`));
const SRC = readFileSync(`${raiz}/web/avatar.js`, "utf8");
// Las que no existen en todas las versiones de avatar.js (para poder medir main) son opcionales.
// mezclarManos es función en main y constante (= mezclarMano) desde N12: se busca de las dos formas.
const OPCIONALES = new Set(["promedioMovilManos", "RADIO_ANTEBRAZO", "mezclarManos"]);
function extraer(nombre) {
  const i = SRC.indexOf(`\nfunction ${nombre}(`);
  if (i < 0) {
    if (OPCIONALES.has(nombre)) return "";
    throw new Error(`no encontré la función ${nombre} en avatar.js`);
  }
  let j = SRC.indexOf("{", SRC.indexOf(")", i)), prof = 0;
  for (let k = j; k < SRC.length; k++) {
    if (SRC[k] === "{") prof++;
    else if (SRC[k] === "}" && --prof === 0) return SRC.slice(i, k + 1);
  }
}
function constante(n) {
  const m = SRC.match(new RegExp(`\\nconst ${n} = [^;]*;`));
  if (!m && !OPCIONALES.has(n)) throw new Error(`no encontré la constante ${n} en avatar.js`);
  return m ? m[0] : "";
}
const FUNCS = ["mediana", "mezclarManos", "mezclarPoses", "copiarPose", "orientarMano", "crearEsqueleto", "crearReposo", "rellenarManos",
  "promedioMovil", "promedioMovilManos", "suavizar", "prepararClip", "actualizarCabeza", "actualizarCuerpo"];
const CONSTS = ["PALMA_AVATAR", "RADIO_ANTEBRAZO", "TRANSICION", "A_REPOSO", "POLO_CODO", "TORSO_CODO", "PESOS", "suave", "FINO", "mezclarManos"];
const envueltas = ["limitarMuneca"];
const nombresC = Object.keys(C).filter((k) => !envueltas.includes(k));
const REG = {};
const cuerpo = `
const { ${nombresC.join(", ")} } = C;
const limitarMuneca = (mano, codo, muneca) => {
  const d = Math.acos(Math.max(-1, Math.min(1, punto(unitario(restar(muneca, codo)), unitario(restar(mano.puntos[9], mano.puntos[0]))))));
  REG.doblez.push(d); return C.limitarMuneca(mano, codo, muneca);
};
const colocarSegmento = (m, a, b) => { if (m.__antebrazo !== undefined) REG.ab[m.__antebrazo] = [a, b]; };
const colocarEsfera = () => {}; const orientarObjeto = () => {};
const actualizarMano = (m, anatomica) => { m.ultima = anatomica; };
${CONSTS.map(constante).join("\n")}
${FUNCS.map(extraer).join("\n")}
return { mediana, mezclarPoses, crearEsqueleto, crearReposo, prepararClip, actualizarCuerpo, PALMA_AVATAR, TRANSICION, A_REPOSO, suave };`;
const M = new Function("C", "REG", cuerpo)(C, REG);
const datos = JSON.parse(readFileSync(rutaDatos, "utf8"));
const esq = M.crearEsqueleto(datos);
const relajada = C.manoRelajada(M.PALMA_AVATAR);
const reposo = M.crearReposo(datos, esq, relajada).pose;
const fps = datos.fps, DT = 1 / 60, G = 180 / Math.PI;
const ang = (A, B) => G * Math.acos(Math.min(1, Math.max(-1, (C.punto(A[0], B[0]) + C.punto(A[1], B[1]) + C.punto(A[2], B[2]) - 1) / 2)));
function partesStub() {
  const o = () => ({ position: { set() {}, copy() {} }, scale: { set() {}, copy() {}, setScalar() {} }, quaternion: { copy() {} } });
  const pos = [0, 0, 0];
  const cabeza = { position: { set: (...v) => pos.splice(0, 3, ...v), toArray: () => [...pos], copy() {} }, scale: { setScalar() {} }, quaternion: { copy() {} } };
  const brazos = [0, 1].map((i) => ({ hombro: o(), brazo: o(), codo: o(), antebrazo: { ...o(), __antebrazo: i }, muneca: o(), puno: o() }));
  return new Proxy({ cabeza, cuello: o(), torso: o(), pantalon: o(), brazos, manos: [{}, {}], alfasCodo: [null, null], empujesCapsula: [null, null] },
    { get: (t, k) => (k in t ? t[k] : (t[k] = o())) });
}
const salida = {}; const series = {};
for (const [glosa, g] of Object.entries(datos.glosas)) {
  const clip = M.prepararClip(g, esq, relajada);
  const dur = Math.max(clip.length - 1, 1) / fps;
  const poseDeClip = (t) => { const f = Math.min(t * fps, clip.length - 1); const i = Math.floor(f); return M.mezclarPoses(clip[i], clip[Math.min(i + 1, clip.length - 1)], f - i); };
  const segs = [{ dur: M.TRANSICION, pose: (t) => M.mezclarPoses(reposo, clip[0], M.suave(t / M.TRANSICION)), fase: 0 },
    { dur, pose: poseDeClip, fase: 1 }, { dur: M.A_REPOSO, pose: (t) => M.mezclarPoses(clip.at(-1), reposo, M.suave(t / M.A_REPOSO)), fase: 2 }];
  const total = segs.reduce((s, x) => s + x.dur, 0);
  const partes = partesStub();
  const reg = [[], []];
  for (let t = 0; t <= total + 1e-9; t += DT) {
    let tt = t, s = segs[0];
    for (s of segs) { if (tt <= s.dur) break; tt -= s.dur; }
    REG.doblez = []; REG.ab = [null, null];
    M.actualizarCuerpo(partes, s.pose(Math.min(tt, s.dur)), esq);
    [0, 1].forEach((i) => {
      const mano = partes.manos[i].ultima;
      reg[i].push({ fase: s.fase, codo: REG.ab[i][0], muneca: REG.ab[i][1], M: mano ? C.marcoMano(mano.puntos) : null });
    });
    // el orden de REG.doblez es el de los brazos con mano; se guarda aparte por si hace falta
    reg.dob = reg.dob ?? []; reg.dob.push(REG.doblez.map((d) => d * G));
  }
  const m = {};
  [0, 1].forEach((i) => {
    const r = reg[i];
    const ks = r.map((_, k) => k).filter((k) => k > 0 && r[k].fase === 1);
    const rot = (k) => (r[k].M && r[k - 1].M ? ang(r[k - 1].M, r[k].M) / DT : 0);
    const v = (k, c) => C.norma(C.restar(r[k][c], r[k - 1][c])) / DT;
    const rv = ks.map(rot);
    m[i ? "der" : "izq"] = {
      rot_vel_max: Math.max(0, ...rv), seg_rot_450: rv.filter((x) => x > 450).length * DT,
      codo_vel_max: Math.max(0, ...ks.map((k) => v(k, "codo"))), muneca_vel_max: Math.max(0, ...ks.map((k) => v(k, "muneca"))),
    };
  });
  const dobs = reg.dob.flat();
  m.frac_doblez70 = dobs.length ? dobs.filter((d) => d > 70).length / dobs.length : 0;
  salida[glosa] = m;
  if (volcar.includes(glosa)) series[glosa] = reg[1].map((x, k) => ({ k, fase: x.fase,
    rot: k && x.M && reg[1][k - 1].M ? +ang(reg[1][k - 1].M, x.M).toFixed(1) : 0,
    codo_v: k ? +(C.norma(C.restar(x.codo, reg[1][k - 1].codo)) / DT).toFixed(2) : 0 }));
}
const v = Object.values(salida);
const brazos = v.flatMap((x) => [x.izq, x.der]);
const q = (arr, p) => { const o = [...arr].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.floor(p * o.length))]; };
const resumen = {
  glosas: v.length,
  frac_doblez70_media: v.reduce((s, x) => s + x.frac_doblez70, 0) / v.length,
  glosas_con_doblez70_mas_10pct: v.filter((x) => x.frac_doblez70 > 0.1).length,
  seg_rot_450_total: brazos.reduce((s, b) => s + b.seg_rot_450, 0),
  rot_vel_max_p50: q(brazos.map((b) => b.rot_vel_max), 0.5), rot_vel_max_p95: q(brazos.map((b) => b.rot_vel_max), 0.95),
  brazos_codo_mas_3ms: brazos.filter((b) => b.codo_vel_max > 3).length,
  codo_vel_max_p95: q(brazos.map((b) => b.codo_vel_max), 0.95),
  brazos_muneca_mas_3ms: brazos.filter((b) => b.muneca_vel_max > 3).length,
  brazos_muneca_mas_5ms: brazos.filter((b) => b.muneca_vel_max > 5).length,
  muneca_vel_max_p95: q(brazos.map((b) => b.muneca_vel_max), 0.95),
};
writeFileSync(rutaSalida, JSON.stringify({ resumen, glosas: salida, series }, null, 1));
console.log(JSON.stringify(resumen));
for (const g of ["HACER", "GRACIAS", "TAXI", "AYUDAR"]) if (salida[g]) console.log(g, JSON.stringify(salida[g], (k, x) => (typeof x === "number" ? +x.toFixed(2) : x)));
