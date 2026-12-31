'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test } = require('node:test');

const TunnelCluster = require('../lib/TunnelCluster');

test('local HTTPS works without certificate files', () => {
  const cluster = new TunnelCluster({ local_https: true });
  assert.deepEqual(cluster._getLocalTlsOptions(), {});
});

test('allow_invalid_cert skips the certificate checks', () => {
  const cluster = new TunnelCluster({
    local_https: true,
    allow_invalid_cert: true,
    local_cert: 'does-not-exist.pem',
  });
  assert.deepEqual(cluster._getLocalTlsOptions(), { rejectUnauthorized: false });
});

test('certificate files are read once', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-certs-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const ca = path.join(directory, 'ca.pem');
  fs.writeFileSync(ca, 'first');

  const cluster = new TunnelCluster({ local_https: true, local_ca: ca });
  assert.deepEqual(cluster._getLocalTlsOptions().ca.map(String), ['first']);

  fs.writeFileSync(ca, 'second');
  assert.deepEqual(cluster._getLocalTlsOptions().ca.map(String), ['first']);
});

test('a missing certificate file is an error', () => {
  const cluster = new TunnelCluster({ local_https: true, local_cert: 'does-not-exist.pem' });
  assert.throws(() => cluster._getLocalTlsOptions(), { code: 'ENOENT' });
});
