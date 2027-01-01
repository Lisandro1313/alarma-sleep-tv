import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTiempo, segundosRestantes } from '../src/logica/tiempo.ts';

test('el temporizador se mide contra el reloj y nunca baja de cero', () => {
  assert.equal(segundosRestantes(10_000, 0), 10);
  assert.equal(segundosRestantes(10_000, 9_001), 1);
  assert.equal(segundosRestantes(10_000, 60_000), 0);
});

test('formato del tiempo', () => {
  assert.equal(formatTiempo(0), '00:00');
  assert.equal(formatTiempo(899), '14:59');
  assert.equal(formatTiempo(7200), '2:00:00');
});
