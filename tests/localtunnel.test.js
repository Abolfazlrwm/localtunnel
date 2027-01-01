'use strict';

const assert = require('assert/strict');
const http = require('http');
const { once } = require('events');
const { test, before, after } = require('node:test');

const localtunnel = require('..');
const Tunnel = require('../lib/Tunnel');
const {
  MockTunnelServer,
  startLocalServer,
  stopServer,
  unusedPort,
  waitFor,
} = require('./mockServer');

let localServer;
let localPort;

before(async () => {
  localServer = await startLocalServer();
  localPort = localServer.address().port;
});

after(() => stopServer(localServer));

function openTunnel(tunnel) {
  return new Promise((resolve, reject) => {
    tunnel.open(err => (err ? reject(err) : resolve(tunnel)));
  });
}

// Starts a mock server and opens a tunnel to it; both are closed afterwards.
async function withTunnel(mockOptions, tunnelOptions, fn) {
  const mock = await new MockTunnelServer(mockOptions).start();
  let tunnel;
  try {
    tunnel = await localtunnel({ port: localPort, host: mock.host, ...tunnelOptions });
    await fn(tunnel, mock);
  } finally {
    if (tunnel) {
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
    assert.deepEqual(
      seen.map(({ method, path }) => ({ method, path })),
      [
        { method: 'PUT', path: '/a' },
        { method: 'GET', path: '/b?c=d' },
      ]
    );
    assert.ok(seen[1].id > seen[0].id);
    assert.deepEqual(seen[1].requestHeaders.find(([name]) => name.toLowerCase() === 'host'), [
      'host',
      'mock1.mock.test',
    ]);
  }));

test('reports the status, size and duration of each response', () =>
  withTunnel({}, {}, async (tunnel, mock) => {
    const responses = [];
    tunnel.on('response', exchange => responses.push(exchange));
    await mock.request('mock1', { method: 'POST', path: '/items', body: 'hello' });
    await waitFor(() => responses.length === 1);

    const [exchange] = responses;
    assert.equal(exchange.method, 'POST');
    assert.equal(exchange.path, '/items');
    assert.equal(exchange.status, 200);
    assert.equal(exchange.statusText, 'OK');
    assert.equal(exchange.requestSize, 5);
    assert.equal(exchange.responseSize, Buffer.byteLength('POST /items host=mock1.mock.test'));
    assert.ok(exchange.duration >= 0);
    assert.equal(exchange.requestBody, undefined, 'bodies are only kept on request');
  }));

test('keeps request and response bodies up to capture_body_limit', () =>
  withTunnel({}, { capture_body_limit: 4 }, async (tunnel, mock) => {
    const [exchange] = await Promise.all([
      once(tunnel, 'response').then(([finished]) => finished),
      mock.request('mock1', { method: 'POST', path: '/echo', body: 'hello' }),
    ]);
    assert.equal(exchange.requestBody.toString(), 'hell');
    assert.equal(exchange.requestSize, 5);
    assert.equal(exchange.responseBody.toString(), 'POST');
    assert.equal(exchange.responseSize, Buffer.byteLength('POST /echo host=mock1.mock.test'));
  }));

test('reports requests that never got a response', async () => {
  const hangUp = http.createServer(req => req.socket.destroy());
  hangUp.listen(0, '127.0.0.1');
  await once(hangUp, 'listening');
  const mock = await new MockTunnelServer().start();
  const tunnel = await localtunnel({ port: hangUp.address().port, host: mock.host });
  try {
    const answered = once(tunnel, 'response');
    await assert.rejects(mock.request('mock1', { path: '/gone' }));
    const [exchange] = await answered;
    assert.equal(exchange.path, '/gone');
    assert.equal(exchange.status, undefined);
    assert.match(exchange.error, /closed before the response was complete/);
  } finally {
    tunnel.close();
    await mock.close();
    await stopServer(hangUp);
  }
});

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

test('fails right away when the server refuses the subdomain', async () => {
  const mock = await new MockTunnelServer().start();
  try {
    const started = Date.now();
    await assert.rejects(
      localtunnel({ port: localPort, host: mock.host, subdomain: 'Not_Valid' }),
      /^Error: Invalid subdomain/
    );
    assert.ok(Date.now() - started < 2000, 'should not retry');
    assert.deepEqual(mock.registrations, ['/Not_Valid']);
  } finally {
    await mock.close();
  }
});

test('retries while the server is unavailable', async () => {
  const mock = await new MockTunnelServer({ failRegistrations: 2 }).start();
  const tunnel = new Tunnel({ port: localPort, host: mock.host });
  const retries = [];
  tunnel.on('retry', info => retries.push(info));
  try {
    await openTunnel(tunnel);
    assert.equal(tunnel.url, 'https://mock1.mock.test');
    assert.deepEqual(
      retries.map(({ attempt, delay }) => [attempt, delay]),
      [
        [1, 1000],
        [2, 2000],
      ]
    );
    assert.equal(retries[0].error.message, 'server is restarting');
    assert.equal(mock.registrations.length, 3);
  } finally {
    tunnel.close();
    await mock.close();
  }
});

test('retries while the server cannot be reached', async () => {
  const port = await unusedPort();
  const tunnel = new Tunnel({ port: localPort, host: `http://127.0.0.1:${port}` });
  const opening = openTunnel(tunnel);
  const [info] = await once(tunnel, 'retry');
  assert.equal(info.error.code, 'ECONNREFUSED');
  assert.equal(info.target, `http://127.0.0.1:${port}`);
  tunnel.close();
  await assert.rejects(opening, /closed before it was established/);
});

