'use strict';

const assert = require('assert/strict');
const { test } = require('node:test');

const { ResponseParser } = require('../lib/http');

// Feeds `input` to a ResponseParser in pieces and returns the finished responses.
function parse(input, methods, { pieceSize = Infinity, end = true } = {}) {
  const responses = [];
  let current = null;
  const parser = new ResponseParser({
    onResponse: response => {
      current = { ...response, size: 0 };
    },
    onBody: data => {
      current.size += data.length;
    },
    onResponseEnd: () => {
      responses.push(current);
    },
  });
  methods.forEach(method => parser.expect(method));
  const data = Buffer.from(input, 'latin1');
  const step = Math.max(1, Math.min(pieceSize, data.length));
  for (let offset = 0; offset < data.length; offset += step) {
    parser.push(data.subarray(offset, offset + step));
  }
  if (end) {
    parser.end();
  }
  return responses.map(({ status, statusText, size }) => ({ status, statusText, size }));
}

function expectResponses(input, methods, expected, options) {
  for (const pieceSize of [Infinity, 1, 3]) {
    assert.deepEqual(parse(input, methods, { ...options, pieceSize }), expected, `piece size ${pieceSize}`);
  }
}

test('reads a response with a Content-Length', () =>
  expectResponses('HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello', ['GET'], [
    { status: 200, statusText: 'OK', size: 5 },
  ]));

test('reads a chunked response', () =>
  expectResponses(
    'HTTP/1.1 201 Created\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n',
    ['POST'],
    [{ status: 201, statusText: 'Created', size: 11 }]
  ));

test('follows several responses on one connection', () =>
  expectResponses(
    'HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok' +
      'HTTP/1.1 404 Not Found\r\nContent-Length: 9\r\n\r\nnot found' +
      'HTTP/1.1 204 No Content\r\n\r\n',
    ['GET', 'GET', 'DELETE'],
    [
      { status: 200, statusText: 'OK', size: 2 },
      { status: 404, statusText: 'Not Found', size: 9 },
      { status: 204, statusText: 'No Content', size: 0 },
    ]
  ));

test('knows that responses to HEAD and 304 have no body', () =>
  expectResponses(
    'HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\n' +
      'HTTP/1.1 304 Not Modified\r\nContent-Length: 1000\r\n\r\n' +
      'HTTP/1.1 200 OK\r\nContent-Length: 3\r\n\r\nend',
    ['HEAD', 'GET', 'GET'],
    [
      { status: 200, statusText: 'OK', size: 0 },
      { status: 304, statusText: 'Not Modified', size: 0 },
      { status: 200, statusText: 'OK', size: 3 },
    ]
  ));

test('skips informational responses', () =>
  expectResponses(
    'HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 201 Created\r\nContent-Length: 2\r\n\r\nok',
    ['POST'],
    [{ status: 201, statusText: 'Created', size: 2 }]
  ));

test('reads a response without length until the connection ends', () => {
  const input = 'HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\n\r\nall of it';
  assert.deepEqual(parse(input, ['GET'], { end: false }), []);
  expectResponses(input, ['GET'], [{ status: 200, statusText: 'OK', size: 9 }]);
});

test('stops at a protocol upgrade', () =>
  expectResponses(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r\nHTTP/1.1 200 OK\r\n\r\n',
    ['GET'],
    [{ status: 101, statusText: 'Switching Protocols', size: 0 }]
  ));
