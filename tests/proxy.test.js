'use strict';

const assert = require('assert/strict');
const { once } = require('events');
const { test, before, after } = require('node:test');

const localtunnel = require('..');
const { parseProxy, ipv6ToBuffer } = require('../lib/proxy');
const { fetchTunnelPassword } = require('../lib/tunnelPassword');
const { MockTunnelServer, startLocalServer, stopServer, unusedPort } = require('./mockServer');
const { MockSocksProxy, MockHttpProxy } = require('./mockProxy');

let localServer;
let localPort;

before(async () => {
  localServer = await startLocalServer();
  localPort = localServer.address().port;
});

after(() => stopServer(localServer));

test('parseProxy reads SOCKS5 and HTTP proxy urls', () => {
  assert.deepEqual(parseProxy('socks5://127.0.0.1:10808'), {
    type: 'socks5',
    host: '127.0.0.1',
    port: 10808,
    username: '',
    password: '',
  });
  assert.deepEqual(parseProxy('socks5h://me:p%40ss@proxy.example'), {
    type: 'socks5',
    host: 'proxy.example',
    port: 1080,
    username: 'me',
    password: 'p@ss',
  });
  assert.deepEqual(parseProxy('http://[::1]:10809'), {
    type: 'http',
    host: '::1',
    port: 10809,
    username: '',
    password: '',
  });
  assert.throws(() => parseProxy('127.0.0.1:10808'), /invalid proxy/);
  assert.throws(() => parseProxy('https://127.0.0.1:8443'), /unsupported protocol https/);
});

test('ipv6ToBuffer expands IPv6 addresses', () => {
  const hex = address => ipv6ToBuffer(address).toString('hex');
  assert.equal(hex('::1'), '00000000000000000000000000000001');
  assert.equal(hex('2001:db8::8a2e:370:7334'), '20010db80000000000008a2e03707334');
  assert.equal(hex('::ffff:192.0.2.1'), '00000000000000000000ffffc0000201');
  assert.equal(hex('1:2:3:4:5:6:7:8'), '00010002000300040005000600070008');
});

for (const [name, ProxyServer] of [
  ['SOCKS5', MockSocksProxy],
  ['HTTP', MockHttpProxy],
]) {
  test(`registers and tunnels through a ${name} proxy`, async () => {
    const proxy = await new ProxyServer().start();
    const mock = await new MockTunnelServer().start();
    const tunnel = await localtunnel({ port: localPort, host: mock.host, proxy: proxy.url });
    try {
      const response = await mock.request('mock1', { path: '/via-proxy' });
      assert.equal(response.body, 'GET /via-proxy host=mock1.mock.test');

      const apiAddress = new URL(mock.host).host;
      const tunnelAddress = `127.0.0.1:${mock.tunnels.get('mock1').port}`;
      assert.ok(proxy.targets.includes(apiAddress), `proxy targets: ${proxy.targets}`);
      assert.ok(proxy.targets.includes(tunnelAddress), `proxy targets: ${proxy.targets}`);
    } finally {
      tunnel.close();
      await mock.close();
      await proxy.close();
    }
  });
}

test('logs in to a SOCKS5 proxy with a username and password', async () => {
  const proxy = await new MockSocksProxy({ username: 'me', password: 's3cret' }).start();
  const mock = await new MockTunnelServer().start();
  try {
    const tunnel = await localtunnel({ port: localPort, host: mock.host, proxy: proxy.url });
    const response = await mock.request('mock1');
    assert.equal(response.status, 200);
    tunnel.close();

    const wrongPassword = proxy.url.replace('s3cret', 'wrong');
    await assert.rejects(
      localtunnel({ port: localPort, host: mock.host, proxy: wrongPassword }),
      /the SOCKS proxy rejected the username or password/
    );
  } finally {
    await mock.close();
    await proxy.close();
  }
});

test('reports when the proxy is not running', async () => {
  const port = await unusedPort();
  const tunnel = new localtunnel.Tunnel({
    port: localPort,
    host: 'https://loca.lt',
    proxy: `socks5://127.0.0.1:${port}`,
  });
  const opening = new Promise((resolve, reject) =>
    tunnel.open(err => (err ? reject(err) : resolve()))
  );
  const [info] = await once(tunnel, 'retry');
  assert.match(info.error.message, /^cannot connect to the proxy 127\.0\.0\.1:\d+/);
  tunnel.close();
  await assert.rejects(opening, /closed before it was established/);
});

test('reports a refused tunnel port through a SOCKS5 proxy too', async () => {
  const proxy = await new MockSocksProxy().start();
  const mock = await new MockTunnelServer({ refuseConnections: true }).start();
  const tunnel = await localtunnel({ port: localPort, host: mock.host, proxy: proxy.url });
  try {
    const [error] = await once(tunnel, 'error');
    assert.match(error.message, /^connection refused: 127\.0\.0\.1:\d+/);
  } finally {
    tunnel.close();
    await mock.close();
    await proxy.close();
  }
});

test('rejects an invalid proxy url', async () => {
  await assert.rejects(
    localtunnel({ port: localPort, proxy: '127.0.0.1:10808' }),
    /invalid proxy "127.0.0.1:10808"/
  );
});

test('asks for the tunnel password through the proxy', async () => {
  const proxy = await new MockSocksProxy().start();
  const mock = await new MockTunnelServer().start();
  try {
    const password = await fetchTunnelPassword({
      proxy: proxy.url,
      url: `${mock.host}/mytunnelpassword`,
    });
    assert.equal(password, '127.0.0.1');
    assert.ok(proxy.targets.includes(new URL(mock.host).host));
  } finally {
    await mock.close();
    await proxy.close();
  }
});
