'use strict';

const { EventEmitter } = require('events');
const debug = require('debug')('localtunnel:client');

const TunnelCluster = require('./TunnelCluster');
const { parseCredentials } = require('./auth');
const { DEFAULT_HOST, normalizeHost, hostnameOf } = require('./host');
const { parseProxy } = require('./proxy');
const { getText } = require('./request');

const REQUEST_TIMEOUT_MS = 15000;
const RETRY_MIN_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 10000;
// a tunnel connection that stayed up this long was working when it closed
const HEALTHY_CONNECTION_MS = 2000;
// failed connection attempts in a row, with no connection up, after which a tunnel that
// used to work is requested from the server again
const REREGISTER_AFTER_FAILURES = 5;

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
    this._reestablishing = false;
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
    const { port: local_port, local_host, proxy, capture_body_limit, auth } = this.opts;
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
      proxy,
      capture_body_limit,
      auth,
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
    if (this.opts.proxy) {
      try {
        parseProxy(this.opts.proxy);
      } catch (err) {
        cb(err);
        return;
      }
    }
    if (this.opts.auth !== undefined && !parseCredentials(this.opts.auth)) {
      cb(new Error('invalid auth: expected "user:password"'));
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
          proxy: this.opts.proxy,
          headers: { accept: 'application/json' },
          timeoutMs: REQUEST_TIMEOUT_MS,
        });
      } catch (err) {
        if (finished) {
          return;
        }
        if (err.fatal) {
          finish(err);
        } else {
          retry(readableError(err));
        }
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

    const cluster = new TunnelCluster(info);
    this.tunnelCluster = cluster;
    // false once the tunnel is closed or this cluster was replaced by a new registration
    const isCurrent = () => !this.closed && this.tunnelCluster === cluster;
    const remote = `${info.remote_ip || info.remote_host}:${info.remote_port}`;

    let tunnelCount = 0;
    // whether a connection of this tunnel has worked (carried requests or stayed up)
    let everUsable = false;
    let refusedReported = false;
    // failed connection attempts since a connection last worked
    let failures = 0;

    // only emit the url the first time
    cluster.once('open', () => {
      if (isCurrent()) {
        this.emit('url', info.url);
      }
    });

    // re-emit socket error
    cluster.on('error', err => {
      debug('got socket error', err.message);
      if (isCurrent()) {
        this.emit('error', err);
      }
    });

    // track open count
    cluster.on('open', tunnel => {
      tunnelCount++;
      debug('tunnel open [total: %d]', tunnelCount);

      const closeHandler = () => {
        tunnel.destroy();
      };

      if (!isCurrent()) {
        closeHandler();
        return;
      }

      this.once('close', closeHandler);
      tunnel.once('close', () => {
        this.removeListener('close', closeHandler);
      });
    });

    cluster.on('request', exchange => {
      if (!this.closed) {
        this.emit('request', exchange);
      }
    });

    cluster.on('response', exchange => {
      if (!this.closed) {
        this.emit('response', exchange);
      }
    });

    // when a tunnel connection ends, open a new one
    cluster.on('dead', ({ connected = true, receivedData = true, duration = 0, error = null } = {}) => {
      if (connected) {
        tunnelCount--;
      }
      debug('tunnel dead [total: %d]', tunnelCount);
      if (!isCurrent()) {
        return;
      }

      // the usual case: a connection that carried requests (or stayed up) was closed
      if (connected && (receivedData || duration >= HEALTHY_CONNECTION_MS)) {
        everUsable = true;
        failures = 0;
        cluster.open();
        return;
      }

      failures++;
      const refused = !connected && error && error.code === 'ECONNREFUSED';

      if (refused && !everUsable) {
        // the very first connections are refused: most likely a firewall
        if (!refusedReported) {
          refusedReported = true;
          this.emit('error', new Error(`connection refused: ${remote} (check your firewall settings)`));
        }
        return;
      }

      if (everUsable && (refused || (failures >= REREGISTER_AFTER_FAILURES && tunnelCount === 0))) {
        // The server no longer accepts connections for this tunnel; it drops tunnels that
        // stay disconnected for a while (sleep, network loss). Register it again.
        this._reestablish();
        return;
      }

      // could not connect, or the connection closed right away: try again after a
      // growing delay instead of hammering the server
      const delay = retryDelay(failures);
      const reason = readableError(error || new Error('the server closed the connection'));
      debug('tunnel connection failed (%s), retry in %dms', reason.message, delay);
      this.emit('retry', { attempt: failures, delay, error: reason, target: remote });
      this._setTimeout(() => {
        if (isCurrent()) {
          cluster.open();
        }
      }, delay);
    });

    // establish as many tunnels as allowed
    for (let count = 0; count < info.max_conn; ++count) {
      cluster.open();
    }
  }

  // The server forgot this tunnel. Ask for the same subdomain again and reconnect;
  // a `url` event is emitted once the tunnel is back.
  _reestablish() {
    if (this._reestablishing || this.closed) {
      return;
    }
    this._reestablishing = true;
    this.tunnelCluster = null;
    debug('tunnel %s was dropped by the server, registering it again', this.clientId);

    this._init((err, info) => {
      this._reestablishing = false;
      if (this.closed) {
        return;
      }
      if (err) {
        this.emit('error', err);
        return;
      }
      this._applyInfo(info);
      this._establish(info);
    }, this.clientId);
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
