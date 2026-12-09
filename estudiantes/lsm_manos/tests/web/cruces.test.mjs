// N18 · Que nada se atraviese (la regla del cuerpo) y largos de hueso fijos, con el avatar real (avatar.js sin navegador) y la
// línea de tiempo de la página (construirLinea: reposo → transición → glosa → regreso). Se mide lo
// dibujado con web/colision.js (las piezas como se dibujan, con la distancia exacta), así que mide igual
// cualquier versión del avatar: con AVATAR_RAIZ=<carpeta con web/> se prueba otra (la de antes de esta
// parte falla; ver docs/NOTAS_ESTUDIO.md, N18).
//
// Los clips sintéticos tienen brazos de largo fijo (0.28 y 0.25 m, como animaciones.py). Con los datos de
// verdad (LSM_ANIMACIONES=<animaciones.json>) se miden las glosas difíciles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { anatomizar, codoEnAlfa, marcoMano, medio, norma, restar, sumar, unitario } from "../../web/cinematica.js";
import * as K from "../../web/colision.js";
import { marcoCabeza } from "../../web/senalar.js";
import { cargarAvatar, dibujarLinea, partesStub } from "../../herramientas/avatar_sin_navegador.mjs";
import { anguloEntreMarcos } from "../../herramientas/mano_medidas.mjs";
import { ESQ, INDICES, RELAJADA, UNO, colocar, ejes } from "./sinteticos.mjs";

const RAIZ = process.env.AVATAR_RAIZ ?? new URL("../..", import.meta.url).pathname;
export { medir, datosCon, manosJuntas, manoPorElAntebrazo, cruzada }; // (para depurar)
const A = await cargarAvatar(RAIZ);
const PALMA = A.M.PALMA_AVATAR;
const [BRAZO, ANTEBRAZO] = [0.28, 0.25];
const POLO = { izq: [0.4, -1, -0.2], der: [-0.4, -1, -0.2] };
const HOMBRO = { izq: ESQ[11], der: ESQ[12] };
const REPOSO = { izq: [0.21, -0.52, 0.04], der: [-0.21, -0.52, 0.04] }; // (al alcance del brazo)

/** Un cuadro con los dos brazos de largo fijo: cada codo en su círculo, del lado de abajo y afuera. */
function cuadro(muneca, manos) {
  const cuerpo = INDICES.map((mp) => ESQ[mp] ?? null);
  const poner = (mp, v) => { cuerpo[INDICES.indexOf(mp)] = v; };
  for (const [lado, codo, mu] of [["izq", 13, 15], ["der", 14, 16]]) {
    const w = muneca[lado] ?? REPOSO[lado];
    poner(codo, codoEnAlfa({ hombro: HOMBRO[lado], muneca: w, brazo: BRAZO, antebrazo: ANTEBRAZO, polo: POLO[lado] }, 0));
    poner(mu, w);
  }
  return { cuerpo, manos: [manos.izq ?? null, manos.der ?? null] };
}
const espejoMano = (mano, w) => mano.map((q) => [-q[0], q[1], q[2]]).map((q, j, m) => sumar(w, restar(q, m[0])));

const datosCon = (glosas) => ({
  fps: 15, cuerpo_indices: INDICES,
  glosas: Object.fromEntries(Object.entries(glosas).map(([g, cuadros]) => [g, { cuadros, origen: "canal-prueba/cruces" }])),
  letras: { A: { mano: RELAJADA }, B: { mano: RELAJADA }, D: { mano: UNO } }, letras_con_movimiento: [],
});

/**
 * Dibuja una glosa con la línea de la página a `fps` y mide por cuadro: lo más hondo entre las piezas de los
 * dos brazos y contra el cuerpo, el largo dibujado del brazo y del antebrazo, y la separación entre las
 * manos y la mano y el antebrazo ajeno (para saber si siguen tocándose).
 */
