'use strict';

const assert = require('assert/strict');
const http = require('http');
const net = require('net');
const zlib = require('zlib');
const { EventEmitter, once } = require('events');
const { test } = require('node:test');

const Tunnel = require('../lib/Tunnel');
const { createExchange, addBody, finishExchange } = require('../lib/exchange');
const { startInspector, BODY_LIMIT } = require('../lib/inspector');
const ExchangeStore = require('../lib/inspector/store');
const { describeBody } = require('../lib/inspector/bodies');
const { isLocalHost, ACTION_HEADER } = require('../lib/inspector/server');
const { MockTunnelServer, startLocalServer, stopServer, waitFor } = require('./mockServer');

// Sends a request to the inspector and resolves with status, headers and body text.
function call(port, { method = 'GET', path = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        const isJson = /json/.test(res.headers['content-type'] || '');
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: isJson && text ? JSON.parse(text) : text,
        });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

// A finished exchange as TunnelCluster would emit it.
function makeExchange({ method = 'GET', path = '/', headers = [], requestBody, status = 200, responseHeaders = [], responseBody }) {
  const exchange = createExchange({ method, path, httpVersion: '1.1', headers });
  if (requestBody) {
    addBody(exchange, 'request', Buffer.from(requestBody), BODY_LIMIT);
  }
  exchange.status = status;
  exchange.statusText = 'OK';
  exchange.responseHeaders = responseHeaders;
  if (responseBody) {
    addBody(exchange, 'response', Buffer.from(responseBody), BODY_LIMIT);
  }
  return finishExchange(exchange);
}

// Emits an exchange on a stand-in tunnel like a real one would.
function deliver(tunnel, exchange) {
  tunnel.emit('request', exchange);
  tunnel.emit('response', exchange);
}

async function withInspector(fn) {
  const tunnel = new EventEmitter();
  const inspector = await startInspector({
    tunnel,
    port: 0,
    fallback: false,
    status: { url: 'https://abc.mock.test', local: 'http://localhost:3000' },
  });
  try {
    await fn({ tunnel, inspector });
  } finally {
    inspector.close();
  }
}

test('the store keeps the most recent exchanges', () => {
  const store = new ExchangeStore({ limit: 2 });
  const events = [];
  store.on('request', exchange => events.push(`request ${exchange.path}`));
  store.on('response', exchange => events.push(`response ${exchange.path}`));

  const first = makeExchange({ path: '/1' });
  const second = makeExchange({ path: '/2' });
  const third = makeExchange({ path: '/3' });
  store.add(first);
  store.add(second);
  store.add(third);
  store.update(first); // dropped already: no event
  store.update(third);

  assert.deepEqual(
    store.list().map(exchange => exchange.path),
    ['/3', '/2']
  );
  assert.equal(store.get(first.id), undefined);
  assert.deepEqual(events, ['request /1', 'request /2', 'request /3', 'response /3']);

  store.clear();
  assert.deepEqual(store.list(), []);
});

test('describeBody shows text and keeps binary data as base64', () => {
  assert.equal(describeBody(undefined, 0, []), null);

  const json = describeBody(Buffer.from('{"a":1}'), 7, [['Content-Type', 'application/json']]);
  assert.deepEqual(json, {
    size: 7,
    captured: 7,
    truncated: false,
    contentType: 'application/json',
    text: '{"a":1}',
  });

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const binary = describeBody(png, png.length, [['content-type', 'image/png']]);
  assert.equal(binary.text, undefined);
  assert.equal(binary.base64, png.toString('base64'));

  const untyped = describeBody(Buffer.from([0x00, 0x01, 0x02]), 3, []);
  assert.equal(untyped.base64, 'AAEC');
  assert.equal(describeBody(Buffer.from('plain words'), 11, []).text, 'plain words');

  const latin1 = describeBody(Buffer.from([0x63, 0x61, 0x66, 0xe9]), 4, [
    ['content-type', 'text/plain; charset=iso-8859-1'],
  ]);
  assert.equal(latin1.text, 'caf\u00e9');
});

test('describeBody decodes compressed bodies, also when they were cut off', () => {
  const original = JSON.stringify({ items: Array.from({ length: 200 }, (_, index) => `item ${index}`) });
  const headers = [
    ['content-type', 'application/json'],
    ['content-encoding', 'gzip'],
  ];
  const gzipped = zlib.gzipSync(original);
  const full = describeBody(gzipped, gzipped.length, headers);
  assert.equal(full.decoded, true);
  assert.equal(full.contentEncoding, 'gzip');
  assert.equal(full.text, original);

  const brotli = zlib.brotliCompressSync(original);
  assert.equal(describeBody(brotli, brotli.length, [['content-encoding', 'br']]).text, original);

  const deflated = zlib.deflateRawSync(original);
  assert.equal(describeBody(deflated, deflated.length, [['content-encoding', 'deflate']]).text, original);

  const partial = describeBody(gzipped.subarray(0, 200), gzipped.length, headers);
  assert.equal(partial.truncated, true);
  assert.equal(partial.decoded, true);
  assert.ok(original.startsWith(partial.text));
  assert.ok(partial.text.length > 0);

  const unknown = describeBody(Buffer.from('abc'), 3, [['content-encoding', 'x-custom']]);
  assert.equal(unknown.decoded, false);
  assert.equal(unknown.base64, 'YWJj');
});

