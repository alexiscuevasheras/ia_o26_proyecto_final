import test from 'node:test';
import assert from 'node:assert/strict';
import { medirIntervalos, simular, diagnosticar } from '../../herramientas/diagnostico_cortes.mjs';

test('bordes firmados y error absoluto de parejas únicas', () => {
  const m = medirIntervalos([{inicio:10,fin:20},{inicio:30,fin:40}],
    [{inicio:8,fin:23},{inicio:32,fin:39}]);
  assert.equal(m.parejas_uno_a_uno, 2);
  assert.equal(m.error_inicio.sesgo, 0);
  assert.equal(m.error_inicio.error_absoluto_medio, 2);
  assert.equal(m.error_fin.sesgo, 1);
  assert.equal(m.error_fin.mediana_absoluta, 2);
});
test('separa fusiones, duplicados, omisiones y eventos fuera de clips', () => {
  const m = medirIntervalos([{inicio:10,fin:20},{inicio:30,fin:40},{inicio:50,fin:60},{inicio:70,fin:80}],
    [{inicio:10,fin:40},{inicio:50,fin:54},{inicio:56,fin:60},{inicio:80,fin:90}]);
  assert.equal(m.eventos_que_fusionan_senas, 1);
  assert.equal(m.senas_con_varios_cortes, 1);
  assert.equal(m.senas_omitidas, 1);
  assert.equal(m.eventos_sin_sena, 1);
  assert.equal(m.parejas_uno_a_uno, 0);
  assert.equal(m.error_inicio.sesgo, null);
});
test('conserva estado entre clips y detecta fusión sin reposo', () => {
  const arriba = Array.from({length:5}, () => [0,null]);
  const abajo = Array.from({length:5}, () => [2,null]);
  const m = simular([{alturas:arriba},{alturas:[...arriba,...abajo]}], {});
  assert.equal(m.eventos_que_fusionan_senas, 1);
  assert.equal(m.sena_abierta_al_final, false);
  assert.equal(simular([{alturas:arriba}], {}).sena_abierta_al_final, true);
});
test('rechaza datos vacíos y personas reservadas', () => {
  assert.throws(() => diagnosticar([]));
  for (const persona of ['07','08','09','10','11']) {
    assert.throws(() => diagnosticar([{persona,alturas:[[0,null]]}]));
  }
});
