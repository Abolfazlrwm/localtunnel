'use strict';

const { EventEmitter } = require('events');
const debug = require('debug')('localtunnel:client');
const fs = require('fs');
const net = require('net');
const tls = require('tls');

const HeaderHostTransformer = require('./HeaderHostTransformer');
const { connectThroughProxy } = require('./proxy');

const LOCAL_RETRY_DELAY_MS = 1000;
// start TCP keep-alive probes after 30s of silence, so that dead connections (sleep,
// network change) are noticed and idle connections survive NAT timeouts
const KEEP_ALIVE_INITIAL_DELAY_MS = 30000;
// first line of an HTTP request, e.g. "GET /index.html HTTP/1.1"
const REQUEST_LINE = /^([A-Za-z]+) (\S+) HTTP\/\d/;
// certificate and TLS handshake errors; connecting again will not fix these
const TLS_ERROR_CODE = /CERT|SELF_SIGNED|UNABLE_TO_|ERR_TLS|ERR_SSL|EPROTO/;

// manages groups of tunnels
module.exports = class TunnelCluster extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.opts = opts;
    this.localTlsOptions = null;
  }

  // Options for the connection to a local HTTPS server. Certificate files are read once.
  _getLocalTlsOptions() {
    const opt = this.opts;
    if (opt.allow_invalid_cert) {
      return { rejectUnauthorized: false };
    }
    if (!this.localTlsOptions) {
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
      this.localTlsOptions = options;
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
      reportDead();
    });

    const connLocal = () => {
      if (remote.destroyed) {
        debug('remote destroyed');
        reportDead();
        return;
      }

      debug('connecting locally to %s://%s:%d', localProtocol, localHost, localPort);
      remote.pause();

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
        remote.resume();

        let stream = remote;

        // if user requested specific local host
        // then we use host header transform to replace the host header
        if (opt.local_host) {
          debug('transform Host header to %s', opt.local_host);
          const transformer = new HeaderHostTransformer({ host: opt.local_host });
          transformer.on('error', err => {
            debug('host header transform error %s', err.message);
            remote.destroy();
          });
          stream = remote.pipe(transformer);
        }

        stream.pipe(thisLocal).pipe(remote);

        // when local closes, also get a new remote
        thisLocal.once('close', hadError => {
          debug('local connection closed [%s]', hadError);
        });
      });
    };

    remote.on('data', data => {
      receivedData = true;
      const start = data.toString('latin1', 0, Math.min(data.length, 2048));
      const match = start.match(REQUEST_LINE);
      if (match) {
        this.emit('request', {
          method: match[1],
          path: match[2],
        });
      }
    });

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
};
