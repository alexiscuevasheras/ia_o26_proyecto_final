// N18 · Que nada se atraviese y largos de hueso fijos, con el avatar real (avatar.js sin navegador) y la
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
  glosas: Object.fromEntries(Object.entries(glosas).map(([g, cuadros]) => [g, { cuadros, origen: "canal-B/prueba/cruces" }])),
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

test("ni el codo ni la mano brincan en un cuadro: en el clip, en las transiciones y en sus bordes", () => {
  // Antes: en BRAZO la mano giraba 17° en un cuadro (girarla con el antebrazo se prendía y se apagaba con umbrales) y
  // en la estirada el codo brincaba 26 mm (el codo que se guardaba no regresaba cuando la corrección volvía a 0).
  for (const [g, cuadros] of [["BRAZO", manoPorElAntebrazo()], ["ESTIRADA", estirada()], ["JUNTAS", manosJuntas()]]) {
    const avatar = A.M.crear(datosCon({ [g]: cuadros }));
    avatar.fijarVisible(avatar.reposo.pose);
    const malos = brincos(trazar(avatar, avatar.construirLinea([{ tipo: "glosa", glosa: g }])));
    assert.deepEqual(malos, [], `${g}: ${malos.join("; ")}`);
  }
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

test("lo que separa cambia a lo más VELOCIDAD_CORRECCION (m/s) y nunca pasa de CORRECCION_MAXIMA", () => {
  // Sin el tope de velocidad la muñeca brincaba hasta 34 cm en un cuadro (MAYO, en los datos de verdad).
  for (const [g, cuadros] of [["ESTIRADA", estirada()], ["JUNTAS", manosJuntas()], ["BRAZO", manoPorElAntebrazo()]]) {
    const avatar = A.M.crear(datosCon({ [g]: cuadros }));
    avatar.fijarVisible(avatar.reposo.pose);
    const dibujo = trazar(avatar, avatar.construirLinea([{ tipo: "glosa", glosa: g }]));
    for (let k = 1; k < dibujo.length; k++) {
      for (const m of [0, 1]) {
        const paso = norma(restar(dibujo[k].correcciones[m], dibujo[k - 1].correcciones[m]));
        assert.ok(paso <= K.VELOCIDAD_CORRECCION / 60 + 1e-4, `${g}, t=${dibujo[k].t.toFixed(3)}: la corrección cambia ${mm(paso)} mm en un cuadro`);
        assert.ok(norma(dibujo[k].correcciones[m]) <= K.CORRECCION_MAXIMA + 1e-6, `${g}: corrección de ${mm(norma(dibujo[k].correcciones[m]))} mm`);
      }
    }
  }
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
test("con los datos de verdad, en las glosas difíciles: largos fijos y lo que se atraviesa baja", { skip: !(RUTA_REAL && existsSync(RUTA_REAL)) && "sin LSM_ANIMACIONES" }, () => {
  const datos = JSON.parse(readFileSync(RUTA_REAL, "utf8"));
  const resultado = {};
  for (const g of DIFICILES.filter((x) => datos.glosas[x])) {
    const dibujo = medir(datos, g);
    resultado[g] = { entre: peor(dibujo, "entre"), cuerpo: peor(dibujo, "cuerpo") };
    for (const c of dibujo) for (const i of [0, 1]) assert.ok(Math.abs(c.antebrazo[i] - ANTEBRAZO) <= 0.002, `${g}: antebrazo de ${mm(c.antebrazo[i])} mm`);
  }
  // PIES (las manos encimadas) ya no se atraviesa (antes 38–42 mm contra el cuerpo), y al menos 3 de las 17
  // quedan a 5 mm o menos en todo (antes, 1). (A 5 mm y no a 3: desde la revisión, la separación no mueve una muñeca
  // más de CORRECCION_MAXIMA, y en HACER de la publicada el brazo derecho queda 4 mm en el torso.) Las demás están
  // en NOTAS_ESTUDIO, N18, con lo que todavía se cruza.
  const limpia = (r, max) => r.entre <= max && r.cuerpo <= max;
  if (resultado.PIES) assert.ok(limpia(resultado.PIES, 0.003), `PIES: entre brazos ${mm(resultado.PIES.entre)} mm, contra el cuerpo ${mm(resultado.PIES.cuerpo)} mm`);
  const limpias = Object.entries(resultado).filter(([, r]) => limpia(r, 0.005)).map(([g]) => g);
  assert.ok(limpias.length >= 3, `solo ${limpias.length} glosas difíciles a 5 mm o menos: ${limpias.join(", ")}`);
  // Y lo que se atraviesa contra el cuerpo (torso, pantalón, cuello, cabeza), sumado en las 17: antes 0.82 m (rescate)
  // y 1.0 m (publicada).
  const suma = Object.values(resultado).reduce((t, r) => t + Math.max(0, r.cuerpo), 0);
  assert.ok(suma < 0.6, `contra el cuerpo suman ${mm(suma)} mm`);
});
