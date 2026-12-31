'use strict';

const assert = require('assert/strict');
const { test } = require('node:test');

const { DEFAULT_HOST, normalizeHost, hostnameOf } = require('../lib/host');

test('the default server is loca.lt', () => {
  assert.equal(DEFAULT_HOST, 'https://loca.lt');
});

test('normalizeHost accepts urls and bare host names', () => {
  assert.equal(normalizeHost('https://loca.lt'), 'https://loca.lt');
  assert.equal(normalizeHost('https://loca.lt/'), 'https://loca.lt');
  assert.equal(normalizeHost('loca.lt'), 'https://loca.lt');
  assert.equal(normalizeHost('http://example.com:8080/prefix/'), 'http://example.com:8080/prefix');
  assert.throws(() => normalizeHost('ftp://example.com'), /unsupported protocol ftp:/);
  assert.throws(() => normalizeHost('http://'), TypeError);
});

test('hostnameOf removes IPv6 brackets', () => {
  assert.equal(hostnameOf('https://loca.lt'), 'loca.lt');
  assert.equal(hostnameOf('http://[::1]:3000'), '::1');
});
