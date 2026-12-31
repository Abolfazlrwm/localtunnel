'use strict';

const http = require('http');
const https = require('https');
const net = require('net');
const tls = require('tls');

const { connectThroughProxy } = require('./proxy');
const { version } = require('../package.json');

const MAX_REDIRECTS = 5;

// GETs `url` and resolves with { status, statusText, headers, body }, following redirects.
// With `proxy` (e.g. "socks5://127.0.0.1:10808") the connection goes through that proxy.
function getText(url, options = {}, redirectsLeft = MAX_REDIRECTS) {
  const { proxy, headers = {}, timeoutMs = 15000 } = options;
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const secure = target.protocol === 'https:';
    const host = target.hostname.replace(/^\[(.*)\]$/, '$1');
    const port = Number(target.port) || (secure ? 443 : 80);

    const requestOptions = {
      method: 'GET',
      headers: { 'user-agent': `localtunnel/${version}`, connection: 'close', ...headers },
    };
    if (proxy) {
      requestOptions.createConnection = (_options, callback) => {
        connectThroughProxy(proxy, host, port).then(socket => {
          if (!secure) {
            callback(null, socket);
            return;
          }
          const servername = net.isIP(host) ? undefined : host;
          callback(null, tls.connect({ socket, host, servername, ALPNProtocols: ['http/1.1'] }));
        }, callback);
      };
    } else {
      requestOptions.agent = false;
    }

    const req = (secure ? https : http).request(target, requestOptions, res => {
      const { statusCode, headers: responseHeaders } = res;
      if (statusCode >= 300 && statusCode < 400 && responseHeaders.location && redirectsLeft > 0) {
        res.resume();
        const next = new URL(responseHeaders.location, target).href;
        resolve(getText(next, options, redirectsLeft - 1));
        return;
      }
      res.setEncoding('utf8');
      let body = '';
      res.on('data', chunk => {
        body += chunk;
      });
      res.on('end', () => {
        resolve({
          status: statusCode,
          statusText: res.statusMessage || '',
          headers: responseHeaders,
          body,
        });
      });
      res.on('error', reject);
    });

    const timer = setTimeout(() => {
      const error = new Error(`no answer within ${timeoutMs / 1000} seconds`);
      error.code = 'ETIMEDOUT';
      req.destroy(error);
    }, timeoutMs);
    req.once('close', () => clearTimeout(timer));
    req.on('error', reject);
    req.end();
  });
}

module.exports = { getText };