test('isLocalHost only accepts loopback names on the inspector port', () => {
  assert.equal(isLocalHost('127.0.0.1:4040', 4040), true);
  assert.equal(isLocalHost('localhost:4040', 4040), true);
  assert.equal(isLocalHost('LOCALHOST:4040', 4040), true);
  assert.equal(isLocalHost('[::1]:4040', 4040), true);
  assert.equal(isLocalHost('localhost', 80), true);
  assert.equal(isLocalHost('localhost:4041', 4040), false);
  assert.equal(isLocalHost('evil.example:4040', 4040), false);
  assert.equal(isLocalHost('127.0.0.1.evil.example:4040', 4040), false);
  assert.equal(isLocalHost(undefined, 4040), false);
});

test('the API lists requests and returns their details', async () => {
  await withInspector(async ({ tunnel, inspector }) => {
    const login = makeExchange({
      method: 'POST',
      path: '/login?next=%2Fhome',
      headers: [
        ['Host', 'abc.mock.test'],
        ['Content-Type', 'application/json'],
      ],
      requestBody: '{"user":"sara"}',
      status: 201,
      responseHeaders: [['content-type', 'text/plain']],
      responseBody: 'welcome',
    });
    deliver(tunnel, makeExchange({ path: '/first' }));
    deliver(tunnel, login);

    const list = await call(inspector.port, { path: '/api/requests' });
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.body.map(item => item.path),
      ['/login?next=%2Fhome', '/first']
    );
    assert.equal(list.body[0].status, 201);
    assert.equal(typeof list.body[0].startTime, 'number');

    const detail = await call(inspector.port, { path: `/api/requests/${login.id}` });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.method, 'POST');
    assert.deepEqual(detail.body.requestHeaders, [
      ['Host', 'abc.mock.test'],
      ['Content-Type', 'application/json'],
    ]);
    assert.equal(detail.body.requestBody.text, '{"user":"sara"}');
    assert.equal(detail.body.responseBody.text, 'welcome');

    const missing = await call(inspector.port, { path: '/api/requests/987654' });
    assert.equal(missing.status, 404);

    const status = await call(inspector.port, { path: '/api/status' });
    assert.equal(status.body.url, 'https://abc.mock.test');
    assert.equal(status.body.captureLimit, BODY_LIMIT);
    assert.equal(status.body.limit, 100);
  });
});

test('the page is served with a strict content security policy', async () => {
  await withInspector(async ({ inspector }) => {
    const page = await call(inspector.port, { path: '/' });
    assert.equal(page.status, 200);
    assert.match(page.headers['content-type'], /^text\/html/);
    const nonce = /script-src 'nonce-([^']+)'/.exec(page.headers['content-security-policy'])[1];
    assert.match(page.headers['content-security-policy'], /default-src 'none'/);
    assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.ok(page.body.includes(`<script nonce="${nonce}">`));
    assert.ok(page.body.includes(`<style nonce="${nonce}">`));
    assert.ok(!page.body.includes('__CSP_NONCE__'));
    assert.equal(page.headers['x-content-type-options'], 'nosniff');

    const again = await call(inspector.port, { path: '/' });
    assert.notEqual(/nonce-([^']+)'/.exec(again.headers['content-security-policy'])[1], nonce);
  });
});

test('the inspector refuses foreign hosts and unmarked changes', async () => {
  await withInspector(async ({ tunnel, inspector }) => {
    deliver(tunnel, makeExchange({ path: '/kept' }));

    const rebound = await call(inspector.port, {
      path: '/api/requests',
      headers: { host: `attacker.example:${inspector.port}` },
    });
    assert.equal(rebound.status, 403);

    const unmarked = await call(inspector.port, { method: 'DELETE', path: '/api/requests' });
    assert.equal(unmarked.status, 403);
    assert.equal((await call(inspector.port, { path: '/api/requests' })).body.length, 1);

    const marked = await call(inspector.port, {
      method: 'DELETE',
      path: '/api/requests',
      headers: { [ACTION_HEADER]: '1' },
    });
    assert.equal(marked.status, 204);
    assert.deepEqual((await call(inspector.port, { path: '/api/requests' })).body, []);
  });
});