function medir(datos, glosa, fps = 60) {
  const avatar = A.M.crear(datos);
  avatar.fijarVisible(avatar.reposo.pose);
  const esq = avatar.esqueleto;
  const brazos = Object.values(esq.brazos);
  const cuadros = [];
  dibujarLinea(A.M, esq, avatar.construirLinea([{ tipo: "glosa", glosa }]), ({ t, pose, indice, brazos: dib }) => {
    const p = (mp) => esq.p(pose, mp);
    const hombros = medio(p(11), p(12));
    const k = norma(restar(p(11), p(12))) / 0.36;
    const pz = brazos.map((br, i) => ({
      ...K.piezasDelBrazo({ hombro: pose.cuerpo[br.hombro], hombros, codo: dib[i].codo, muneca: dib[i].muneca, k }),
      mano: dib[i].mano ? K.piezaDeMano(dib[i].mano, i === 0, PALMA) : null,
    }));
    const fijo = K.cuerpoFijo(p, marcoCabeza(p), true);
    let entre = -Infinity;
    for (const a of ["brazo", "antebrazo", "mano"]) for (const b of ["brazo", "antebrazo", "mano"]) entre = Math.max(entre, K.profundidadPiezas(pz[0][a], pz[1][b]));
    let cuerpo = -Infinity;
    for (const i of [0, 1]) for (const a of ["brazoBajo", "antebrazo", "mano"]) for (const f of ["torso", "pantalon", "cuello", "cabeza"]) cuerpo = Math.max(cuerpo, K.profundidadEnSdf(pz[i][a], fijo[f]));
    const distancia = (A1, B1) => Math.min(...A1.prims.flatMap((P) => B1.prims.map((Q) => -K.profundidadPrimitivas(P, Q))));
    cuadros.push({
      t, indice, muneca: dib.map((b) => b.muneca), entre, cuerpo,
      antebrazo: dib.map((b) => norma(restar(b.muneca, b.codo))), brazo: dib.map((b, i) => norma(restar(b.codo, pose.cuerpo[brazos[i].hombro]))),
      manos: pz[0].mano && pz[1].mano ? distancia(pz[0].mano, pz[1].mano) : Infinity,
      manoDAntebrazoI: pz[1].mano ? distancia(pz[1].mano, pz[0].antebrazo) : Infinity,
    });
  }, { fps });
  return cuadros;
}

const mm = (v) => (1000 * v).toFixed(1);
const peor = (cuadros, campo) => Math.max(...cuadros.map((c) => c[campo]));

// Las manos frente al pecho, una encimada en la otra (como PIES o POR-FAVOR en los datos): las dos muñecas a
// 2 cm, las palmas mirándose.
const W_IZQ = [0.01, -0.22, 0.25];
const W_DER = [-0.01, -0.22, 0.25];
const manosJuntas = () => {
  const der = colocar(RELAJADA, ejes([0, 1, 0.2], [1, 0, 0]), W_DER);
  return Array.from({ length: 18 }, () => cuadro({ izq: W_IZQ, der: W_DER }, { izq: espejoMano(colocar(RELAJADA, ejes([0, 1, 0.2], [1, 0, 0]), [0, 0, 0]), W_IZQ), der }));
};

test("dos manos encimadas en los datos no se atraviesan en el clip", () => {
  // (en las transiciones de entrada y salida todavía se atraviesan unos 2–3 cm, y en el clip quedan más
  // separadas de lo que se tocaban: ver NOTAS_ESTUDIO, N18)
  const clip = medir(datosCon({ JUNTAS: manosJuntas() }), "JUNTAS").filter((c) => c.indice === 1);
  assert.ok(peor(clip, "entre") <= 0.003, `se atraviesan ${mm(peor(clip, "entre"))} mm`);
  assert.ok(peor(clip, "cuerpo") <= 0.003, `entran ${mm(peor(clip, "cuerpo"))} mm en el cuerpo`);
});

// BRAZO: el antebrazo izquierdo de lado frente al cuerpo y la mano derecha que baja por él, a la misma
// profundidad (MediaPipe la pone dentro del antebrazo).
const W_BRAZO = [-0.06, -0.2, 0.25];
const manoPorElAntebrazo = () => {
  const codoI = codoEnAlfa({ hombro: HOMBRO.izq, muneca: W_BRAZO, brazo: BRAZO, antebrazo: ANTEBRAZO, polo: POLO.izq }, 0);
  const izq = espejoMano(colocar(RELAJADA, ejes(unitario(restar(W_BRAZO, codoI)), [0, 1, 0]), [0, 0, 0]), W_BRAZO);
  return Array.from({ length: 24 }, (_, f) => {
    const sobre = sumar(medio(codoI, W_BRAZO), [0, 0.015, 0]); // encima del antebrazo, bajando hacia la muñeca
    const w = sumar(restar(sobre, [0, 0.07, 0]), escalar3(restar(W_BRAZO, codoI), (f - 12) / 40));
    return cuadro({ izq: W_BRAZO, der: w }, { izq, der: colocar(RELAJADA, ejes([0, 1, -0.3], [0, 0, -1]), w) });
  });
};
const escalar3 = (v, s) => v.map((x) => x * s);

test("una mano que baja por el otro antebrazo: en el clip, los brazos casi no entran en el cuerpo", () => {
  // Antes: 45 mm. Quedan unos 8 mm del codo en el torso: el codo solo se aparta si así no tuerce la mano más
  // allá de sus topes (y la mano y el antebrazo ajeno todavía se cruzan en este clip: ver NOTAS_ESTUDIO, N18).
  const clip = medir(datosCon({ BRAZO: manoPorElAntebrazo() }), "BRAZO").filter((c) => c.indice === 1);
  assert.ok(peor(clip, "cuerpo") <= 0.01, `entra ${mm(peor(clip, "cuerpo"))} mm en el cuerpo`);
});

