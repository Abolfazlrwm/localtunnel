'use strict';

const { EventEmitter } = require('events');
const debug = require('debug')('localtunnel:client');

const TunnelCluster = require('./TunnelCluster');
const { DEFAULT_HOST, normalizeHost, hostnameOf } = require('./host');
const { getText } = require('./request');

const REQUEST_TIMEOUT_MS = 15000;
const RETRY_MIN_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 10000;

// Delay before retry number `attempt` (counting from 1): 1s, 2s, 4s, 8s, then 10s.
function retryDelay(attempt) {
  return Math.min(RETRY_MIN_DELAY_MS * 2 ** Math.max(0, attempt - 1), RETRY_MAX_DELAY_MS);
}

function parseJson(text) {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

// Errors from connection attempts to several addresses can have an empty message.
function readableError(err) {
  if (err instanceof Error && err.message) {
    return err;
  }
  const error = new Error((err && err.code) || String(err), { cause: err });
  error.code = err && err.code;
  return error;
}

class Tunnel extends EventEmitter {
  constructor(opts = {}) {
    super();
    // copy, so that filling in defaults does not change the caller's object
    this.opts = { ...opts };
    if (!this.opts.host) {
      this.opts.host = DEFAULT_HOST;
    }
    this.closed = false;
    this.tunnelCluster = null;
    this._timers = new Set();
  }

  // setTimeout that is cancelled by close()
  _setTimeout(fn, delay) {
    const timer = setTimeout(() => {
      this._timers.delete(timer);
      fn();
    }, delay);
    this._timers.add(timer);
  }

  _getInfo(body, baseUrl) {
    const { id, ip, port, url, cached_url, max_conn_count } = body;
    const { port: local_port, local_host } = this.opts;
    const { local_https, local_cert, local_key, local_ca, allow_invalid_cert } = this.opts;
    return {
      name: id,
      url,
      cached_url,
      max_conn: max_conn_count || 1,
      remote_host: hostnameOf(baseUrl),
      remote_ip: ip,
      remote_port: port,
      local_port,
      local_host,
      local_https,
      local_cert,
      local_key,
      local_ca,
      allow_invalid_cert,
    };
  }

  // Asks the server for a tunnel and calls back with the connection info. Network
  // problems, rate limiting and server errors are retried with a growing delay (and a
  // `retry` event); any other refusal, such as an invalid subdomain, is reported at once.
  _init(cb, subdomain = this.opts.subdomain) {
    let baseUrl;
    try {
      baseUrl = normalizeHost(this.opts.host);
    } catch (err) {
      cb(new Error(`invalid host "${this.opts.host}": ${err.message}`));
      return;
    }

    const uri = subdomain ? `${baseUrl}/${encodeURIComponent(subdomain)}` : `${baseUrl}/?new`;
    let attempt = 0;
    let finished = false;

    const onClose = () => {
      finish(new Error('tunnel was closed before it was established'));
    };

    const finish = (err, info) => {
      if (finished) {
        return;
      }
      finished = true;
      this.removeListener('close', onClose);
      cb(err, info);
    };

    const retry = error => {
      attempt += 1;
      const delay = retryDelay(attempt);
      debug('tunnel server unavailable (%s), retry in %dms', error.message, delay);
      this.emit('retry', { attempt, delay, error, target: baseUrl });
      this._setTimeout(request, delay);
    };

    const request = async () => {
      if (finished) {
        return;
      }
      if (this.closed) {
        onClose();
        return;
      }

      let res;
      try {
        res = await getText(uri, {
          headers: { accept: 'application/json' },
          timeoutMs: REQUEST_TIMEOUT_MS,
        });
      } catch (err) {
        if (finished) {
          return;
        }
        retry(readableError(err));
        return;
      }

      // closed while waiting for the answer
      if (finished) {
        return;
      }

      const body = parseJson(res.body);
      debug('got tunnel information', res.status, body);
      const ok = res.status >= 200 && res.status < 300;

      if (ok && body && body.url && body.port) {
        finish(null, this._getInfo(body, baseUrl));
        return;
      }

      const reason =
        (body && body.message) || `the server answered ${res.status} ${res.statusText}`.trim();
      if (res.status === 429 || res.status >= 500) {
        retry(new Error(reason));
        return;
      }
      if (ok) {
        finish(new Error(`${baseUrl} did not answer like a localtunnel server`));
        return;
      }
      finish(new Error(reason));
    };

    this.once('close', onClose);
    request();
  }

  _applyInfo(info) {
    this.clientId = info.name;
    this.url = info.url;

    // `cached_url` is only returned by proxy servers that support resource caching.
    if (info.cached_url) {
      this.cachedUrl = info.cached_url;
    }
  }

  _establish(info) {
    // increase max event listeners so that localtunnel consumers don't get
    // warning messages as soon as they setup even one listener. See #71
    this.setMaxListeners(info.max_conn + (EventEmitter.defaultMaxListeners || 10));

    this.tunnelCluster = new TunnelCluster(info);

    // only emit the url the first time
    this.tunnelCluster.once('open', () => {
      this.emit('url', info.url);
    });

    // re-emit socket error
    this.tunnelCluster.on('error', err => {
      debug('got socket error', err.message);
      this.emit('error', err);
    });

    let tunnelCount = 0;

    // track open count
    this.tunnelCluster.on('open', tunnel => {
      tunnelCount++;
      debug('tunnel open [total: %d]', tunnelCount);

      const closeHandler = () => {
        tunnel.destroy();
      };

      if (this.closed) {
        return closeHandler();
      }

      this.once('close', closeHandler);
      tunnel.once('close', () => {
        this.removeListener('close', closeHandler);
      });
    });

    // when a tunnel dies, open a new one
    this.tunnelCluster.on('dead', () => {
      tunnelCount--;
      debug('tunnel dead [total: %d]', tunnelCount);
      if (this.closed) {
        return;
      }
      this.tunnelCluster.open();
    });

    this.tunnelCluster.on('request', req => {
      this.emit('request', req);
    });

    // establish as many tunnels as allowed
    for (let count = 0; count < info.max_conn; ++count) {
      this.tunnelCluster.open();
    }
  }

  open(cb) {
    this._init((err, info) => {
      if (err) {
        cb(err);
        return;
      }

      this._applyInfo(info);
      this._establish(info);
      cb();
    });
  }

  close() {
    if (this.closed) {
      return;
    }
    this.closed = true;
    for (const timer of this._timers) {
      clearTimeout(timer);
    }
    this._timers.clear();
    this.emit('close');
  }
}

Tunnel.DEFAULT_HOST = DEFAULT_HOST;

module.exports = Tunnel;
