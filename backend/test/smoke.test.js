import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPassword, hashPassword, signToken, verifyToken } from '../src/auth.js';

test('hash y verificación de contraseña', async () => {
  const hash = await hashPassword('Secreta123!');
  assert.notEqual(hash, 'Secreta123!');
  assert.equal(await checkPassword('Secreta123!', hash), true);
  assert.equal(await checkPassword('otra', hash), false);
});

test('token firmado y verificado', () => {
  const token = signToken({ id: 7, rol: 'almacen' });
  const payload = verifyToken(token);
  assert.equal(payload.sub, 7);
  assert.equal(payload.rol, 'almacen');
});

test('token inválido es rechazado', () => {
  assert.throws(() => verifyToken('no-es-un-token'));
});