// La mano derecha del otro lado, frente a la cadera izquierda, con el brazo casi estirado (como BAILAR o
// TRACTOR en los datos): el brazo cruza la panza y todavía se atraviesa (NOTAS_ESTUDIO, N18); aquí sirve para
// medir los largos en una transición larga.
const cruzada = () => {
  const w = [0.13, -0.4, 0.15]; // (al alcance del brazo)
  return Array.from({ length: 12 }, () => cuadro({ der: w }, { izq: espejoMano(colocar(RELAJADA, ejes([0, -1, 0], [-1, 0, 0]), [0, 0, 0]), REPOSO.izq), der: colocar(RELAJADA, ejes([1, 0.2, 0.3], [0, 1, 0]), w) }));
};

test("el brazo y el antebrazo miden siempre lo mismo, también en las transiciones (±2 mm)", () => {
  for (const [g, cuadros] of [["JUNTAS", manosJuntas()], ["CRUZADA", cruzada()], ["BRAZO", manoPorElAntebrazo()]]) {
    const dibujo = medir(datosCon({ [g]: cuadros }), g);
    for (const c of dibujo) {
      for (const i of [0, 1]) {
        assert.ok(Math.abs(c.antebrazo[i] - ANTEBRAZO) <= 0.002, `${g}, t=${c.t.toFixed(3)}: antebrazo de ${mm(c.antebrazo[i])} mm`);
        assert.ok(Math.abs(c.brazo[i] - BRAZO) <= 0.002, `${g}, t=${c.t.toFixed(3)}: brazo de ${mm(c.brazo[i])} mm`);
      }
    }
  }
});

test("lo que se separa no depende de los cuadros por segundo (30, 60 y 120)", () => {
  const datos = datosCon({ BRAZO: manoPorElAntebrazo() });
  const munecas = [30, 60, 120].map((fps) => new Map(medir(datos, "BRAZO", fps).map((c) => [Math.round(c.t * 120), c.muneca])));
  let max = 0;
  for (const [k, w] of munecas[0]) for (const otra of munecas.slice(1)) if (otra.has(k)) for (const i of [0, 1]) max = Math.max(max, norma(restar(w[i], otra.get(k)[i])));
  assert.ok(max < 0.002, `la muñeca cambia ${mm(max)} mm con los fps`);
});

// ---------- Sin brincos: en los bordes de cada parte de la línea, al interrumpir y con el brazo casi estirado ----------

/** Dibuja una línea a `fps`; por cuadro: la fase, el codo, la muñeca, el marco de cada mano y la corrección de la pose. */
function trazar(avatar, linea, { fps = 60, partes = partesStub() } = {}) {
  const cuadros = [];
  dibujarLinea(A.M, avatar.esqueleto, linea, ({ t, pose, indice, brazos: dib }) => {
    cuadros.push({
      t, indice, pose, brazos: dib.map((b) => ({ codo: [...b.codo], muneca: [...b.muneca], marco: b.mano ? marcoMano(b.mano.puntos) : null })),
      correcciones: [0, 1].map((m) => pose.correcciones?.[m] ?? [0, 0, 0]),
    });
  }, { fps, partes });
  return cuadros;
}

/**
 * Los brincos de una serie de cuadros dibujados (como herramientas de la revisión de N18): un paso del codo, de la
 * muñeca (> 12 mm) o de la mano (> 12°) de un cuadro al siguiente que es más de 3 veces el mayor de los pasos vecinos
 * (un movimiento rápido no es brinco: sus pasos vecinos también son grandes).
 */
function brincos(cuadros) {
  const salida = [];
  for (const i of [0, 1]) {
    const pasos = cuadros.slice(1).map((c, k) => {
      const [a, b] = [cuadros[k].brazos[i], c.brazos[i]];
      return { codo: norma(restar(b.codo, a.codo)), muneca: norma(restar(b.muneca, a.muneca)), mano: a.marco && b.marco ? anguloEntreMarcos(a.marco, b.marco) : 0, t: c.t, borde: c.indice !== cuadros[k].indice };
    });
    for (const [q, umbral, unidad] of [["codo", 0.012, 1000], ["muneca", 0.012, 1000], ["mano", 12, 1]]) {
      for (let j = 1; j + 1 < pasos.length; j++) {
        const vecino = Math.max(pasos[j - 1][q], pasos[j + 1][q]);
        if (pasos[j][q] > umbral && pasos[j][q] > 3 * vecino) salida.push(`${i ? "der" : "izq"}, ${q} ${(unidad * pasos[j][q]).toFixed(1)} (vecinos ${(unidad * vecino).toFixed(1)}) en t=${pasos[j].t.toFixed(3)}${pasos[j].borde ? ", en un borde" : ""}`);
      }
    }
  }
  return salida;
}

// El brazo derecho casi estirado que cruza al otro lado y sube, con la mano izquierda encimada (como MAYO o TRACTOR
// en los datos: antes el codo daba media vuelta en un cuadro, hasta 21 cm).
const IZQ_ESTIRADA = [0.14, -0.3, 0.3];
const estirada = () => Array.from({ length: 20 }, (_, f) => {
  const w = [0.1 + 0.004 * f, -0.33 + 0.01 * f, 0.33];
  return cuadro({ der: w, izq: IZQ_ESTIRADA }, { izq: espejoMano(colocar(RELAJADA, ejes([0, 1, 0.3], [-1, 0, 0]), [0, 0, 0]), IZQ_ESTIRADA), der: colocar(RELAJADA, ejes([1, 0.3, 0.2], [0, 0, -1]), w) });
});

