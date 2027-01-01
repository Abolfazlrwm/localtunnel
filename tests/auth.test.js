'use strict';

const assert = require('assert/strict');
const { test } = require('node:test');

const {
  parseCredentials,
  basicAuthChecker,
  UNAUTHORIZED_RESPONSE,
} = require('../lib/auth');

const basic = value => `Basic ${Buffer.from(value).toString('base64')}`;

test('parseCredentials splits user and password at the first colon', () => {
  assert.deepEqual(parseCredentials('admin:s3cret'), { user: 'admin', password: 's3cret' });
  assert.deepEqual(parseCredentials('admin:a:b'), { user: 'admin', password: 'a:b' });
  assert.equal(parseCredentials('admin'), null);
  assert.equal(parseCredentials(':s3cret'), null);
  assert.equal(parseCredentials('admin:'), null);
  assert.equal(parseCredentials(undefined), null);
});

test('basicAuthChecker accepts only the right credentials', () => {
  const check = basicAuthChecker({ user: 'admin', password: 'p\u00e4ss:word' });
  assert.equal(check(basic('admin:p\u00e4ss:word')), true);
  assert.equal(check(`basic ${Buffer.from('admin:p\u00e4ss:word').toString('base64')}`), true);
  assert.equal(check(basic('admin:wrong')), false);
  assert.equal(check(basic('admin:p\u00e4ss')), false);
  assert.equal(check(basic('admin:p\u00e4ss:word!')), false);
  assert.equal(check(basic('Admin:p\u00e4ss:word')), false);
  assert.equal(check('Bearer abc'), false);
  assert.equal(check('Basic not base64!'), false);
  assert.equal(check(''), false);
  assert.equal(check(undefined), false);
});

test('the 401 response asks the browser for credentials and closes the connection', () => {
  const text = UNAUTHORIZED_RESPONSE.toString();
  assert.match(text, /^HTTP\/1\.1 401 Unauthorized\r\n/);
  assert.match(text, /\r\nWWW-Authenticate: Basic realm="localtunnel", charset="UTF-8"\r\n/);
  assert.match(text, /\r\nConnection: close\r\n/);
  const [head, body] = text.split('\r\n\r\n');
  assert.match(head, new RegExp(`Content-Length: ${Buffer.byteLength(body)}`));
});
