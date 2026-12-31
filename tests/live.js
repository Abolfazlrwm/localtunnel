'use strict';

// End-to-end tests through the public server at https://loca.lt; they need internet
// access, so `npm test` skips them. Run with: npm run test:live

const assert = require('assert/strict');
const http = require('http');
const net = require('net');
const { once } = require('events');
const { test } = require('node:test');

const localtunnel = require('..');
const { fetchTunnelPassword } = require('../lib/tunnelPassword');
const { MockSocksProxy } = require('./mockProxy');

test('serves a local server through loca.lt', async () => {
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/plain');
    res.end(`hello from ${req.url}`);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const tunnel = await localtunnel({ port: server.address().port });
  try {
    assert.match(tunnel.url, /^https:\/\/[a-z0-9-]+\.loca\.lt$/);
    await once(tunnel, 'url');

    // the header skips the reminder page that loca.lt shows to web browsers
    const response = await fetch(`${tunnel.url}/live-test?ok=1`, {
      headers: { 'bypass-tunnel-reminder': 'true' },
      signal: AbortSignal.timeout(30000),
    });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'hello from /live-test?ok=1');
  } finally {
    tunnel.close();
    server.closeAllConnections();
    server.close();
  }
});

test('finds the tunnel password', async () => {
  const password = await fetchTunnelPassword();
  assert.ok(password && net.isIP(password), `unexpected password: ${password}`);
});

test('talks to loca.lt over HTTPS through a SOCKS5 proxy', async () => {
  // a local SOCKS5 proxy that connects directly, to check TLS through a proxy
  const proxy = await new MockSocksProxy().start();
  try {
    const password = await fetchTunnelPassword({ proxy: proxy.url });
    assert.ok(password && net.isIP(password), `unexpected password: ${password}`);
    assert.deepEqual(proxy.targets, ['loca.lt:443']);
  } finally {
    await proxy.close();
  }
});
