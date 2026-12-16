const assert = require('node:assert/strict');
const test = require('node:test');

Object.assign(process.env, {
  MONGODB_URI: 'mongodb://127.0.0.1/test',
  SESSION_SECRET: 's'.repeat(32),
  JWT_SECRET: 'j'.repeat(32),
  JWT_ISSUER: 'https://example.test',
  JWT_AUDIENCE: 'test-api',
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:3000/callback',
  GOOGLE_ALLOWED_CLIENT_IDS: 'test-client-id',
  WEB_AUTH_CALLBACK_URL: 'http://localhost:5173/callback',
});

const { schemas } = require('../src/controllers/auth.controller');

test('registration normalizes email and enforces password length', () => {
  const parsed = schemas.register.safeParse({
    email: ' User@Example.com ',
    password: 'a-long-password',
  });

  assert.equal(parsed.success, true);
  assert.equal(parsed.data.email, 'user@example.com');
  assert.equal(
    schemas.register.safeParse({ email: 'user@example.com', password: 'short' }).success,
    false,
  );
});

test('login rejects invalid email and unexpected fields', () => {
  assert.equal(
    schemas.login.safeParse({ email: 'not-an-email', password: 'password' }).success,
    false,
  );
  assert.equal(
    schemas.login.safeParse({ email: 'user@example.com', password: 'password', extra: true })
      .success,
    false,
  );
});
