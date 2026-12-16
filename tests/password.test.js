const assert = require('node:assert/strict');
const test = require('node:test');
const { hashPassword, verifyPassword } = require('../src/utils/password');

test('password hashes verify only the matching password', async () => {
  const hash = await hashPassword('a long password for testing');

  assert.equal(await verifyPassword('a long password for testing', hash), true);
  assert.equal(await verifyPassword('a different password', hash), false);
});

test('password hashes use a new salt and reject malformed stored hashes', async () => {
  const firstHash = await hashPassword('a long password for testing');
  const secondHash = await hashPassword('a long password for testing');

  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('a long password for testing', 'not-a-hash'), false);
});