test('the event stream sends a snapshot, then every change', async () => {
  await withInspector(async ({ tunnel, inspector }) => {
    deliver(tunnel, makeExchange({ path: '/before' }));

    const req = http.get({ host: '127.0.0.1', port: inspector.port, path: '/api/events' });
    const [res] = await once(req, 'response');
    assert.match(res.headers['content-type'], /^text\/event-stream/);
    let stream = '';
    res.setEncoding('utf8');
    res.on('data', chunk => {
      stream += chunk;
    });

    try {
      await waitFor(() => stream.includes('event: snapshot'));
      const snapshot = JSON.parse(/event: snapshot\ndata: (.*)\n/.exec(stream)[1]);
      assert.deepEqual(
        snapshot.requests.map(item => item.path),
        ['/before']
      );
      assert.equal(snapshot.status.url, 'https://abc.mock.test');

      const live = makeExchange({ path: '/live' });
      tunnel.emit('request', live);
      await waitFor(() => /event: request\ndata: .*"\/live"/.test(stream));
      tunnel.emit('response', live);
      await waitFor(() => /event: response\ndata: .*"\/live"/.test(stream));

      inspector.setStatus({ password: '203.0.113.7' });
      await waitFor(() => /event: status\ndata: .*203\.0\.113\.7/.test(stream));
    } finally {
      req.destroy();
    }
  });
});

test('a busy default port moves on to the next one', async () => {
  const blocker = net.createServer();
  blocker.listen(0, '127.0.0.1');
  await once(blocker, 'listening');
  const busyPort = blocker.address().port;
  try {
    const inspector = await startInspector({ port: busyPort, fallback: true });
    assert.notEqual(inspector.port, busyPort);
    assert.equal(inspector.url, `http://127.0.0.1:${inspector.port}`);
    inspector.close();

    await assert.rejects(startInspector({ port: busyPort, fallback: false }), { code: 'EADDRINUSE' });
  } finally {
    blocker.close();
  }
});

test('requests through a real tunnel show up with their bodies', async () => {
  const localServer = await startLocalServer();
  const mock = await new MockTunnelServer().start();
  const tunnel = new Tunnel({
    port: localServer.address().port,
    host: mock.host,
    capture_body_limit: BODY_LIMIT,
  });
  const inspector = await startInspector({ tunnel, port: 0, fallback: false });
  try {
    await new Promise((resolve, reject) => tunnel.open(err => (err ? reject(err) : resolve())));
    const response = await mock.request(tunnel.clientId, {
      method: 'PUT',
      path: '/items/7',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"lamp"}',
    });
    assert.equal(response.status, 200);

    await waitFor(() => inspector.store.list().some(exchange => exchange.duration !== undefined));
    const [item] = (await call(inspector.port, { path: '/api/requests' })).body;
    assert.equal(item.method, 'PUT');
    assert.equal(item.path, '/items/7');
    assert.equal(item.status, 200);

    const detail = (await call(inspector.port, { path: `/api/requests/${item.id}` })).body;
    assert.equal(detail.requestBody.text, '{"name":"lamp"}');
    assert.equal(detail.responseBody.text, `PUT /items/7 host=${tunnel.clientId}.mock.test`);
  } finally {
    inspector.close();
    tunnel.close();
    await mock.close();
    await stopServer(localServer);
  }
});