const sinBrincos = (g, cuadros, filtro = () => true) => {
  const avatar = A.M.crear(datosCon({ [g]: cuadros }));
  avatar.fijarVisible(avatar.reposo.pose);
  const malos = brincos(trazar(avatar, avatar.construirLinea([{ tipo: "glosa", glosa: g }]))).filter(filtro);
  assert.deepEqual(malos, [], `${g}: ${malos.join("; ")}`);
};

test("ni el codo ni la mano brincan en un cuadro: en el clip, en las transiciones y en sus bordes", () => {
  // Antes: en BRAZO la mano giraba 17° en un cuadro (girarla con el antebrazo se prendía y se apagaba con umbrales) y
  // en la estirada el codo brincaba 26 mm (el codo que se guardaba no regresaba cuando la corrección volvía a 0).
  for (const [g, cuadros] of [["BRAZO", manoPorElAntebrazo()], ["JUNTAS", manosJuntas()]]) sinBrincos(g, cuadros);
  // (la estirada: el codo y la muñeca; el giro de la mano, en la prueba pendiente de abajo)
  sinBrincos("ESTIRADA", estirada(), (b) => !b.includes(", mano "));
});

test("la estirada: al regresar al reposo la mano derecha no gira de golpe", { todo: "N18 ronda 3: gira unos 39° en un cuadro al regresar (ver NOTAS_ESTUDIO, N18, pendientes)" }, () => {
  sinBrincos("ESTIRADA", estirada());
});

