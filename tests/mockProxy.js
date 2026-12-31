'use strict';

const http = require('http');
const net = require('net');
const { once } = require('events');

// Reads exact numbers of bytes from a socket.
function byteReader(socket) {
  let buffer = Buffer.alloc(0);
  let pending = null;

  const check = () => {
    if (pending && buffer.length >= pending.length) {
      const { length, resolve } = pending;
      pending = null;
      const bytes = buffer.subarray(0, length);
      buffer = buffer.subarray(length);
      resolve(bytes);
    }
  };

  const onData = chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    check();
  };
  socket.on('data', onData);

  return {
    read(length) {
      return new Promise(resolve => {
        pending = { length, resolve };
        check();
      });
    },
    // stops reading and returns what arrived beyond the last read
    detach() {
      socket.removeListener('data', onData);
      socket.pause();
      return buffer;
    },
  };
}

function bufferToIpv6(bytes) {
  const groups = [];
  for (let offset = 0; offset < 16; offset += 2) {
    groups.push(bytes.readUInt16BE(offset).toString(16));
  }
  return groups.join(':');
}

class MockProxy {
  constructor() {
    // "host:port" of every connection the proxy was asked to make
    this.targets = [];
    this.sockets = new Set();
  }

  _track(socket) {
    this.sockets.add(socket);
    socket.on('error', () => {});
    socket.once('close', () => this.sockets.delete(socket));
  }

  // Connects to host:port; calls `onReady(error)` once that worked or failed, then
  // relays data both ways.
  _relay(client, host, port, leftover, onReady) {
    const upstream = net.connect({ host, port });
    this._track(upstream);
    upstream.once('connect', () => {
      onReady(null);
      if (leftover.length) {
        upstream.write(leftover);
      }
      client.pipe(upstream).pipe(client);
    });
    upstream.once('error', err => onReady(err));
    client.once('close', () => upstream.destroy());
  }

  async _listen() {
    this.server.listen(0, '127.0.0.1');
    await once(this.server, 'listening');
    return this.server.address().port;
  }

  async close() {
    for (const socket of this.sockets) {
      socket.destroy();
    }
    await new Promise(resolve => this.server.close(resolve));
  }
}

// A SOCKS5 proxy (RFC 1928) with optional username/password authentication (RFC 1929).
class MockSocksProxy extends MockProxy {
  constructor({ username, password } = {}) {
    super();
    this.username = username;
    this.password = password;
  }

  async start() {
    this.server = net.createServer(client => {
      this._track(client);
      this._handle(client).catch(() => client.destroy());
    });
    const port = await this._listen();
    const credentials = this.username
      ? `${encodeURIComponent(this.username)}:${encodeURIComponent(this.password)}@`
      : '';
    this.url = `socks5://${credentials}127.0.0.1:${port}`;
    return this;
  }

  async _handle(client) {
    const reader = byteReader(client);
    const [version, methodCount] = await reader.read(2);
    if (version !== 0x05) {
      client.destroy();
      return;
    }
    const methods = [...(await reader.read(methodCount))];

    if (this.username) {
      if (!methods.includes(0x02)) {
        client.end(Buffer.from([0x05, 0xff]));
        return;
      }
      client.write(Buffer.from([0x05, 0x02]));
      const [, userLength] = await reader.read(2);
      const user = (await reader.read(userLength)).toString();
      const [passLength] = await reader.read(1);
      const pass = (await reader.read(passLength)).toString();
      if (user !== this.username || pass !== this.password) {
        client.end(Buffer.from([0x01, 0x01]));
        return;
      }
      client.write(Buffer.from([0x01, 0x00]));
    } else {
      client.write(Buffer.from([0x05, 0x00]));
    }

    const [, command, , addressType] = await reader.read(4);
    let host;
    if (addressType === 0x01) {
      host = [...(await reader.read(4))].join('.');
    } else if (addressType === 0x03) {
      const [length] = await reader.read(1);
      host = (await reader.read(length)).toString();
    } else {
      host = bufferToIpv6(await reader.read(16));
    }
    const port = (await reader.read(2)).readUInt16BE(0);
    this.targets.push(`${host}:${port}`);

    const reply = code => Buffer.from([0x05, code, 0x00, 0x01, 127, 0, 0, 1, 0, 0]);
    if (command !== 0x01) {
      client.end(reply(0x07));
      return;
    }
    this._relay(client, host, port, reader.detach(), err => {
      if (err) {
        client.end(reply(err.code === 'ECONNREFUSED' ? 0x05 : 0x01));
      } else {
        client.write(reply(0x00));
      }
    });
  }
}

// An HTTP proxy that supports CONNECT.
class MockHttpProxy extends MockProxy {
  async start() {
    this.server = http.createServer((req, res) => {
      res.writeHead(405);
      res.end();
    });
    this.server.on('connect', (req, client, head) => {
      this._track(client);
      this.targets.push(req.url);
      const { hostname, port } = new URL(`http://${req.url}`);
      this._relay(client, hostname.replace(/^\[(.*)\]$/, '$1'), Number(port), head, err => {
        if (err) {
          client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
        } else {
          client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        }
      });
    });
    this.url = `http://127.0.0.1:${await this._listen()}`;
    return this;
  }
}

module.exports = { MockSocksProxy, MockHttpProxy };
