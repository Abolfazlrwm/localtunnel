'use strict';

const http = require('http');
const net = require('net');
const { once } = require('events');

// Everything listens on 127.0.0.1 only.
async function listen(server, port = 0) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

// A port on which nothing listens.
async function unusedPort() {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise(resolve => server.close(resolve));
  return port;
}

// Polls `predicate` until it returns true.
async function waitFor(predicate, { timeoutMs = 10000, intervalMs = 20 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error('timed out waiting for condition');
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
}

// The local server being exposed: answers each request with its method, path and Host header.
async function startLocalServer({ port = 0 } = {}) {
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/plain');
    res.end(`${req.method} ${req.url} host=${req.headers.host}`);
  });
  await listen(server, port);
  return server;
}

async function stopServer(server) {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

// A small stand-in for a localtunnel server (https://github.com/localtunnel/server): an
// HTTP API that hands out tunnels, and one TCP port per tunnel that the client connects
// to. Visitor requests are sent through those connections.
class MockTunnelServer {
  constructor({
    maxConn = 1,
    failRegistrations = 0,
    refuseConnections = false,
    closeConnections = false,
  } = {}) {
    this.maxConn = maxConn;
    this.failRegistrations = failRegistrations;
    this.refuseConnections = refuseConnections;
    this.closeConnections = closeConnections;
    this.registrations = [];
    this.tunnels = new Map();
    this.nextId = 1;
  }

  async start() {
    this.api = http.createServer((req, res) => {
      this._handleApi(req, res).catch(err => {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ message: err.message }));
      });
    });
    this.host = `http://127.0.0.1:${await listen(this.api)}`;
    return this;
  }

  async _handleApi(req, res) {
    const url = new URL(req.url, this.host);

    // like loca.lt: the address the request came from
    if (url.pathname === '/mytunnelpassword') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(req.socket.remoteAddress.replace(/^::ffff:/, ''));
      return;
    }

    this.registrations.push(`${url.pathname}${url.search}`);

    if (this.failRegistrations > 0) {
      this.failRegistrations -= 1;
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: 'server is restarting' }));
      return;
    }

    const id =
      url.pathname === '/' && url.searchParams.has('new')
        ? `mock${this.nextId++}`
        : decodeURIComponent(url.pathname.slice(1));

    if (!/^[a-z0-9]{4,63}$/.test(id)) {
      res.writeHead(403, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          message:
            'Invalid subdomain. Subdomains must be lowercase and between 4 and 63 alphanumeric characters.',
        })
      );
      return;
    }

    const port = this.refuseConnections ? await unusedPort() : (await this._createTunnel(id)).port;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({ id, port, max_conn_count: this.maxConn, url: `https://${id}.mock.test` })
    );
  }

  async _createTunnel(id) {
    this.dropTunnel(id);
    const tunnel = {
      id,
      idle: [],
      sockets: new Set(),
      waiters: [],
      reject: this.closeConnections,
    };
    tunnel.server = net.createServer(socket => {
      if (tunnel.reject) {
        socket.destroy();
        return;
      }
      tunnel.sockets.add(socket);
      socket.on('error', () => {});
      socket.once('close', () => {
        tunnel.sockets.delete(socket);
        const index = tunnel.idle.indexOf(socket);
        if (index !== -1) {
          tunnel.idle.splice(index, 1);
        }
      });
      const waiter = tunnel.waiters.shift();
      if (waiter) {
        waiter(socket);
      } else {
        tunnel.idle.push(socket);
      }
    });
    tunnel.port = await listen(tunnel.server);
    this.tunnels.set(id, tunnel);
    return tunnel;
  }

  // Number of client connections to a tunnel.
  connections(id) {
    const tunnel = this.tunnels.get(id);
    return tunnel ? tunnel.sockets.size : 0;
  }

  // Simulates the server forgetting a tunnel: its port is closed and its connections cut.
  dropTunnel(id) {
    const tunnel = this.tunnels.get(id);
    if (!tunnel) {
      return;
    }
    this.tunnels.delete(id);
    tunnel.server.close();
    for (const socket of tunnel.sockets) {
      socket.destroy();
    }
  }

  // From now on, connections to the tunnel are closed right away (like a proxy in front
  // of a tunnel port that no longer exists); current connections are cut.
  rejectConnections(id) {
    const tunnel = this.tunnels.get(id);
    tunnel.reject = true;
    for (const socket of tunnel.sockets) {
      socket.destroy();
    }
  }

  _takeConnection(id, timeoutMs = 15000) {
    const tunnel = this.tunnels.get(id);
    if (!tunnel) {
      return Promise.reject(new Error(`unknown tunnel ${id}`));
    }
    if (tunnel.idle.length > 0) {
      return Promise.resolve(tunnel.idle.shift());
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`no connection from the client for ${id}`)),
        timeoutMs
      );
      tunnel.waiters.push(socket => {
        clearTimeout(timer);
        resolve(socket);
      });
    });
  }

  // Sends a request through one of the tunnel's connections, like a visitor would.
  async request(id, { method = 'GET', path = '/', headers = {}, body } = {}) {
    const socket = await this._takeConnection(id);
    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          method,
          path,
          headers: { host: `${id}.mock.test`, ...headers },
          createConnection: () => socket,
        },
        res => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('end', () => {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString(),
            });
          });
          res.on('error', reject);
        }
      );
      req.on('error', reject);
      req.end(body);
    });
  }

  // Writes raw bytes to one tunnel connection and resolves with everything that comes
  // back until the connection is closed.
  async rawRequest(id, payload) {
    const socket = await this._takeConnection(id);
    return new Promise(resolve => {
      const chunks = [];
      socket.on('data', chunk => chunks.push(chunk));
      socket.once('close', () => resolve(Buffer.concat(chunks).toString('latin1')));
      socket.write(payload);
    });
  }

  async close() {
    for (const id of [...this.tunnels.keys()]) {
      this.dropTunnel(id);
    }
    await stopServer(this.api);
  }
}

module.exports = { MockTunnelServer, startLocalServer, stopServer, unusedPort, waitFor };
