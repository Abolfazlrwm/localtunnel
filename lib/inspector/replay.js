'use strict';

const http = require('http');
const https = require('https');

const TunnelCluster = require('../TunnelCluster');
const { createExchange, addBody, finishExchange } = require('../exchange');
const { getHeader } = require('../http');

// the local server has this long to answer a replayed request
const REPLAY_TIMEOUT_MS = 30000;
// headers that belong to the original connection; the body is sent with its length
const SKIPPED_HEADERS = new Set([
  'connection',
  'content-length',
  'expect',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

class ReplayError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Returns replay(exchange): sends a recorded request straight to the local server again
// (not through the tunnel) and records the result in `store` as a new exchange whose
// `replayOf` is the id of the original. Resolves with the new exchange.
function createReplayer({ store, tunnelOptions, bodyLimit }) {
  const localHost = tunnelOptions.local_host || 'localhost';
  const localPort = tunnelOptions.port;
  let tlsOptions = null;

  return function replay(original) {
    if (getHeader(original.requestHeaders, 'upgrade') !== undefined || original.method === 'CONNECT') {
      return Promise.reject(new ReplayError('WebSocket and other upgrade requests cannot be replayed', 400));
    }
    const kept = original.requestBody || Buffer.alloc(0);
    if (kept.length < original.requestSize) {
      return Promise.reject(
        new ReplayError('only the beginning of the request body was kept, so it cannot be replayed', 409)
      );
    }
    if (tunnelOptions.local_https && !tlsOptions) {
      try {
        tlsOptions = TunnelCluster.readLocalTlsOptions(tunnelOptions);
      } catch (err) {
        return Promise.reject(new ReplayError(`cannot read the certificate files: ${err.message}`, 500));
      }
    }

    // like the tunnel: the Host header is only rewritten for --local-host
    const headers = [];
    for (const [name, value] of original.requestHeaders) {
      const lower = name.toLowerCase();
      // with --auth, the Authorization header is meant for the tunnel, not the local server
      if (!SKIPPED_HEADERS.has(lower) && !(tunnelOptions.auth && lower === 'authorization')) {
        headers.push([name, lower === 'host' && tunnelOptions.local_host ? tunnelOptions.local_host : value]);
      }
    }
    if (kept.length > 0) {
      headers.push(['Content-Length', String(kept.length)]);
    }

    const exchange = createExchange({
      method: original.method,
      path: original.path,
      httpVersion: '1.1',
      headers,
    });
    exchange.replayOf = original.id;
    addBody(exchange, 'request', kept, bodyLimit);
    store.add(exchange);

    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = message => {
        if (settled) {
          return;
        }
        settled = true;
        exchange.error = message;
        store.update(finishExchange(exchange));
        reject(new ReplayError(message, 502));
      };

      const request = (tunnelOptions.local_https ? https : http).request(
        {
          host: localHost,
          port: localPort,
          method: original.method,
          path: original.path,
          headers: headers.flat(),
          agent: false,
          // "localhost" may be ::1 or 127.0.0.1
          autoSelectFamily: true,
          ...tlsOptions,
        },
        res => {
          exchange.status = res.statusCode;
          exchange.statusText = res.statusMessage;
          exchange.responseHeaders = [];
          for (let index = 0; index < res.rawHeaders.length; index += 2) {
            exchange.responseHeaders.push([res.rawHeaders[index], res.rawHeaders[index + 1]]);
          }
          res.on('data', chunk => addBody(exchange, 'response', chunk, bodyLimit));
          res.on('end', () => {
            if (!settled) {
              settled = true;
              store.update(finishExchange(exchange));
              resolve(exchange);
            }
          });
          res.on('error', err => fail(`the response was cut off: ${err.message}`));
        }
      );
      request.setTimeout(REPLAY_TIMEOUT_MS, () => {
        request.destroy(new Error(`no answer within ${REPLAY_TIMEOUT_MS / 1000} s`));
      });
      request.on('error', err => {
        fail(`could not replay the request to ${localHost}:${localPort}: ${err.message || err.code}`);
      });
      request.end(kept.length > 0 ? kept : undefined);
    });
  };
}

module.exports = { createReplayer, ReplayError };
