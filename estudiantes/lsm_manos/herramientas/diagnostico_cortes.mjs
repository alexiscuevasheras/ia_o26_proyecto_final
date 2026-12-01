// Intervalos semiabiertos [inicio, fin). Los bordes se comparan solo en parejas 1:1.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Segmentador } from '../web/segmentador.js';

const solape = (a, b) => Math.max(0, Math.min(a.fin, b.fin) - Math.max(a.inicio, b.inicio));
function resumen(xs) {
  if (!xs.length) return { n: 0, sesgo: null, error_absoluto_medio: null, mediana_absoluta: null };
  const abs = xs.map(Math.abs).sort((a, b) => a - b);
  const mitad = Math.floor(abs.length / 2);
  return { n: xs.length, sesgo: xs.reduce((a, b) => a + b, 0) / xs.length,
    error_absoluto_medio: abs.reduce((a, b) => a + b, 0) / abs.length,
    mediana_absoluta: abs.length % 2 ? abs[mitad] : (abs[mitad - 1] + abs[mitad]) / 2 };
}
export function medirIntervalos(reales, eventos) {
  const cruces = eventos.map(e => reales.map((r, i) => solape(r, e) > 0 ? i : -1).filter(i => i >= 0));
  const porSena = reales.map((_, i) => cruces.flatMap((c, k) => c.includes(i) ? [k] : []));
  const inicio = [], fin = [];
  porSena.forEach((es, i) => {
    if (es.length === 1 && cruces[es[0]].length === 1) {
      inicio.push(eventos[es[0]].inicio - reales[i].inicio);
      fin.push(eventos[es[0]].fin - reales[i].fin);
    }
  });
  return { senas: reales.length, eventos: eventos.length,
    senas_con_solape: porSena.filter(e => e.length).length,
    parejas_uno_a_uno: inicio.length,
    senas_omitidas: porSena.filter(e => !e.length).length,
    senas_con_varios_cortes: porSena.filter(e => e.length > 1).length,
    eventos_que_fusionan_senas: cruces.filter(c => c.length > 1).length,
    eventos_sin_sena: cruces.filter(c => !c.length).length,
    error_inicio: resumen(inicio), error_fin: resumen(fin) };
}
export function simular(clips, regla) {
  const segmentador = new Segmentador(regla);
  const reales = [], eventos = [];
  let i = 0, forzados = 0;
  for (const { alturas } of clips) {
    reales.push({ inicio: i + 15, fin: i + 15 + alturas.length });
    for (const ys of [...Array(15).fill(alturas[0]), ...alturas, ...Array(15).fill(alturas.at(-1))]) {
      const e = segmentador.agregar({ manos: ys.map(y => y === null ? null : [[0, y, 0]]), i },
        { centro: [0, 0], escala: 1 });
      i++;
      if (e) {
        eventos.push({ inicio: e[0].i, fin: e.at(-1).i + 1 });
        forzados += Number(segmentador.cortadaPorTiempo);
      }
    }
  }
  return { ...medirIntervalos(reales, eventos), cortes_por_limite: forzados,
    sena_abierta_al_final: segmentador.enSena };
}
export function diagnosticar(clips) {
  if (!clips.length || clips.some(c => !['01','02','03','04','05','06'].includes(c.persona) || !c.alturas.length)) {
    throw new Error('se requieren clips no vacíos de personas 01–06');
  }
  const reglas = { anterior: { subirEnUnCuadro: 0.3, cuadrosFuertes: 1 }, actual: { subirEnUnCuadro: 0.5, cuadrosFuertes: 1 } };
  return { protocolo: 'Flujo continuo por persona, sin reiniciar entre señas; 15 copias del primer y último cuadro como pausa artificial (no garantiza manos abajo). Puntos extraídos y marco fijo, sin reconocimiento ni medición de FPS. Todas las personas ya fueron utilizadas: diagnóstico exploratorio.',
    bordes: 'Bordes de referencia: límites del clip original, no anotaciones del movimiento. Solo parejas 1:1. Sesgo positivo significa corte tardío; error absoluto en cuadros. Un evento fusionado puede cubrir varias señas y no cuenta como corte correcto.',
    orden: 'El orden de clips en el NPZ; los resultados dependen del orden y del reposo artificial.',
    por_persona: Object.fromEntries([...new Set(clips.map(c => c.persona))].sort().map(p => [p,
      Object.fromEntries(Object.entries(reglas).map(([nombre, regla]) => [nombre, simular(clips.filter(c => c.persona === p), regla)]))])) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(diagnosticar(JSON.parse(fs.readFileSync(0, 'utf8')))));
}
