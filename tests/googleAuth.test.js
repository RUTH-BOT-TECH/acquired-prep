'use strict';

/**
 * Google sign-in — the security-critical parts.
 * Run: node --test tests/googleAuth.test.js
 */
const test = require('node:test');
const assert = require('node:assert');

process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';

const { verifyGoogleIdToken, makeLinkToken, readLinkToken } = require('../server/routes/googleAuth');

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

test('a malformed token is rejected before any network call', async () => {
  await assert.rejects(() => verifyGoogleIdToken('not-a-jwt'), /malformed/i);
  await assert.rejects(() => verifyGoogleIdToken('a.b'), /malformed/i);
  await assert.rejects(() => verifyGoogleIdToken(''), /malformed/i);
});

test('a token with the wrong algorithm is rejected', async () => {
  const header = b64({ alg: 'none', kid: 'x' });
  const payload = b64({ iss: 'accounts.google.com', aud: 'test-client-id.apps.googleusercontent.com', exp: Date.now() / 1000 + 60, sub: '1' });
  await assert.rejects(() => verifyGoogleIdToken(`${header}.${payload}.sig`), /algorithm/i);
});

test('a forged signature is rejected', async () => {
  // Real header shape, garbage signature — must not authenticate.
  const header = b64({ alg: 'RS256', kid: 'deadbeef' });
  const payload = b64({ iss: 'accounts.google.com', aud: 'test-client-id.apps.googleusercontent.com', exp: Date.now() / 1000 + 60, sub: '1', email: 'a@b.c' });
  await assert.rejects(() => verifyGoogleIdToken(`${header}.${payload}.AAAA`));
});

test('the link token round-trips and carries the verified identity', () => {
  const claims = { sub: '12345', email: 'student@gmail.com', name: 'Ada', emailVerified: true };
  const token = makeLinkToken(claims);
  const back = readLinkToken(token);
  assert.equal(back.email, 'student@gmail.com');
  assert.equal(back.sub, '12345');
});

test('a tampered link token is rejected', () => {
  const token = makeLinkToken({ sub: '1', email: 'a@b.c' });
  const [body, sig] = token.split('.');
  const forged = Buffer.from(
    JSON.stringify({ sub: '2', email: 'victim@gmail.com', exp: Date.now() + 60000 })
  ).toString('base64url');
  assert.throws(() => readLinkToken(`${forged}.${sig}`), /could not be verified/i);
});

test('an expired link token is rejected', () => {
  const { createHmac } = require('node:crypto');
  const body = Buffer.from(
    JSON.stringify({ sub: '1', email: 'a@b.c', exp: Date.now() - 1000 })
  ).toString('base64url');
  const sig = createHmac('sha256', process.env.GOOGLE_CLIENT_SECRET).update(body).digest('base64url');
  assert.throws(() => readLinkToken(`${body}.${sig}`), /expired/i);
});

test('garbage in the link token slot never throws anything but ApiError', () => {
  for (const bad of ['', 'x', 'a.b.c', '.', 'null']) {
    assert.throws(() => readLinkToken(bad), (e) => e.status >= 400 && e.status < 500);
  }
});
