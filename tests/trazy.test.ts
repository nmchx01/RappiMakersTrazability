import test from 'node:test';
import assert from 'node:assert/strict';
import { trazyIntent, trazyReply } from '../server/trazy';

test('Trazy reconoce saludos, despedidas, historia y ayuda', () => {
  assert.equal(trazyIntent('¡Hola, Trazy!'), 'greeting');
  assert.equal(trazyIntent('¡Adiós!'), 'farewell');
  assert.equal(trazyIntent('¿Quién es Trazy?'), 'identity');
  assert.equal(trazyIntent('¿Qué puedes hacer?'), 'help');
  assert.equal(trazyIntent('Muchas gracias'), 'thanks');
  assert.ok(trazyReply('Cuéntame tu historia')?.includes('Trazability'));
});
test('las preguntas de datos siguen al recuperador', () => {
  assert.equal(trazyIntent('Hola, ¿cuál fue el promedio?'), null);
  assert.equal(trazyReply('¿Cuál fue el máximo?'), null);
});
