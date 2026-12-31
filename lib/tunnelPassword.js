'use strict';

const net = require('net');

const { getText } = require('./request');

const PASSWORD_URL = 'https://loca.lt/mytunnelpassword';

// loca.lt asks visitors who use a web browser for a "tunnel password": the public IP
// address that the tunnel was opened from. This asks loca.lt for that address (through
// the same proxy as the tunnel, if any) and resolves with null when it cannot be found.
async function fetchTunnelPassword({ proxy, url = PASSWORD_URL, timeoutMs = 10000 } = {}) {
  try {
    const res = await getText(url, { proxy, headers: { accept: 'text/plain' }, timeoutMs });
    const text = res.body.trim();
    return res.status === 200 && net.isIP(text) ? text : null;
  } catch {
    return null;
  }
}

module.exports = { fetchTunnelPassword };
