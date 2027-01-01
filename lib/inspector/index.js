'use strict';

const ExchangeStore = require('./store');
const { createReplayer } = require('./replay');
const { createInspectorServer } = require('./server');

const DEFAULT_PORT = 4040;
// with the default port, try this many ports from it before taking any free port
const PORT_ATTEMPTS = 10;
// requests kept for the web page
const DEFAULT_LIMIT = 100;
// bytes of each request and response body kept for the web page
const BODY_LIMIT = 64 * 1024;

function listenOn(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = err => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(server.address());
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

// Listens on `port`; with `fallback`, a port in use moves on to the next ones and
// finally to any free port.
async function listen(server, host, port, fallback) {
  const candidates = [port];
  if (fallback && port !== 0) {
    for (let next = port + 1; next < port + PORT_ATTEMPTS && next <= 65535; next++) {
      candidates.push(next);
    }
    candidates.push(0);
  }
  let lastError;
  for (const candidate of candidates) {
    try {
      return await listenOn(server, candidate, host);
    } catch (err) {
      if (err.code !== 'EADDRINUSE') {
        throw err;
      }
      lastError = err;
    }
  }
  throw lastError;
}

// Starts the web inspector for `tunnel` and resolves once it listens. `status` is shown
// on the page (tunnel url, local address, ...) and can be changed with setStatus(). With
// `replay`, requests can be sent to the local server of the tunnel again.
async function startInspector({
  tunnel,
  host = '127.0.0.1',
  port = DEFAULT_PORT,
  fallback = true,
  limit = DEFAULT_LIMIT,
  status = {},
  replay = Boolean(tunnel && tunnel.opts),
} = {}) {
  const store = new ExchangeStore({ limit });
  const stopRecording = tunnel ? store.follow(tunnel) : () => {};
  const currentStatus = { captureLimit: BODY_LIMIT, limit, ...status };
  const inspector = createInspectorServer({
    store,
    getStatus: () => ({ ...currentStatus }),
    replay:
      replay && tunnel && tunnel.opts
        ? createReplayer({ store, tunnelOptions: tunnel.opts, bodyLimit: BODY_LIMIT })
        : undefined,
  });

  let address;
  try {
    address = await listen(inspector.server, host, port, fallback);
  } catch (err) {
    stopRecording();
    inspector.close();
    throw err;
  }

  return {
    url: `http://${host.includes(':') ? `[${host}]` : host}:${address.port}`,
    port: address.port,
    store,
    setStatus(changes) {
      Object.assign(currentStatus, changes);
      inspector.broadcast('status', { ...currentStatus });
    },
    close() {
      stopRecording();
      inspector.close();
    },
  };
}

module.exports = { startInspector, DEFAULT_PORT, BODY_LIMIT };