// A local server that answers with the request it received.
async function startEchoServer() {
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.end(
        JSON.stringify({
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: Buffer.concat(chunks).toString(),
        })
      );
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function withReplayInspector(tunnelOptions, fn) {
  const tunnel = new EventEmitter();
  tunnel.opts = tunnelOptions;
  const inspector = await startInspector({ tunnel, port: 0, fallback: false });
  try {
    await fn({ tunnel, inspector });
  } finally {
    inspector.close();
  }
}

const replayCall = (inspector, id) =>
  call(inspector.port, {
    method: 'POST',
    path: `/api/requests/${id}/replay`,
    headers: { [ACTION_HEADER]: '1' },
  });

test('a recorded request can be replayed to the local server', async () => {
  const echo = await startEchoServer();
  try {
    await withReplayInspector({ port: echo.address().port }, async ({ tunnel, inspector }) => {
      const original = makeExchange({
        method: 'POST',
        path: '/hooks?x=1',
        headers: [
          ['Host', 'abc.mock.test'],
          ['Content-Type', 'application/json'],
          ['Transfer-Encoding', 'chunked'],
          ['X-Signature', 'sha256=abc'],
        ],
        requestBody: '{"event":"push"}',
      });
      deliver(tunnel, original);

      const status = await call(inspector.port, { path: '/api/status' });
      assert.equal(status.body.replay, true);

      const replayed = await replayCall(inspector, original.id);
      assert.equal(replayed.status, 200);
      assert.equal(replayed.body.replayOf, original.id);
      assert.equal(replayed.body.status, 200);
      assert.notEqual(replayed.body.id, original.id);

      const list = (await call(inspector.port, { path: '/api/requests' })).body;
      assert.deepEqual(
        list.map(item => item.id),
        [replayed.body.id, original.id]
      );

      const detail = (await call(inspector.port, { path: `/api/requests/${replayed.body.id}` })).body;
      const received = JSON.parse(detail.responseBody.text);
      assert.equal(received.method, 'POST');
      assert.equal(received.url, '/hooks?x=1');
      assert.equal(received.body, '{"event":"push"}');
      assert.equal(received.headers.host, 'abc.mock.test');
      assert.equal(received.headers['x-signature'], 'sha256=abc');
      assert.equal(received.headers['content-length'], '16');
      assert.equal(received.headers['transfer-encoding'], undefined);
      assert.equal(detail.requestBody.text, '{"event":"push"}');
    });

    // with --local-host the Host header is rewritten, like requests through the tunnel
    await withReplayInspector(
      { port: echo.address().port, local_host: '127.0.0.1' },
      async ({ tunnel, inspector }) => {
        const original = makeExchange({ path: '/host', headers: [['Host', 'abc.mock.test']] });
        deliver(tunnel, original);
        const replayed = await replayCall(inspector, original.id);
        const detail = (await call(inspector.port, { path: `/api/requests/${replayed.body.id}` })).body;
        assert.equal(JSON.parse(detail.responseBody.text).headers.host, '127.0.0.1');
      }
    );
  } finally {
    await stopServer(echo);
  }
});

test('requests whose body was cut off are not replayed', async () => {
  await withReplayInspector({ port: 1 }, async ({ tunnel, inspector }) => {
    const original = createExchange({ method: 'POST', path: '/upload', httpVersion: '1.1', headers: [] });
    addBody(original, 'request', Buffer.from('0123456789'), 4);
    deliver(tunnel, finishExchange(original));

    const replayed = await replayCall(inspector, original.id);
    assert.equal(replayed.status, 409);
    assert.match(replayed.body.error, /only the beginning of the request body was kept/);
    assert.equal(inspector.store.list().length, 1);
  });
});

test('a replay to a local server that is down is recorded as failed', async () => {
  const echo = await startEchoServer();
  const port = echo.address().port;
  await stopServer(echo);
  await withReplayInspector({ port, local_host: '127.0.0.1' }, async ({ tunnel, inspector }) => {
    const original = makeExchange({ path: '/down' });
    deliver(tunnel, original);

    const replayed = await replayCall(inspector, original.id);
    assert.equal(replayed.status, 502);
    assert.match(replayed.body.error, /could not replay the request to 127\.0\.0\.1/);
    const [failed] = inspector.store.list();
    assert.equal(failed.replayOf, original.id);
    assert.match(failed.error, /could not replay/);
    assert.equal(typeof failed.duration, 'number');
  });
});

test('without a tunnel there is nothing to replay to', async () => {
  await withInspector(async ({ tunnel, inspector }) => {
    const original = makeExchange({ path: '/x' });
    deliver(tunnel, original);
    assert.equal((await call(inspector.port, { path: '/api/status' })).body.replay, false);
    assert.equal((await replayCall(inspector, original.id)).status, 404);
  });
});

test('replay leaves out the tunnel credentials of --auth', async () => {
  const echo = await startEchoServer();
  try {
    await withReplayInspector(
      { port: echo.address().port, local_host: '127.0.0.1', auth: 'admin:s3cret' },
      async ({ tunnel, inspector }) => {
        const original = makeExchange({
          path: '/private',
          headers: [
            ['Host', 'abc.mock.test'],
            ['Authorization', `Basic ${Buffer.from('admin:s3cret').toString('base64')}`],
          ],
        });
        deliver(tunnel, original);
        const replayed = await replayCall(inspector, original.id);
        const detail = (await call(inspector.port, { path: `/api/requests/${replayed.body.id}` })).body;
        assert.equal(JSON.parse(detail.responseBody.text).headers.authorization, undefined);
      }
    );
  } finally {
    await stopServer(echo);
  }
});

test('the QR code of the public url is served as an SVG image', async () => {
  await withInspector(async ({ inspector }) => {
    const qr = await call(inspector.port, { path: '/api/qr.svg' });
    assert.equal(qr.status, 200);
    assert.match(qr.headers['content-type'], /^image\/svg\+xml/);
    assert.ok(qr.body.startsWith('<svg '));
  });

  const withoutUrl = await startInspector({ port: 0, fallback: false });
  try {
    assert.equal((await call(withoutUrl.port, { path: '/api/qr.svg' })).status, 404);
  } finally {
    withoutUrl.close();
  }
});
