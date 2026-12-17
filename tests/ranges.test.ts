import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicSupabaseKey, validRange } from '../server/rag';
import { bucketFor, rangeFor } from '../src/types';

test('valida intervalos y rechaza fechas inválidas', () => {
  assert.equal(validRange('2026-02-01T00:00:00Z', '2026-02-02T00:00:00Z'), true);
  assert.equal(validRange('2026-02-02', '2026-02-01'), false);
  assert.equal(validRange('invalid', '2026-02-01'), false);
  assert.equal(validRange(null, '2026-02-01'), false);
  assert.equal(validRange('2000-01-01', '2026-02-01'), false);
});
test('ventana relativa termina después de la última lectura', () => {
  assert.deepEqual(rangeFor('2026-02-11T20:00:00Z', 24), {
    from: '2026-02-10T20:00:01.000Z', to: '2026-02-11T20:00:01.000Z',
  });
  assert.equal(bucketFor(1), 'minute');
  assert.equal(bucketFor(24), 'hour');
  assert.equal(bucketFor(720), 'day');
});
test('solo acepta claves públicas de Supabase para el navegador', () => {
  const jwt = (role: string) => 'header.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.signature';
  assert.equal(isPublicSupabaseKey(jwt('anon')), true);
  assert.equal(isPublicSupabaseKey('sb_publishable_example'), true);
  assert.equal(isPublicSupabaseKey(jwt('service_role')), false);
  assert.equal(isPublicSupabaseKey('sb_secret_example'), false);
});
