'use strict';

const { EventEmitter } = require('events');
const debug = require('debug')('localtunnel:client');
const fs = require('fs');
const net = require('net');
const tls = require('tls');

const RequestStream = require('./RequestStream');
const {
  parseCredentials,
  basicAuthChecker,
  UNAUTHORIZED_BODY,
  UNAUTHORIZED_HEADERS,
  UNAUTHORIZED_RESPONSE,
} = require('./auth');
const { createExchange, addBody, finishExchange } = require('./exchange');
const { ResponseParser, getHeader } = require('./http');
const { connectThroughProxy } = require('./proxy');

const LOCAL_RETRY_DELAY_MS = 1000;
// start TCP keep-alive probes after 30s of silence, so that dead connections (sleep,
// network change) are noticed and idle connections survive NAT timeouts
const KEEP_ALIVE_INITIAL_DELAY_MS = 30000;
// certificate and TLS handshake errors; connecting again will not fix these
const TLS_ERROR_CODE = /CERT|SELF_SIGNED|UNABLE_TO_|ERR_TLS|ERR_SSL|EPROTO/;

// manages groups of tunnels
class TunnelCluster extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.opts = opts;
    this.localTlsOptions = null;
    this.checkAuth = null;
    if (opts.auth !== undefined) {
      const credentials = parseCredentials(opts.auth);
      if (!credentials) {
        throw new Error('invalid auth: expected "user:password"');
      }
      this.checkAuth = basicAuthChecker(credentials);
    }
  }

  // TLS options for connections to a local HTTPS server, from the local_cert, local_key,
  // local_ca and allow_invalid_cert options. Reads the certificate files.
  static readLocalTlsOptions(opt) {
    if (opt.allow_invalid_cert) {
      return { rejectUnauthorized: false };
    }
    const options = {};
    if (opt.local_cert) {
      options.cert = fs.readFileSync(opt.local_cert);
    }
    if (opt.local_key) {
      options.key = fs.readFileSync(opt.local_key);
    }
    if (opt.local_ca) {
      options.ca = [fs.readFileSync(opt.local_ca)];
    }
    return options;
  }

  // Options for the connection to a local HTTPS server. Certificate files are read once.
  _getLocalTlsOptions() {
    if (!this.localTlsOptions) {
      this.localTlsOptions = TunnelCluster.readLocalTlsOptions(this.opts);
    }
    return this.localTlsOptions;
  }

  open() {
    const opt = this.opts;

    // Prefer IP if returned by the server
    const remoteHostOrIp = opt.remote_ip || opt.remote_host;
    const remotePort = opt.remote_port;

    debug(
      'establishing tunnel to %s:%s%s',
      remoteHostOrIp,
      remotePort,
      opt.proxy ? ' through the proxy' : ''
    );

    if (opt.proxy) {
      connectThroughProxy(opt.proxy, remoteHostOrIp, remotePort).then(
        remote => this._setUp(remote, true),
        err => {
          debug('proxy connection failed: %s', err.message);
          this.emit('dead', { connected: false, receivedData: false, duration: 0, error: err });
        }
      );
      return;
    }

    // connection to localtunnel server
    const remote = net.connect({
      host: remoteHostOrIp,
      port: remotePort,
    });
    this._setUp(remote, false);
  }

  // Connects a connection to the tunnel server with the local server. `alreadyConnected`
  // is true when it was opened through a proxy.
  _setUp(remote, alreadyConnected) {
    const opt = this.opts;
    const localHost = opt.local_host || 'localhost';
    const localPort = opt.local_port;
    const localProtocol = opt.local_https ? 'https' : 'http';

    remote.setKeepAlive(true, KEEP_ALIVE_INITIAL_DELAY_MS);

    let connectedAt = 0;
    let receivedData = false;
    let lastError = null;
    let deadReported = false;
    let local = null;
    // requests on this connection that wait for their response, oldest first
    const pending = [];
    const bodyLimit = opt.capture_body_limit || 0;

    const finish = exchange => {
      this.emit('response', finishExchange(exchange));
    };

    const responses = new ResponseParser({
      onResponse: response => {
        const exchange = pending[0];
        if (exchange) {
          exchange.status = response.status;
          exchange.statusText = response.statusText;
          exchange.responseHeaders = response.headers;
        }
      },
      onBody: data => {
        if (pending[0]) {
          addBody(pending[0], 'response', data, bodyLimit);
        }
      },
      onResponseEnd: () => {
        const exchange = pending.shift();
        if (exchange) {
          finish(exchange);
        }
      },
    });

    // every request goes through this stream on its way to the local server; it also
    // rewrites the Host header for --local-host and checks the credentials for --auth
    const checkAuth = this.checkAuth;
    const requests = new RequestStream({
      host: opt.local_host,
      authorize: checkAuth ? request => checkAuth(getHeader(request.headers, 'authorization')) : undefined,
      onReject: request => {
        // answered here, without the local server; the connection closes afterwards
        const exchange = createExchange(request);
        exchange.status = 401;
        exchange.statusText = 'Unauthorized';
        exchange.responseHeaders = UNAUTHORIZED_HEADERS.map(header => [...header]);
        addBody(exchange, 'response', Buffer.from(UNAUTHORIZED_BODY), bodyLimit);
        this.emit('request', exchange);
        finish(exchange);
        remote.end(UNAUTHORIZED_RESPONSE);
      },
      onRequest: request => {
        const exchange = createExchange(request);
        pending.push(exchange);
        responses.expect(request.method);
        this.emit('request', exchange);
      },
      onBody: data => {
        const exchange = pending[pending.length - 1];
        if (exchange) {
          addBody(exchange, 'request', data, bodyLimit);
        }
      },
    });
    requests.on('error', err => {
      debug('request stream error %s', err.message);
      remote.destroy();
    });

    // Tell the Tunnel (once) that this connection is gone, so that it opens another one.
    // The details let it tell a finished request from a failure.
    const reportDead = () => {
      if (deadReported) {
        return;
      }
      deadReported = true;
      this.emit('dead', {
        connected: connectedAt > 0,
        receivedData,
        duration: connectedAt ? Date.now() - connectedAt : 0,
        error: lastError,
      });
    };

    remote.on('error', err => {
      debug('got remote connection error', err.message);
      lastError = err;
      remote.destroy();
    });

    remote.once('close', () => {
      debug('remote close');
      if (local) {
        local.end();
      }
      for (const exchange of pending.splice(0)) {
        exchange.error = 'the connection closed before the response was complete';
        finish(exchange);
      }
      reportDead();
    });

    const connLocal = () => {
      if (remote.destroyed) {
        debug('remote destroyed');
        reportDead();
        return;
      }

      debug('connecting locally to %s://%s:%d', localProtocol, localHost, localPort);

      // autoSelectFamily: "localhost" may resolve to ::1 while the server only listens
      // on 127.0.0.1 (or the other way round); try both
      const target = { host: localHost, port: localPort, autoSelectFamily: true };
      if (opt.local_https) {
        if (opt.allow_invalid_cert) {
          debug('allowing invalid certificates');
        }
        try {
          Object.assign(target, this._getLocalTlsOptions());
        } catch (err) {
          this.emit(
            'error',
            new Error(`cannot read the certificate files of the local HTTPS server: ${err.message}`)
          );
          remote.destroy();
          return;
        }
      }

      // connection to local http server
      const thisLocal = opt.local_https ? tls.connect(target) : net.connect(target);
      local = thisLocal;
      let localConnected = false;
      let localFailed = false;

      thisLocal.on('error', err => {
        if (localFailed) {
          return;
        }
        localFailed = true;
        debug('local error %s', err.message);
        thisLocal.destroy();

        if (opt.local_https && TLS_ERROR_CODE.test(err.code || '')) {
          this.emit(
            'error',
            new Error(
              `cannot connect to the local HTTPS server at ${localHost}:${localPort}: ${err.message}` +
                ' (for a self-signed certificate use --local-ca or --allow-invalid-cert)'
            )
          );
          remote.destroy();
          return;
        }

        if (localConnected) {
          // the local server went away in the middle of a request; start over
          remote.destroy();
          return;
        }

        // The local server is not running (yet): keep the tunnel connection and retry.
        // TODO some languages have single threaded servers which makes opening up
        // multiple local connections impossible. We need a smarter way to scale
        // and adjust for such instances to avoid beating on the door of the server
        setTimeout(connLocal, LOCAL_RETRY_DELAY_MS);
      });

      thisLocal.once(opt.local_https ? 'secureConnect' : 'connect', () => {
        debug('connected locally');
        localConnected = true;

        requests.pipe(thisLocal).pipe(remote);
        thisLocal.on('data', chunk => responses.push(chunk));
        thisLocal.once('end', () => responses.end());

        // when local closes, also get a new remote
        thisLocal.once('close', hadError => {
          debug('local connection closed [%s]', hadError);
        });
      });
    };

    remote.on('data', () => {
      receivedData = true;
    });
    // requests wait in the stream until the local connection is up
    remote.pipe(requests);

    // tunnel is considered open when remote connects
    const onConnect = () => {
      connectedAt = Date.now();
      this.emit('open', remote);
      connLocal();
    };

    if (!alreadyConnected) {
      remote.once('connect', onConnect);
    } else if (remote.destroyed) {
      reportDead();
    } else {
      onConnect();
    }
  }
}

module.exports = TunnelCluster;