test('fails when the host is not a localtunnel server', async () => {
  const server = http.createServer((req, res) => res.end('<html>hello</html>'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await assert.rejects(
      localtunnel({ port: localPort, host: `http://127.0.0.1:${server.address().port}` }),
      /did not answer like a localtunnel server/
    );
  } finally {
    await stopServer(server);
  }
});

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

test('local_host rewrites the Host header of every request on a connection', () =>
  withTunnel({}, { local_host: '127.0.0.1' }, async (tunnel, mock) => {
    const raw = await mock.rawRequest(
      'mock1',
      'GET /first HTTP/1.1\r\nHost: mock1.mock.test\r\n\r\n' +
        'GET /second HTTP/1.1\r\nHost: mock1.mock.test\r\nConnection: close\r\n\r\n'
    );
    assert.match(raw, /GET \/first host=127\.0\.0\.1/);
    assert.match(raw, /GET \/second host=127\.0\.0\.1/);
  }));

test('waits for the local server to start', async () => {
  const mock = await new MockTunnelServer().start();
  const port = await unusedPort();
  const tunnel = await localtunnel({ port, host: mock.host });
  let lateServer;
  try {
    const pending = mock.request('mock1', { path: '/late' });
    await new Promise(resolve => setTimeout(resolve, 1500));
    lateServer = await startLocalServer({ port });
    const response = await pending;
    assert.equal(response.body, 'GET /late host=mock1.mock.test');
  } finally {
    tunnel.close();
    if (lateServer) {
      await stopServer(lateServer);
    }
    await mock.close();
  }
});

test('registers the tunnel again after the server dropped it', async () => {
  const mock = await new MockTunnelServer().start();
  const tunnel = new Tunnel({ port: localPort, host: mock.host });
  try {
    await openTunnel(tunnel);
    await mock.request('mock1', { path: '/before' });

    mock.dropTunnel('mock1');
    const [url] = await once(tunnel, 'url');
    assert.equal(url, 'https://mock1.mock.test');
    assert.deepEqual(mock.registrations, ['/?new', '/mock1']);

    const response = await mock.request('mock1', { path: '/again' });
    assert.equal(response.body, 'GET /again host=mock1.mock.test');
  } finally {
    tunnel.close();
    await mock.close();
  }
});

test('retries tunnel connections that the server closes right away', () =>
  withTunnel({ closeConnections: true }, {}, async (tunnel, mock) => {
    const [info] = await once(tunnel, 'retry');
    assert.equal(info.target, `127.0.0.1:${mock.tunnels.get('mock1').port}`);
    assert.equal(info.error.message, 'the server closed the connection');
    assert.equal(info.delay, 1000);
  }));

test('registers the tunnel again when its connections keep failing', async () => {
  const mock = await new MockTunnelServer({ maxConn: 5 }).start();
  const tunnel = new Tunnel({ port: localPort, host: mock.host });
  try {
    await openTunnel(tunnel);
    await mock.request('mock1', { path: '/before' });
    await waitFor(() => mock.connections('mock1') === 5);

    const reconnected = once(tunnel, 'url');
    mock.rejectConnections('mock1');
    const [url] = await reconnected;
    assert.equal(url, 'https://mock1.mock.test');
    assert.deepEqual(mock.registrations, ['/?new', '/mock1']);

    const response = await mock.request('mock1', { path: '/after' });
    assert.equal(response.body, 'GET /after host=mock1.mock.test');
  } finally {
    tunnel.close();
    await mock.close();
  }
});

test('auth answers requests without the credentials with 401', async () => {
  // a local server that tells whether it saw an Authorization header
  const echo = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/plain');
    res.end(`${req.method} ${req.url} auth=${req.headers.authorization || 'none'}`);
  });
  echo.listen(0, '127.0.0.1');
  await once(echo, 'listening');
  const mock = await new MockTunnelServer().start();
  const tunnel = await localtunnel({
    port: echo.address().port,
    host: mock.host,
    auth: 'admin:s3cret',
  });
  const responses = [];
  tunnel.on('response', exchange => responses.push(exchange));
  try {
    const refused = await mock.request('mock1', { path: '/private' });
    assert.equal(refused.status, 401);
    assert.equal(refused.headers['www-authenticate'], 'Basic realm="localtunnel", charset="UTF-8"');
    assert.equal(refused.body, 'Authentication required.\n');

    const wrong = await mock.request('mock1', {
      path: '/private',
      headers: { authorization: `Basic ${Buffer.from('admin:guess').toString('base64')}` },
    });
    assert.equal(wrong.status, 401);

    const allowed = await mock.request('mock1', {
      method: 'POST',
      path: '/private',
      headers: { authorization: `Basic ${Buffer.from('admin:s3cret').toString('base64')}` },
      body: 'hi',
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body, 'POST /private auth=none');

    await waitFor(() => responses.length === 3);
    assert.deepEqual(
      responses.map(exchange => exchange.status),
      [401, 401, 200]
    );
  } finally {
    tunnel.close();
    await mock.close();
    await stopServer(echo);
  }
});

test('rejects invalid auth options', async () => {
  const tunnel = new Tunnel({ port: localPort, host: 'http://127.0.0.1:9', auth: 'no-colon' });
  await assert.rejects(openTunnel(tunnel), /invalid auth: expected "user:password"/);
});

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
