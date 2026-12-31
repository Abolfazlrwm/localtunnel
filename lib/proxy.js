'use strict';

const net = require('net');

const HANDSHAKE_TIMEOUT_MS = 15000;
const PROXY_HINT = 'use a url such as socks5://127.0.0.1:10808 or http://127.0.0.1:10809';

// SOCKS5 reply codes (RFC 1928) with the matching Node.js error code, if any
const SOCKS_REPLIES = {
  0x01: ['general SOCKS server failure'],
  0x02: ['connection not allowed by ruleset'],
  0x03: ['network unreachable', 'ENETUNREACH'],
  0x04: ['host unreachable', 'EHOSTUNREACH'],
  0x05: ['connection refused', 'ECONNREFUSED'],
  0x06: ['TTL expired', 'ETIMEDOUT'],
  0x07: ['command not supported'],
  0x08: ['address type not supported'],
};

// An error that retrying will not fix, such as a wrong proxy password.
function fatalError(message) {
  const error = new Error(message);
  error.fatal = true;
  return error;
}

// Parses "socks5://127.0.0.1:10808", "socks5://user:pass@host:1080" or
// "http://127.0.0.1:10809".
function parseProxy(proxy) {
  let url;
  try {
    url = new URL(proxy);
  } catch {
    throw new Error(`invalid proxy "${proxy}" (${PROXY_HINT})`);
  }
  const scheme = url.protocol.slice(0, -1).toLowerCase();
  let type;
  if (scheme === 'socks' || scheme === 'socks5' || scheme === 'socks5h') {
    type = 'socks5';
  } else if (scheme === 'http') {
    type = 'http';
  } else {
    throw new Error(`invalid proxy "${proxy}": unsupported protocol ${scheme} (${PROXY_HINT})`);
  }
  if (!url.hostname) {
    throw new Error(`invalid proxy "${proxy}" (${PROXY_HINT})`);
  }
  return {
    type,
    host: url.hostname.replace(/^\[(.*)\]$/, '$1'),
    port: Number(url.port) || (type === 'http' ? 80 : 1080),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  };
}

// The 16 bytes of an IPv6 address, e.g. "2001:db8::1" or "::ffff:192.0.2.1".
function ipv6ToBuffer(address) {
  let text = address.replace(/%.*$/, '');
  const embeddedIpv4 = text.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (embeddedIpv4) {
    const [a, b, c, d] = embeddedIpv4.slice(1).map(Number);
    const high = ((a << 8) | b).toString(16);
    const low = ((c << 8) | d).toString(16);
    text = `${text.slice(0, -embeddedIpv4[0].length)}${high}:${low}`;
  }
  const [head, tail] = text.split('::');
  const headGroups = head ? head.split(':') : [];
  const tailGroups = tail ? tail.split(':') : [];
  const groups =
    tail === undefined
      ? headGroups
      : [
          ...headGroups,
          ...Array(8 - headGroups.length - tailGroups.length).fill('0'),
          ...tailGroups,
        ];
  const buffer = Buffer.alloc(16);
  groups.forEach((group, index) => buffer.writeUInt16BE(parseInt(group, 16), index * 2));
  return buffer;
}

// Destination address in the format of a SOCKS5 request.
function socksAddress(host) {
  const family = net.isIP(host);
  if (family === 4) {
    return Buffer.from([0x01, ...host.split('.').map(Number)]);
  }
  if (family === 6) {
    return Buffer.concat([Buffer.from([0x04]), ipv6ToBuffer(host)]);
  }
  const name = Buffer.from(host);
  if (name.length > 255) {
    throw new Error(`host name too long for a SOCKS proxy: ${host}`);
  }
  return Buffer.concat([Buffer.from([0x03, name.length]), name]);
}

// Reads the proxy's answer: `parse(buffer)` returns the length of a complete answer, or
// null to wait for more data. Data after the answer is put back on the socket. Reading
// with 'readable' and read() (instead of 'data' and pause()) leaves the socket in its
// initial state, so it starts flowing as soon as the next user listens for data.
function readAnswer(socket, parse) {
  return new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0);

    const cleanup = () => {
      socket.removeListener('readable', onReadable);
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
    };

    const onReadable = () => {
      let chunk;
      while ((chunk = socket.read()) !== null) {
        buffer = Buffer.concat([buffer, chunk]);
        let length;
        try {
          length = parse(buffer);
        } catch (err) {
          cleanup();
          reject(err);
          return;
        }
        if (length !== null) {
          cleanup();
          if (buffer.length > length) {
            socket.unshift(buffer.subarray(length));
          }
          resolve(buffer.subarray(0, length));
          return;
        }
      }
    };

    const onError = err => {
      cleanup();
      reject(err);
    };

    const onClose = () => {
      cleanup();
      reject(new Error('the proxy closed the connection'));
    };

    socket.on('readable', onReadable);
    socket.on('error', onError);
    socket.on('close', onClose);
  });
}

const twoBytes = buffer => (buffer.length >= 2 ? 2 : null);