test("de una seña a letras y de vuelta, el codo y la muñeca no brincan", () => {
  // (el codo de la mano que deletrea se recorre al armar la línea; la transición que sigue a la última letra sale de él)
  const datos = datosCon({ BRAZO: manoPorElAntebrazo() });
  datos.letras_con_movimiento = ["Z"];
  // M: la mano relajada con los dedos doblados 50° hacia el meñique: el codo se mueve para acompañarla
  const [mx, my, mz] = marcoMano(RELAJADA);
  const a = (50 * Math.PI) / 180;
  datos.letras.M = { mano: RELAJADA.map((q) => {
    const d = restar(q, RELAJADA[0]);
    const [u, v, w] = [mx, my, mz].map((e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2]);
    const [u2, v2] = [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
    return [0, 1, 2].map((k) => RELAJADA[0][k] + mx[k] * u2 + my[k] * v2 + mz[k] * w);
  }) };
  const avatar = A.M.crear(datos);
  avatar.fijarVisible(avatar.reposo.pose);
  const linea = avatar.construirLinea([{ tipo: "glosa", glosa: "BRAZO" }, { tipo: "deletreo", letras: ["A", "M", "Z", "M"] }, { tipo: "glosa", glosa: "BRAZO" }]);
  const malos = brincos(trazar(avatar, linea)).filter((b) => !b.includes(", mano "));
  assert.deepEqual(malos, [], malos.join("; "));
});

test("al interrumpir a media seña («Repetir»), la línea nueva sale de lo dibujado: ni la mano ni el codo brincan", () => {
  // Antes la mano giraba de golpe (hasta 92 mm la punta de los dedos en los datos de verdad): en el clip se giraba con el
  // antebrazo y en la transición nueva no.
  for (const [g, cuadros] of [["BRAZO", manoPorElAntebrazo()], ["JUNTAS", manosJuntas()]]) {
    for (const [parte, fraccion] of [[0, 0.5], [1, 0.4], [1, 0.8], [2, 0.5]]) {
      const avatar = A.M.crear(datosCon({ [g]: cuadros }));
      avatar.fijarVisible(avatar.reposo.pose);
      const linea = avatar.construirLinea([{ tipo: "glosa", glosa: g }]);
      const partes = partesStub();
      const corta = linea.slice(0, parte + 1).map((s, k) => (k === parte ? { ...s, dur: fraccion * s.dur } : s));
      const antes = trazar(avatar, corta, { partes });
      avatar.fijarVisible(antes.at(-1).pose); // como la página: reproducir arma la línea desde la pose visible
      const despues = trazar(avatar, [avatar.construirLinea([{ tipo: "glosa", glosa: g }])[0]], { partes });
      const [a, b] = [antes.at(-1).brazos, despues[0].brazos];
      for (const i of [0, 1]) {
        const donde = `${g}, parte ${parte} al ${100 * fraccion} %, brazo ${i ? "der" : "izq"}`;
        assert.ok(norma(restar(a[i].muneca, b[i].muneca)) < 0.001, `${donde}: la muñeca brinca ${mm(norma(restar(a[i].muneca, b[i].muneca)))} mm`);
        assert.ok(norma(restar(a[i].codo, b[i].codo)) < 0.001, `${donde}: el codo brinca ${mm(norma(restar(a[i].codo, b[i].codo)))} mm`);
        assert.ok(anguloEntreMarcos(a[i].marco, b[i].marco) < 1, `${donde}: la mano gira ${anguloEntreMarcos(a[i].marco, b[i].marco).toFixed(1)}°`);
      }
    }
  }
});

// ---------- La regla del cuerpo (N18, ronda 2): un límite dentro del movimiento, sin tope ----------
// Con la ronda 1 (e10bca2) estas fallan: la corrección después tenía un tope de 10 cm, el de adelante era «el que menos se
// mueve», las transiciones dejaban pasar hasta 1 cm y los brazos se movían siempre a la vez.

/** Lo más hondo de lo dibujado (entre brazos y contra el cuerpo) en todas las partes de la línea, a `fps`. */
const peorDeTodo = (datos, glosa, fps = 60) => {
  const dibujo = medir(datos, glosa, fps);
  return { entre: peor(dibujo, "entre"), cuerpo: peor(dibujo, "cuerpo"), dibujo };
};
const enTodo = (nombre, r) => {
  assert.ok(r.entre <= 0.003, `${nombre}: entre los brazos ${mm(r.entre)} mm`);
  assert.ok(r.cuerpo <= 0.003, `${nombre}: contra el cuerpo ${mm(r.cuerpo)} mm`);
};

// La mano derecha 12 cm dentro del pecho (más que el tope de 10 cm de la ronda 1).
const muyAdentro = () => {
  const w = [-0.02, -0.25, -0.03];
  return Array.from({ length: 14 }, () => cuadro({ der: w }, { izq: espejoMano(colocar(RELAJADA, ejes([0, -1, 0], [-1, 0, 0]), [0, 0, 0]), REPOSO.izq), der: colocar(RELAJADA, ejes([0.4, 1, 0], [0, 0, -1]), w) }));
};
// El brazo derecho cruzado sobre el pecho, con la mano del otro lado y metida en el torso (necesita más de 10 cm).
const cruzadoAlPecho = () => {
  const w = [0.1, -0.16, 0.0];
  return Array.from({ length: 14 }, () => cuadro({ der: w }, { izq: espejoMano(colocar(RELAJADA, ejes([0, -1, 0], [-1, 0, 0]), [0, 0, 0]), REPOSO.izq), der: colocar(RELAJADA, ejes([1, 0.3, 0], [0, 0, -1]), w) }));
};

test("sin tope: una mano 12 cm dentro del pecho y un brazo cruzado sobre él no atraviesan nada en ningún cuadro (30, 60 y 120 cuadros/s)", () => {
  for (const [g, cuadros] of [["ADENTRO", muyAdentro()], ["CRUZADO", cruzadoAlPecho()]]) {
    for (const fps of [30, 60, 120]) {
      const r = peorDeTodo(datosCon({ [g]: cuadros }), g, fps);
      enTodo(`${g} a ${fps}`, r);
      // y la mano sí se movió más de 10 cm desde donde la pone el clip (la regla siempre gana)
      if (fps === 60) {
        const clip = r.dibujo.filter((c) => c.indice === 1);
        const w0 = cuadros[0].cuerpo[INDICES.indexOf(16)];
        const lejos = Math.max(...clip.map((c) => norma(restar(c.muneca[1], w0))));
        assert.ok(g !== "ADENTRO" || lejos > 0.1, `${g}: la muñeca solo se movió ${mm(lejos)} mm`);
      }
    }
  }
});

test("en todas las partes de la línea (transiciones, clip y regreso) nada entra más de 3 mm, a 30, 60 y 120 cuadros/s", () => {
  for (const [g, cuadros] of [["JUNTAS", manosJuntas()], ["BRAZO", manoPorElAntebrazo()], ["ESTIRADA", estirada()], ["PECHO", enElPecho()]]) {
    for (const fps of [30, 60, 120]) enTodo(`${g} a ${fps}`, peorDeTodo(datosCon({ [g]: cuadros }), g, fps));
  }
});

// Los dos antebrazos cruzados en X frente al pecho, y en el clip una muñeca 2 cm por delante de la otra. (Ronda 3: con los
// codos en su círculo, donde se cruzan los antebrazos quedan a casi la misma profundidad; entonces decide la de las
// muñecas.)
const enX = (izqAdelante) => {
  const dz = izqAdelante ? 0.01 : -0.01;
  const [wi, wd] = [[-0.12, -0.17, 0.27 + dz], [0.12, -0.17, 0.27 - dz]];
  const izq = espejoMano(colocar(RELAJADA, ejes([-1, 0.4, 0.2], [0, 0, -1]), [0, 0, 0]), wi);
  const der = colocar(RELAJADA, ejes([1, 0.4, 0.2], [0, 0, -1]), wd);
  return Array.from({ length: 14 }, () => cuadro({ izq: wi, der: wd }, { izq, der }));
};

test("quién va adelante lo dice la profundidad del clip donde se cruzan (y queda así, sin atravesarse)", () => {
  for (const izqAdelante of [true, false]) {
    const g = izqAdelante ? "XIZQ" : "XDER";
    const avatar = A.M.crear(datosCon({ [g]: enX(izqAdelante) }));
    avatar.fijarVisible(avatar.reposo.pose);
    let visto = null;
    dibujarLinea(A.M, avatar.esqueleto, avatar.construirLinea([{ tipo: "glosa", glosa: g }]), ({ indice, en, brazos: dib }) => {
      if (indice !== 1 || visto || en < 0.4) return;
      // los puntos más cercanos de los dos antebrazos: el de adelante tiene más z
      const [s, t] = K.cercanosEntreSegmentos(dib[0].codo, dib[0].muneca, dib[1].codo, dib[1].muneca);
      const pi = sumar(dib[0].codo, restar(dib[0].muneca, dib[0].codo).map((v) => v * s));
      const pd = sumar(dib[1].codo, restar(dib[1].muneca, dib[1].codo).map((v) => v * t));
      visto = pi[2] - pd[2];
    }, { fps: 60 });
    assert.ok(izqAdelante ? visto > 0.01 : visto < -0.01, `${g}: el antebrazo izquierdo queda ${mm(visto)} mm por delante del derecho`);
    enTodo(g, peorDeTodo(datosCon({ [g]: enX(izqAdelante) }), g));
  }
});

// Una seña que mete la mano 2 cm en el pecho solo a la mitad (cuadros 12–17); antes y después, lejos de todo.
const choqueEnMedio = () => Array.from({ length: 30 }, (_, f) => {
  const w = f >= 12 && f <= 17 ? [-0.04, -0.22, 0.075] : [-0.2, -0.15, 0.3];
  return cuadro({ der: w }, { izq: espejoMano(colocar(RELAJADA, ejes([0, -1, 0], [-1, 0, 0]), [0, 0, 0]), REPOSO.izq), der: colocar(RELAJADA, ejes([0.3, 1, 0.2], [0, 0, -1]), w) });
});

test("donde el clip no choca, la seña no cambia: lejos del choque la muñeca y la punta del índice quedan donde las pone el clip", () => {
  // (lo que se aparta aparece y se quita a lo más VELOCIDAD_CORRECCION, así que los dos cuadros vecinos sí cambian un poco)
  const datos = datosCon({ MEDIO: choqueEnMedio() });
  const dibujo = (soloLargos) => {
    const antes = A.X.OPCIONES_CRUCES.soloLargos;
    A.X.OPCIONES_CRUCES.soloLargos = soloLargos;
    try {
      const avatar = A.M.crear(datos);
      const salida = [];
      const clip = avatar.clips.get("MEDIO");
      dibujarLinea(A.M, avatar.esqueleto, [{ dur: (clip.length - 1) / 15, pose: (t) => avatar.poseDeClip(clip, t), glosa: "MEDIO" }], ({ t, brazos: dib }) => salida.push({ t, muneca: dib[1].muneca, punta: dib[1].mano.puntos[8] }), { fps: 60 });
      return salida;
    } finally {
      A.X.OPCIONES_CRUCES.soloLargos = antes;
    }
  };
  const [con, sin] = [dibujo(false), dibujo(true)];
  let [lejos, cerca] = [0, 0];
  con.forEach((c, k) => {
    const f = c.t * 15;
    const d = Math.max(norma(restar(c.muneca, sin[k].muneca)), norma(restar(c.punta, sin[k].punta)));
    if (f <= 9 || f >= 20) lejos = Math.max(lejos, d); // a 3 cuadros (0.2 s) o más del choque
    if (f >= 12 && f <= 17) cerca = Math.max(cerca, d);
  });
  assert.ok(lejos < 0.001, `lejos del choque la mano se mueve ${mm(lejos)} mm`);
  assert.ok(cerca > 0.01, `en el choque la mano debía salir del pecho (se movió ${mm(cerca)} mm)`);
});

// Los brazos cruzados al final de la seña (cada mano del otro lado, los antebrazos en X): al regresar al reposo
// no deben pasar uno por otro.
const terminaCruzado = () => Array.from({ length: 12 }, () => {
  const [wi, wd] = [[-0.12, -0.17, 0.29], [0.12, -0.17, 0.25]];
  return cuadro({ izq: wi, der: wd }, { izq: espejoMano(colocar(RELAJADA, ejes([-1, 0.4, 0.2], [0, 0, -1]), [0, 0, 0]), wi), der: colocar(RELAJADA, ejes([1, 0.4, 0.2], [0, 0, -1]), wd) });
});

test("si al regresar al reposo los brazos se cruzan en el camino, van escalonados (uno primero) y no se atraviesan", () => {
  const datos = datosCon({ CRUZA: terminaCruzado() });
  const avatar = A.M.crear(datos);
  avatar.fijarVisible(avatar.reposo.pose);
  const linea = avatar.construirLinea([{ tipo: "glosa", glosa: "CRUZA" }]);
  const regreso = linea.at(-1);
  assert.ok(regreso.escalon, "el regreso no se escalonó");
  assert.ok(regreso.escalon.retraso > 0 && regreso.escalon.retraso <= 0.3, `retraso ${regreso.escalon.retraso} s`);
  assert.ok(Math.abs(regreso.dur - (0.5 + regreso.escalon.retraso)) < 1e-9, "solo se alarga la transición");
  // la decisión es la misma cada vez (se calcula al armar la línea)
  avatar.fijarVisible(avatar.reposo.pose);
  assert.deepEqual(avatar.construirLinea([{ tipo: "glosa", glosa: "CRUZA" }]).at(-1).escalon, regreso.escalon);
  enTodo("CRUZA", peorDeTodo(datos, "CRUZA"));
});

// La mano derecha metida en el pecho (MediaPipe la pone dentro del torso).
const enElPecho = () => {
  const w = [-0.04, -0.2, 0.1];
  return Array.from({ length: 16 }, () => cuadro({ der: w }, { izq: espejoMano(colocar(RELAJADA, ejes([0, -1, 0], [-1, 0, 0]), [0, 0, 0]), REPOSO.izq), der: colocar(RELAJADA, ejes([0.3, 1, 0], [0, 0, -1]), w) }));
};

test("una mano metida en el torso sale de él (en el clip y en las transiciones)", () => {
  const dibujo = medir(datosCon({ PECHO: enElPecho() }), "PECHO");
  const clip = dibujo.filter((c) => c.indice === 1);
  assert.ok(peor(clip, "cuerpo") <= 0.003, `en el clip entra ${mm(peor(clip, "cuerpo"))} mm en el cuerpo`);
  assert.ok(peor(dibujo, "cuerpo") <= 0.01, `en las transiciones entra ${mm(peor(dibujo, "cuerpo"))} mm en el cuerpo`);
});

test("el modelo rápido de la mano (para resolver) no deja pasar un cruce de la mano dibujada", () => {
  // Esferitas al azar alrededor de manos al azar. Lo que importa para que nada se atraviese: donde la mano
  // dibujada (esferas finas en la palma) se hunde, la gruesa (cápsulas, la que usa el solucionador) también,
  // casi lo mismo. La gruesa sí puede sobrar un poco en las orillas de la palma (deja algo de hueco).
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const hondo = (sonda, prims) => Math.max(...prims.map((P) => K.profundidadPrimitivas(sonda, P)));
  let [falta, sobra] = [-Infinity, -Infinity];
  for (let k = 0; k < 40; k++) {
    const mano = anatomizar(colocar(RELAJADA, ejes([azar(), 1, azar()], [azar(), azar(), 1]), [azar() * 0.1, azar() * 0.1, 0.2]), { derecha: true, palma: PALMA });
    const fina = K.primitivasMano(mano, false, PALMA);
    const gruesa = K.primitivasManoGruesa(mano, false, PALMA);
    for (let j = 0; j < 30; j++) {
      const sonda = K.esfera(sumar(mano.puntos[9], [azar() * 0.08, azar() * 0.08, azar() * 0.08]), 0.01);
      const [f, g] = [hondo(sonda, fina), hondo(sonda, gruesa)];
      if (f > -0.005) falta = Math.max(falta, f - g);
      sobra = Math.max(sobra, g - f);
    }
  }
  assert.ok(falta <= 0.004, `la gruesa ve ${mm(falta)} mm menos de lo que se hunde la dibujada`);
  assert.ok(sobra <= 0.015, `la gruesa sobra ${mm(sobra)} mm`);
});

// Con los datos de verdad: LSM_ANIMACIONES=<animaciones.json> node --test tests/web/cruces.test.mjs
const RUTA_REAL = process.env.LSM_ANIMACIONES ?? null;
const DIFICILES = ["BRAZO", "PIES", "NOSOTROS", "TIA", "APRENDER", "DEPORTE", "ESPOSA", "TREN", "CIEGO", "HACER", "MAYO", "TRACTOR", "ESCUELA", "CERRAR", "GUANTE", "AYUDAR", "POR-FAVOR"];
test("con los datos de verdad, en las glosas difíciles: largos fijos y nada se atraviesa más de 3 mm", { skip: !(RUTA_REAL && existsSync(RUTA_REAL)) && "sin LSM_ANIMACIONES" }, () => {
  const datos = JSON.parse(readFileSync(RUTA_REAL, "utf8"));
  const malas = [];
  for (const g of DIFICILES.filter((x) => datos.glosas[x])) {
    const dibujo = medir(datos, g);
    for (const c of dibujo) for (const i of [0, 1]) assert.ok(Math.abs(c.antebrazo[i] - ANTEBRAZO) <= 0.002, `${g}: antebrazo de ${mm(c.antebrazo[i])} mm`);
    const r = { entre: peor(dibujo, "entre"), cuerpo: peor(dibujo, "cuerpo") };
    // (antes de la regla del cuerpo, en la ronda 1: 13 de las 17 pasaban de 5 mm, hasta 140 mm)
    if (r.entre > 0.003 || r.cuerpo > 0.003) malas.push(`${g} (entre brazos ${mm(r.entre)} mm, contra el cuerpo ${mm(r.cuerpo)} mm)`);
  }
  assert.deepEqual(malas, []);
});

// ---------- Ronda 3 de N18 ----------

test("al dibujar, la regla nunca mueve una muñeca más de unos milímetros (30, 60 y 120 cuadros/s)", () => {
  // (en la ronda 2 la revisión al dibujar llegaba a mover 20 cm en un cuadro y el siguiente ya no: un brinco, y distinto según
  // los cuadros por segundo; ahora lo que haga falta se arregla al preparar)
  const R = A.M.REGLA_AL_DIBUJAR;
  for (const [g, cuadros] of [["JUNTAS", manosJuntas()], ["BRAZO", manoPorElAntebrazo()], ["ESTIRADA", estirada()], ["CRUZADO", cruzadoAlPecho()], ["CRUZA", terminaCruzado()]]) {
    for (const fps of [30, 60, 120]) {
      R.maximo = 0;
      medir(datosCon({ [g]: cuadros }), g, fps);
      assert.ok(R.maximo <= A.X.ARREGLO_AL_DIBUJAR + 1e-9, `${g} a ${fps}: la regla al dibujar movió ${mm(R.maximo)} mm`);
    }
  }
});

test("dos manos encimadas en los datos siguen tocándose en el clip (sin separarlas de más)", () => {
  // (con la muñeca de 7.2 cm de la ronda 2, para que no se atravesaran había que separarlas 7 cm; con la de 5 cm, como
  // una de verdad, quedan a lo más 1 cm)
  const clip = medir(datosCon({ JUNTAS: manosJuntas() }), "JUNTAS").filter((c) => c.indice === 1);
  const lejos = Math.max(...clip.map((c) => c.manos));
  assert.ok(lejos <= 0.01, `las manos quedan a ${mm(lejos)} mm`);
});

test("si al regresar al reposo se escalonan los brazos, en lo dibujado arranca primero el que dice la decisión", () => {
  const datos = datosCon({ CRUZA: terminaCruzado() });
  const avatar = A.M.crear(datos);
  avatar.fijarVisible(avatar.reposo.pose);
  const linea = avatar.construirLinea([{ tipo: "glosa", glosa: "CRUZA" }]);
  const regreso = linea.at(-1);
  const { plan } = regreso.preparar();
  const escalon = plan?.escalon;
  if (!escalon) return; // (la regla del cuerpo decidió moverlos a la vez: lo prueba la de arriba)
  const cuadros = trazar(avatar, linea).filter((c) => c.indice === linea.length - 1);
  const arranca = [0, 1].map((i) => cuadros.findIndex((c) => norma(restar(c.brazos[i].muneca, cuadros[0].brazos[i].muneca)) > 0.005));
  assert.ok(arranca[escalon.lider] < arranca[1 - escalon.lider], `arranca primero el ${arranca[0] < arranca[1] ? "izquierdo" : "derecho"}, y la decisión era el ${escalon.lider ? "derecho" : "izquierdo"} (${escalon.razon})`);
});

// Con los datos de verdad: las aprobadas a ojo en la ronda 1 no brincan, y la regla no las cambia de más. El tope es lo más
// que la regla mueve la muñeca en las dos animaciones (rescate y publicada) con un poco de margen; en la ronda 2 era
// CONSTRUIR 453 mm, ABRAZAR 419, ACTOR 81, TIA 103, CABEZA 9 y CARPINTERO 152.
const APROBADAS = { CONSTRUIR: 0.32, ABRAZAR: 0.2, ACTOR: 0.04, TIA: 0.11, CABEZA: 0.02, CARPINTERO: 0.15 }; // m
test("con los datos de verdad, las aprobadas (y CARPINTERO) no brincan y la muñeca no se aparta de más", { skip: !(RUTA_REAL && existsSync(RUTA_REAL)) && "sin LSM_ANIMACIONES" }, () => {
  const datos = JSON.parse(readFileSync(RUTA_REAL, "utf8"));
  const avatar = A.M.crear(datos);
  const malas = [];
  for (const [g, tope] of Object.entries(APROBADAS).filter(([x]) => datos.glosas[x])) {
    avatar.fijarVisible(avatar.reposo.pose);
    const linea = avatar.construirLinea([{ tipo: "glosa", glosa: g }]);
    const cuadros = trazar(avatar, linea);
    const b = brincos(cuadros);
    if (b.length) malas.push(`${g}: ${b.join("; ")}`);
    const lejos = Math.max(...cuadros.flatMap((c) => c.correcciones.map((v) => norma(v))));
    if (lejos > tope) malas.push(`${g}: la muñeca se aparta ${mm(lejos)} mm (tope ${mm(tope)})`);
  }
  assert.deepEqual(malas, []);
});
