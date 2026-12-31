'use strict';

const assert = require('assert/strict');
const { once } = require('events');
const { test, before, after } = require('node:test');

const localtunnel = require('..');
const Tunnel = require('../lib/Tunnel');
const {
  MockTunnelServer,
  startLocalServer,
  stopServer,
  waitFor,
} = require('./mockServer');

let localServer;
let localPort;

before(async () => {
  localServer = await startLocalServer();
  localPort = localServer.address().port;
});

after(() => stopServer(localServer));

// Starts a mock server and opens a tunnel to it; both are closed afterwards.
async function withTunnel(mockOptions, tunnelOptions, fn) {
  const mock = await new MockTunnelServer(mockOptions).start();
  let tunnel;
  try {
    tunnel = await localtunnel({ port: localPort, host: mock.host, ...tunnelOptions });
    await fn(tunnel, mock);
  } finally {
    if (tunnel) {
      // connections that are still being opened fail once the mock server is gone
      tunnel.on('error', () => {});
      tunnel.close();
    }
    await mock.close();
  }
}

test('opens a tunnel and forwards requests to the local server', () =>
  withTunnel({}, {}, async (tunnel, mock) => {
    assert.equal(tunnel.url, 'https://mock1.mock.test');
    assert.equal(tunnel.clientId, 'mock1');
    assert.deepEqual(mock.registrations, ['/?new']);

    const [url] = await once(tunnel, 'url');
    assert.equal(url, 'https://mock1.mock.test');

    const response = await mock.request('mock1', { path: '/hello?name=lt' });
    assert.equal(response.status, 200);
    assert.equal(response.body, 'GET /hello?name=lt host=mock1.mock.test');
  }));

test('replaces used connections so that many requests can be served', () =>
  withTunnel({ maxConn: 2 }, {}, async (tunnel, mock) => {
    for (let i = 0; i < 6; i++) {
      const response = await mock.request('mock1', {
        method: 'POST',
        path: `/items/${i}`,
        body: 'x'.repeat(1000),
      });
      assert.equal(response.body, `POST /items/${i} host=mock1.mock.test`);
    }
    await waitFor(() => mock.connections('mock1') === 2);
  }));

test('emits a request event for each request', () =>
  withTunnel({}, {}, async (tunnel, mock) => {
    const seen = [];
    tunnel.on('request', info => seen.push(info));
    await mock.request('mock1', { method: 'PUT', path: '/a' });
    await mock.request('mock1', { path: '/b?c=d' });
    assert.deepEqual(seen, [
      { method: 'PUT', path: '/a' },
      { method: 'GET', path: '/b?c=d' },
    ]);
  }));

test('supports the callback API', async () => {
  const mock = await new MockTunnelServer().start();
  try {
    const tunnel = await new Promise((resolve, reject) => {
      const returned = localtunnel(localPort, { host: mock.host }, (err, opened) =>
        err ? reject(err) : resolve(opened)
      );
      assert.ok(returned instanceof Tunnel);
    });
    assert.equal(tunnel.url, 'https://mock1.mock.test');
    tunnel.on('error', () => {});
    tunnel.close();
  } finally {
    await mock.close();
  }
});

test('requests the given subdomain', () =>
  withTunnel({}, { subdomain: 'myapp' }, async (tunnel, mock) => {
    assert.deepEqual(mock.registrations, ['/myapp']);
    assert.equal(tunnel.clientId, 'myapp');
    assert.equal(tunnel.url, 'https://myapp.mock.test');
  }));

test('rejects an invalid host', async () => {
  await assert.rejects(
    localtunnel({ port: localPort, host: 'ftp://example.com' }),
    /invalid host "ftp:\/\/example.com"/
  );
});

test('reports an error when the tunnel port refuses connections', () =>
  withTunnel({ refuseConnections: true }, {}, async tunnel => {
    const [error] = await once(tunnel, 'error');
    assert.match(
      error.message,
      /^connection refused: 127\.0\.0\.1:\d+ \(check your firewall settings\)$/
    );
  }));

test('close() closes all tunnel connections', () =>
  withTunnel({ maxConn: 3 }, {}, async (tunnel, mock) => {
    await waitFor(() => mock.connections('mock1') === 3);
    const closed = once(tunnel, 'close');
    tunnel.close();
    await closed;
    await waitFor(() => mock.connections('mock1') === 0);
  }));

test('does not modify the options object', () => {
  const options = { port: 1234 };
  const tunnel = new Tunnel(options);
  assert.deepEqual(options, { port: 1234 });
  assert.equal(tunnel.opts.host, 'https://loca.lt');
});