async function socks5Handshake(socket, proxy, host, port) {
  const useAuth = Boolean(proxy.username || proxy.password);
  // greeting: version 5, offered methods "no authentication" (and "username/password")
  socket.write(Buffer.from(useAuth ? [0x05, 0x02, 0x00, 0x02] : [0x05, 0x01, 0x00]));
  const [version, method] = await readAnswer(socket, twoBytes);
  if (version !== 0x05) {
    throw new Error('the proxy did not answer like a SOCKS5 proxy');
  }

  if (method === 0x02 && useAuth) {
    const user = Buffer.from(proxy.username);
    const pass = Buffer.from(proxy.password);
    socket.write(
      Buffer.concat([Buffer.from([0x01, user.length]), user, Buffer.from([pass.length]), pass])
    );
    const [, status] = await readAnswer(socket, twoBytes);
    if (status !== 0x00) {
      throw fatalError('the SOCKS proxy rejected the username or password');
    }
  } else if (method !== 0x00) {
    throw fatalError(
      useAuth
        ? 'the SOCKS proxy does not accept username/password authentication'
        : 'the SOCKS proxy requires a username and password'
    );
  }

  // CONNECT request; host names are resolved by the proxy
  socket.write(
    Buffer.concat([
      Buffer.from([0x05, 0x01, 0x00]),
      socksAddress(host),
      Buffer.from([port >> 8, port & 0xff]),
    ])
  );
  await readAnswer(socket, buffer => {
    if (buffer.length < 2) {
      return null;
    }
    if (buffer[0] !== 0x05) {
      throw new Error('invalid answer from the SOCKS proxy');
    }
    if (buffer[1] !== 0x00) {
      const [reason, code] = SOCKS_REPLIES[buffer[1]] || [`error ${buffer[1]}`];
      const error = new Error(`the SOCKS proxy could not connect to ${host}:${port}: ${reason}`);
      error.code = code;
      throw error;
    }
    if (buffer.length < 5) {
      return null;
    }
    const addressLengths = { 0x01: 4, 0x03: 1 + buffer[4], 0x04: 16 };
    const addressLength = addressLengths[buffer[3]];
    if (addressLength === undefined) {
      throw new Error('invalid answer from the SOCKS proxy');
    }
    const total = 4 + addressLength + 2;
    return buffer.length >= total ? total : null;
  });
}

async function httpConnectHandshake(socket, proxy, host, port) {
  const authority = net.isIP(host) === 6 ? `[${host}]:${port}` : `${host}:${port}`;
  const lines = [`CONNECT ${authority} HTTP/1.1`, `Host: ${authority}`];
  if (proxy.username || proxy.password) {
    const credentials = Buffer.from(`${proxy.username}:${proxy.password}`).toString('base64');
    lines.push(`Proxy-Authorization: Basic ${credentials}`);
  }
  socket.write(`${lines.join('\r\n')}\r\n\r\n`);

  const answer = await readAnswer(socket, buffer => {
    const end = buffer.indexOf('\r\n\r\n');
    if (end !== -1) {
      return end + 4;
    }
    if (buffer.length > 16 * 1024) {
      throw new Error('invalid answer from the HTTP proxy');
    }
    return null;
  });
  const statusLine = answer.toString('latin1').split('\r\n')[0];
  const status = Number(statusLine.split(' ')[1]);
  if (status !== 200) {
    const message = `the HTTP proxy could not connect to ${authority}: ${statusLine}`;
    throw status === 407 ? fatalError(message) : new Error(message);
  }
}

// Opens a TCP connection to host:port through a SOCKS5 or HTTP (CONNECT) proxy and
// resolves with the socket once data can flow to host:port.
function connectThroughProxy(proxySpec, host, port, { timeoutMs = HANDSHAKE_TIMEOUT_MS } = {}) {
  const proxy = typeof proxySpec === 'string' ? parseProxy(proxySpec) : proxySpec;
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: proxy.host, port: proxy.port });
    let settled = false;

    const done = err => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.removeListener('error', onError);
      if (err) {
        socket.destroy();
        reject(err);
      } else {
        resolve(socket);
      }
    };

    const timer = setTimeout(() => {
      const error = new Error(
        `no answer from the proxy ${proxy.host}:${proxy.port} within ${timeoutMs / 1000} seconds`
      );
      error.code = 'ETIMEDOUT';
      done(error);
    }, timeoutMs);

    let connectedToProxy = false;
    const onError = err => {
      if (connectedToProxy) {
        done(err);
        return;
      }
      const error = new Error(
        `cannot connect to the proxy ${proxy.host}:${proxy.port}: ${err.message || err.code}`,
        { cause: err }
      );
      error.code = 'EPROXY';
      done(error);
    };
    socket.on('error', onError);

    socket.once('connect', () => {
      connectedToProxy = true;
      const handshake =
        proxy.type === 'socks5'
          ? socks5Handshake(socket, proxy, host, port)
          : httpConnectHandshake(socket, proxy, host, port);
      handshake.then(() => done(null), done);
    });
  });
}

module.exports = { parseProxy, connectThroughProxy, ipv6ToBuffer };
