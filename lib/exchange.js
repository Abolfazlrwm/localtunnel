'use strict';

const { performance } = require('perf_hooks');

const STARTED = Symbol('started');
let lastId = 0;

// A request that went through the tunnel and, once it is known, its response. The same
// object is passed to `request` listeners and, when complete, to `response` listeners.
function createExchange({ method, path, httpVersion, headers }) {
  return {
    id: ++lastId,
    method,
    path,
    httpVersion,
    requestHeaders: headers,
    requestSize: 0,
    startTime: Date.now(),
    status: undefined,
    statusText: undefined,
    responseHeaders: undefined,
    responseSize: 0,
    duration: undefined,
    [STARTED]: performance.now(),
  };
}

// Counts body bytes and, up to `limit` bytes, keeps them in requestBody/responseBody.
function addBody(exchange, kind, data, limit) {
  exchange[`${kind}Size`] += data.length;
  if (limit > 0) {
    const key = `${kind}Body`;
    const kept = exchange[key] || Buffer.alloc(0);
    if (kept.length < limit) {
      exchange[key] = Buffer.concat([kept, data.subarray(0, limit - kept.length)]);
    }
  }
}

function finishExchange(exchange) {
  exchange.duration = Math.round(performance.now() - exchange[STARTED]);
  return exchange;
}

// The fields of an exchange that fit in one log entry: no headers or bodies.
function summarizeExchange(exchange) {
  return {
    id: exchange.id,
    method: exchange.method,
    path: exchange.path,
    status: exchange.status,
    duration: exchange.duration,
    requestSize: exchange.requestSize,
    responseSize: exchange.responseSize,
    error: exchange.error,
  };
}

module.exports = { createExchange, addBody, finishExchange, summarizeExchange };
