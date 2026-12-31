'use strict';

const assert = require('assert/strict');
const { test } = require('node:test');

const HeaderHostTransformer = require('../lib/HeaderHostTransformer');

// Runs `input` through the transformer in pieces of `pieceSize` bytes.
function transform(input, { host = 'localhost', pieceSize = Infinity } = {}) {
  return new Promise((resolve, reject) => {
    const transformer = new HeaderHostTransformer({ host });
    const output = [];
    transformer.on('data', chunk => output.push(chunk));
    transformer.on('end', () => resolve(Buffer.concat(output)));
    transformer.on('error', reject);
    const data = Buffer.isBuffer(input) ? input : Buffer.from(input, 'latin1');
    const step = Math.max(1, Math.min(pieceSize, data.length));
    for (let offset = 0; offset < data.length; offset += step) {
      transformer.write(data.subarray(offset, offset + step));
    }
    transformer.end();
  });
}

// Checks the output when the input arrives at once, byte by byte and in odd pieces.
async function expectOutput(input, expected, options = {}) {
  const expectedBuffer = Buffer.isBuffer(expected) ? expected : Buffer.from(expected, 'latin1');
  for (const pieceSize of [Infinity, 1, 7]) {
    const output = await transform(input, { ...options, pieceSize });
    assert.deepEqual(output, expectedBuffer, `piece size ${pieceSize}`);
  }
}

const get = (path, host) => `GET ${path} HTTP/1.1\r\nHost: ${host}\r\nAccept: */*\r\n\r\n`;

test('replaces the Host header', () =>
  expectOutput(get('/', 'abc.loca.lt'), get('/', 'localhost')));

test('replaces the Host header of every request on a keep-alive connection', () =>
  expectOutput(
    get('/one', 'abc.loca.lt') + get('/two', 'abc.loca.lt'),
    get('/one', 'example.test') + get('/two', 'example.test'),
    { host: 'example.test' }
  ));

test('matches the header name in any case', () =>
  expectOutput(
    'GET / HTTP/1.1\r\nhost: abc.loca.lt\r\n\r\n',
    'GET / HTTP/1.1\r\nhost: localhost\r\n\r\n'
  ));

test('passes fixed-length bodies through byte for byte', () => {
  const allBytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  const body = Buffer.concat([Buffer.from('\r\nHost: not-a-header\r\n\r\n'), allBytes]);
  const head = `POST /upload HTTP/1.1\r\nHost: abc.loca.lt\r\nContent-Length: ${body.length}\r\n\r\n`;
  const input = Buffer.concat([
    Buffer.from(head, 'latin1'),
    body,
    Buffer.from(get('/next', 'abc.loca.lt'), 'latin1'),
  ]);
  const expected = Buffer.concat([
    Buffer.from(head.replace('abc.loca.lt', 'localhost'), 'latin1'),
    body,
    Buffer.from(get('/next', 'localhost'), 'latin1'),
  ]);
  return expectOutput(input, expected);
});

test('passes chunked bodies and trailers through', () => {
  const head =
    'POST /chunked HTTP/1.1\r\nHost: abc.loca.lt\r\nTransfer-Encoding: chunked\r\n\r\n';
  // one 16-byte chunk (with an extension) that looks like a header, then trailers
  const body = '10;ext=1\r\n\r\nHost: evil\r\n\r\n\r\n0\r\nX-Trailer: yes\r\n\r\n';
  return expectOutput(
    head + body + get('/next', 'abc.loca.lt'),
    head.replace('abc.loca.lt', 'localhost') + body + get('/next', 'localhost')
  );
});

test('passes everything through after a protocol upgrade', () => {
  const head =
    'GET /socket HTTP/1.1\r\nHost: abc.loca.lt\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n';
  const frames = 'GET / HTTP/1.1\r\nHost: inside-the-websocket\r\n\r\n';
  return expectOutput(head + frames, head.replace('abc.loca.lt', 'localhost') + frames);
});

test('tolerates empty lines between requests', () =>
  expectOutput(
    `${get('/a', 'x.loca.lt')}\r\n${get('/b', 'x.loca.lt')}`,
    `${get('/a', 'localhost')}\r\n${get('/b', 'localhost')}`
  ));

test('flushes an incomplete request head unchanged', () =>
  expectOutput('GET / HTTP/1.1\r\nHost: abc', 'GET / HTTP/1.1\r\nHost: abc'));
