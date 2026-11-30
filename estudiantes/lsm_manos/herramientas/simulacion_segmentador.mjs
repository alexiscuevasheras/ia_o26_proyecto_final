// Diagnóstico de cortes sobre puntos ya extraídos. Entrada JSON por stdin desde
// simulacion_segmentador.py; solo recibe las personas 01–06.
import fs from "node:fs";
import { Segmentador } from "../web/segmentador.js";

const clips = JSON.parse(fs.readFileSync(0, "utf8"));
const marco = { centro: [0, 0], escala: 1 };
const MARGEN_REPOSO = 15; // igual que simulacion_vivo.py

function medir(regla) {
  let detectadas = 0;
  let eventosExtra = 0;
  const errores = [];
  const porPersona = {};
  for (const { persona, alturas } of clips) {
    const segmentador = new Segmentador(regla);
    const cuadros = [...Array(MARGEN_REPOSO).fill(alturas[0]), ...alturas,
      ...Array(MARGEN_REPOSO).fill(alturas.at(-1))];
    const eventos = [];
    for (let i = 0; i < cuadros.length; i++) {
      const manos = cuadros[i].map((y) => y === null ? null : [[0, y, 0]]);
      const evento = segmentador.agregar({ manos, i }, marco);
      if (evento) eventos.push(evento);
    }
    const validos = eventos.filter((e) => e.some((f) => f.i >= MARGEN_REPOSO &&
      f.i < MARGEN_REPOSO + alturas.length));
    const detectada = validos.length > 0;
    detectadas += Number(detectada);
    eventosExtra += Math.max(0, eventos.length - 1);
    const grupo = porPersona[persona] ??= { senas: 0, cortadas: 0 };
    grupo.senas++;
    grupo.cortadas += Number(detectada);
    if (detectada) {
      const e = validos[0];
      errores.push(Math.abs(e[0].i - MARGEN_REPOSO) +
        Math.abs(e.at(-1).i - (MARGEN_REPOSO + alturas.length - 1)));
    }
  }
  errores.sort((a, b) => a - b);
  return { senas: clips.length, cortadas: detectadas, cobertura: detectadas / clips.length,
    eventos_extra: eventosExtra, error_mediano_de_bordes_en_cuadros: errores[Math.floor(errores.length / 2)],
    por_persona: porPersona };
}

const anterior = medir({ subirEnUnCuadro: -Infinity });
const nuevo = medir({});
console.log(JSON.stringify({
  protocolo: "Puntos de UAEMex 01–06; 15 copias del primer y último cuadro como reposo; marco fijo por persona estimado de hombros. No incluye MediaPipe en Chrome ni la red.",
  seleccion: "Exploratoria en 01–06; no se miraron 07–11 para escoger el umbral 0.3 de inicio rápido.",
  regla_nueva: "Inicia tras dos cuadros sobre 1.1 anchos bajo hombros, o uno sobre 0.3; termina tras cuatro cuadros bajo 1.25.",
  anterior, nuevo,
}));
