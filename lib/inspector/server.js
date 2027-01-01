'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const { summarizeExchange } = require('../exchange');
const { qrSvg } = require('../qr');
const { describeBody } = require('./bodies');

const UI_FILE = path.join(__dirname, 'ui.html');
// ui.html marks its script and style elements with this; each response gets a fresh nonce
const NONCE_PLACEHOLDER = '__CSP_NONCE__';
// comment lines sent on idle event streams, so that proxies and browsers keep them open
const HEARTBEAT_MS = 15000;
// Requests that change anything must carry this header. Browsers only send custom
// headers to another origin after a CORS preflight, which this server never allows, so
// other web sites cannot trigger them.
const ACTION_HEADER = 'x-localtunnel-inspector';
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);
const SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

// An entry of the request list.
function listItem(exchange) {
  return {
    ...summarizeExchange(exchange),
    startTime: exchange.startTime,
    replayOf: exchange.replayOf,
  };
}

// Everything the inspector knows about an exchange.
function exchangeDetails(exchange) {
  return {
    ...listItem(exchange),
    httpVersion: exchange.httpVersion,
    statusText: exchange.statusText,
    requestHeaders: exchange.requestHeaders,
    responseHeaders: exchange.responseHeaders,
    requestBody: describeBody(exchange.requestBody, exchange.requestSize, exchange.requestHeaders),
    responseBody: describeBody(exchange.responseBody, exchange.responseSize, exchange.responseHeaders),
  };
}

// Only answer requests addressed to this computer by name or loopback address, so that
// a web page cannot reach the inspector through DNS rebinding.
function isLocalHost(hostHeader, port) {
  const match = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(String(hostHeader || '').toLowerCase());
  return Boolean(match) && LOCAL_HOSTNAMES.has(match[1]) && Number(match[2] || 80) === port;
}

function send(res, status, headers, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendJson(res, status, data) {
  send(res, status, { 'content-type': 'application/json; charset=utf-8' }, JSON.stringify(data));
}

// The inspector's web page and API:
//   GET    /                          the page
//   GET    /api/status                tunnel url, local address, limits
//   GET    /api/requests              recent exchanges, newest first
//   GET    /api/requests/:id          one exchange with headers and bodies
//   DELETE /api/requests              forget all exchanges
//   POST   /api/requests/:id/replay   send a request to the local server again
//   GET    /api/events                server-sent events: snapshot, request, response, clear, status
//   GET    /api/qr.svg                a QR code of the public url
function createInspectorServer({ store, getStatus, replay }) {
  const page = fs.readFileSync(UI_FILE, 'utf8');
  const clients = new Set();

  const broadcast = (event, data) => {
    const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) {
      client.write(message);
    }
  };

  const onRequest = exchange => broadcast('request', listItem(exchange));
  const onResponse = exchange => broadcast('response', listItem(exchange));
  const onClear = () => broadcast('clear', {});
  store.on('request', onRequest);
  store.on('response', onResponse);
  store.on('clear', onClear);

  const heartbeat = setInterval(() => {
    for (const client of clients) {
      client.write(': ping\n\n');
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  const status = () => ({ ...getStatus(), replay: Boolean(replay) });

  const servePage = res => {
    const nonce = crypto.randomBytes(16).toString('base64');
    const html = page.replaceAll(NONCE_PLACEHOLDER, nonce);
    send(
      res,
      200,
      {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': [
          "default-src 'none'",
          `script-src 'nonce-${nonce}'`,
          `style-src 'nonce-${nonce}'`,
          "img-src 'self' data:",
          "connect-src 'self'",
          "base-uri 'none'",
          "form-action 'none'",
          "frame-ancestors 'none'",
        ].join('; '),
      },
      html
    );
  };

  const openEvents = (req, res) => {
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': 'text/event-stream; charset=utf-8',
      connection: 'keep-alive',
    });
    res.write('retry: 2000\n\n');
    const snapshot = { status: status(), requests: store.list().map(listItem) };
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
    clients.add(res);
    req.once('close', () => clients.delete(res));
  };

  const handle = async (req, res) => {
    const { pathname } = new URL(req.url, 'http://inspector.invalid');
    const method = req.method;
    const mutating = method !== 'GET' && method !== 'HEAD';

    if (mutating && req.headers[ACTION_HEADER] === undefined) {
      sendJson(res, 403, { error: `missing ${ACTION_HEADER} header` });
      return;
    }

    if (pathname === '/' || pathname === '/index.html') {
      if (method !== 'GET' && method !== 'HEAD') {
        send(res, 405, { allow: 'GET, HEAD' }, '');
        return;
      }
      servePage(res);
      return;
    }

    if (pathname === '/api/status' && method === 'GET') {
      sendJson(res, 200, status());
      return;
    }

    if (pathname === '/api/events' && method === 'GET') {
      openEvents(req, res);
      return;
    }

    if (pathname === '/api/qr.svg' && method === 'GET') {
      const { url } = getStatus();
      if (url) {
        send(
          res,
          200,
          { 'content-type': 'image/svg+xml; charset=utf-8', 'content-security-policy': "default-src 'none'" },
          qrSvg(url)
        );
      } else {
        sendJson(res, 404, { error: 'the tunnel has no url yet' });
      }
      return;
    }

    if (pathname === '/api/requests') {
      if (method === 'GET') {
        sendJson(res, 200, store.list().map(listItem));
      } else if (method === 'DELETE') {
        store.clear();
        send(res, 204, {}, '');
      } else {
        send(res, 405, { allow: 'GET, DELETE' }, '');
      }
      return;
    }

    const match = /^\/api\/requests\/(\d+)(\/replay)?$/.exec(pathname);
    const exchange = match ? store.get(Number(match[1])) : undefined;
    const replaying = Boolean(match && match[2]);
    if (match && ((!replaying && method === 'GET') || (replaying && replay && method === 'POST'))) {
      if (!exchange) {
        sendJson(res, 404, { error: 'no such request; only the most recent ones are kept' });
      } else if (!replaying) {
        sendJson(res, 200, exchangeDetails(exchange));
      } else {
        try {
          sendJson(res, 200, listItem(await replay(exchange)));
        } catch (err) {
          sendJson(res, err.status || 502, { error: err.message });
        }
      }
      return;
    }

    sendJson(res, 404, { error: 'not found' });
  };

  const server = http.createServer((req, res) => {
    const { port } = server.address();
    if (!isLocalHost(req.headers.host, port)) {
      sendJson(res, 403, { error: 'the inspector only answers requests for localhost' });
      return;
    }
    handle(req, res).catch(err => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err.message });
      } else {
        res.destroy();
      }
    });
  });

  const close = () => {
    clearInterval(heartbeat);
    store.off('request', onRequest);
    store.off('response', onResponse);
    store.off('clear', onClear);
    for (const client of clients) {
      client.end();
    }
    clients.clear();
    server.close();
    server.closeAllConnections();
  };

  return { server, broadcast, close };
}

module.exports = { createInspectorServer, exchangeDetails, listItem, isLocalHost, ACTION_HEADER };
