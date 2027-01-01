#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const yargs = require('yargs/yargs');
const { hideBin } = require('yargs/helpers');

const Tunnel = require('../lib/Tunnel');
const { parseCredentials } = require('../lib/auth');
const { DEFAULT_HOST, isPublicServer } = require('../lib/host');
const { startInspector, DEFAULT_PORT: INSPECTOR_PORT, BODY_LIMIT } = require('../lib/inspector');
const openUrl = require('../lib/openUrl');
const { renderQr } = require('../lib/qr');
const { createReporter } = require('../lib/reporter');
const { startStaticServer } = require('../lib/staticServer');
const { useColors } = require('../lib/terminal');
const { fetchTunnelPassword } = require('../lib/tunnelPassword');
const { version } = require('../package.json');

const parser = yargs(hideBin(process.argv))
  .usage('Usage: lt --port <number> [options]\n       lt --serve <directory> [options]')
  // every option can also be given as an LT_ environment variable (LT_PORT, LT_SUBDOMAIN, ...)
  .env('LT')
  .option('port', {
    alias: 'p',
    type: 'number',
    describe: 'Internal HTTP server port (defaults to the PORT environment variable)',
  })
  .option('host', {
    alias: 'h',
    type: 'string',
    describe: 'Upstream server providing forwarding',
    default: DEFAULT_HOST,
  })
  .option('subdomain', {
    alias: 's',
    type: 'string',
    describe: 'Request this subdomain',
  })
  .option('serve', {
    type: 'string',
    describe: 'Serve the files in this directory (the current one when empty) instead of a local server',
  })
  .option('auth', {
    type: 'string',
    describe: 'Ask visitors for a user name and password (HTTP Basic), e.g. admin:s3cret',
  })
  .option('local-host', {
    alias: 'l',
    type: 'string',
    describe: 'Tunnel traffic to this host instead of localhost, override Host header to this host',
  })
  .option('local-https', {
    type: 'boolean',
    describe: 'Tunnel traffic to a local HTTPS server',
  })
  .option('local-cert', {
    type: 'string',
    describe: 'Path to certificate PEM file for local HTTPS server',
  })
  .option('local-key', {
    type: 'string',
    describe: 'Path to certificate key file for local HTTPS server',
  })
  .option('local-ca', {
    type: 'string',
    describe: 'Path to certificate authority file for self-signed certificates',
  })
  .option('allow-invalid-cert', {
    type: 'boolean',
    describe: 'Disable certificate checks for your local HTTPS server (ignore cert/key/ca options)',
  })
  .option('open', {
    alias: 'o',
    type: 'boolean',
    describe: 'Opens the tunnel URL in your browser',
  })
  .option('qr', {
    type: 'boolean',
    describe: 'Show a QR code of the public url, to open it on a phone',
  })
  .option('inspect', {
    alias: 'i',
    type: 'string',
    describe: `Inspect requests in your browser at http://127.0.0.1:${INSPECTOR_PORT} (--inspect <port> picks the port)`,
  })
  .option('print-requests', {
    type: 'boolean',
    describe:
      'Log every request with its status, duration and size (on by default in a terminal and with --json)',
  })
  .option('json', {
    type: 'boolean',
    describe: 'Print one JSON object per line (url, password, requests, errors) for scripts',
  })
  .option('print-password', {
    type: 'boolean',
    default: true,
    describe: 'Print the tunnel password that loca.lt may ask visitors for (--no-print-password hides it)',
  })
  .option('proxy', {
    type: 'string',
    describe:
      'Reach the tunnel server through a SOCKS5 or HTTP proxy, e.g. socks5://127.0.0.1:10808',
  })
  .epilogue(
    'Every option can also be set with an LT_ environment variable, e.g. LT_SUBDOMAIN=myapp.\n' +
      'PORT is used when no port is given.'
  )
  .help('help', 'Show this help and exit')
  .version(version);

const argv = parser.parseSync();

// Shows the help and exits, for arguments that cannot work.
function usageError(message) {
  parser.showHelp();
  console.error(`\nInvalid argument: ${message}`);
  process.exit(1);
}

function parsePort(value, { allowZero = false } = {}) {
  const number = Number(value);
  const valid =
    value !== undefined && value !== '' && Number.isInteger(number) && number >= (allowZero ? 0 : 1) && number <= 65535;
  return valid ? number : null;
}

// --serve: the directory to serve; --port then only picks the port of the file server
const serveDir = argv.serve !== undefined ? path.resolve(String(argv.serve) || '.') : null;
let port;
if (serveDir) {
  port = argv.port === undefined ? 0 : parsePort(argv.port, { allowZero: true });
  if (port === null) {
    usageError('`port` must be a number between 0 and 65535');
  }
  if (!fs.statSync(serveDir, { throwIfNoEntry: false })?.isDirectory()) {
    console.error(`error: cannot serve ${serveDir}: not a directory`);
    process.exit(1);
  }
} else {
  port = parsePort(argv.port !== undefined ? argv.port : process.env.PORT);
  if (port === null) {
    usageError('`port` must be a number between 1 and 65535');
  }
}

// --inspect alone uses the default port (or the next free one), --inspect <port> that port
function parseInspect(value) {
  if (value === undefined || value === false || value === 'false') {
    return null;
  }
  if (value === '' || value === true || value === 'true') {
    return { port: INSPECTOR_PORT, fallback: true };
  }
  const inspectPort = parsePort(value, { allowZero: true });
  if (inspectPort === null) {
    usageError('`inspect` must be a port number between 0 and 65535');
  }
  return { port: inspectPort, fallback: false };
}
const inspect = parseInspect(argv.inspect);

// --auth user:password
const credentials = argv.auth !== undefined ? parseCredentials(argv.auth) : null;
if (argv.auth !== undefined && !credentials) {
  usageError('`auth` must be a user name and a password separated by a colon, e.g. admin:s3cret');
}

// how long the terminal banner waits for the tunnel password before showing up without it
const PASSWORD_WAIT_MS = 2500;
// while the server cannot be reached, say so at most once a minute
const NOTICE_INTERVAL_MS = 60000;

// a person at a terminal gets the banner and the request log; piped output keeps the
// classic lines, unless --json asks for JSON lines
const interactive = Boolean(process.stdout.isTTY);
const mode = argv.json ? 'json' : interactive ? 'pretty' : 'plain';
const colors = useColors(process.stdout);
const reporter = createReporter({ mode, colors, version });
const printRequests = argv.printRequests !== undefined ? argv.printRequests : mode !== 'plain';

const delay = milliseconds =>
  new Promise(resolve => {
    setTimeout(resolve, milliseconds, null).unref();
  });

let tunnel = null;
let inspector = null;
let fileServer = null;

const fail = message => {
  reporter.error(message);
  if (tunnel) {
    tunnel.close();
  }
  process.exit(1);
};

const shutdown = () => {
  if (tunnel) {
    tunnel.close();
  }
  if (inspector) {
    inspector.close();
  }
  if (fileServer) {
    fileServer.close();
  }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Registers the tunnel, then prints the banner and follows the tunnel.
function openTunnel(localUrl) {
  let lastNoticeAt = 0;
  tunnel.on('retry', ({ error, target }) => {
    if (Date.now() - lastNoticeAt >= NOTICE_INTERVAL_MS) {
      lastNoticeAt = Date.now();
      reporter.warn(`could not reach ${target} (${error.message}), retrying...`);
    }
  });

  tunnel.on('error', err => {
    fail(err.message);
  });

  tunnel.open(async err => {
    if (err) {
      fail(err.message);
      return;
    }
    lastNoticeAt = 0;
    if (inspector) {
      inspector.setStatus({ url: tunnel.url });
    }

    if (argv.subdomain && tunnel.clientId !== argv.subdomain) {
      reporter.note(
        `the subdomain "${argv.subdomain}" was not available, you got "${tunnel.clientId}" instead`
      );
    }

    const passwordLookup =
      argv.printPassword && isPublicServer(argv.host)
        ? fetchTunnelPassword({ proxy: argv.proxy })
        : Promise.resolve(null);
    const password = reporter.waitsForPassword
      ? await Promise.race([passwordLookup, delay(PASSWORD_WAIT_MS)])
      : null;

    /**
     * `cachedUrl` is set when using a proxy server that support resource caching.
     * This URL generally remains available after the tunnel itself has closed.
     * @see https://github.com/localtunnel/localtunnel/pull/319#discussion_r319846289
     */
    reporter.ready({
      url: tunnel.url,
      cachedUrl: tunnel.cachedUrl,
      local: localUrl,
      serving: fileServer ? fileServer.root : undefined,
      inspector: inspector ? inspector.url : undefined,
      authUser: credentials ? credentials.user : undefined,
      password,
      qr: argv.qr ? renderQr(tunnel.url, { colors }) : undefined,
    });
    passwordLookup.then(found => {
      if (found && inspector) {
        inspector.setStatus({ password: found });
      }
      if (found && !password) {
        reporter.password(found);
      }
    });

    if (argv.open) {
      openUrl(tunnel.url).then(openError => {
        if (openError) {
          reporter.warn(`could not open a browser: ${openError.message}`);
        }
      });
    }

    if (printRequests) {
      tunnel.on('response', exchange => reporter.exchange(exchange));
    }

    // `url` fires when the first connection is up, and again after the tunnel had to be
    // registered anew (for example after the computer was asleep)
    let urlEvents = 0;
    tunnel.on('url', url => {
      urlEvents += 1;
      if (urlEvents > 1) {
        lastNoticeAt = 0;
        if (inspector) {
          inspector.setStatus({ url });
        }
        reporter.reconnected(url);
      }
    });
  });
}

async function main() {
  if (serveDir) {
    try {
      fileServer = await startStaticServer({ root: serveDir, port });
    } catch (err) {
      fail(
        err.code === 'EADDRINUSE'
          ? `cannot serve ${serveDir}: port ${port} is already in use`
          : `cannot serve ${serveDir}: ${err.message}`
      );
      return;
    }
    port = fileServer.port;
  }

  tunnel = new Tunnel({
    port,
    host: argv.host,
    subdomain: argv.subdomain,
    local_host: fileServer ? '127.0.0.1' : argv.localHost,
    local_https: fileServer ? false : argv.localHttps,
    local_cert: argv.localCert,
    local_key: argv.localKey,
    local_ca: argv.localCa,
    allow_invalid_cert: argv.allowInvalidCert,
    proxy: argv.proxy,
    auth: argv.auth,
    // the inspector shows the beginning of each body
    capture_body_limit: inspect ? BODY_LIMIT : 0,
  });
  const localUrl = fileServer
    ? fileServer.url
    : `${argv.localHttps ? 'https' : 'http'}://${argv.localHost || 'localhost'}:${port}`;

  if (inspect) {
    // start the inspector first, so that it sees the very first request
    try {
      inspector = await startInspector({
        tunnel,
        port: inspect.port,
        fallback: inspect.fallback,
        status: { version, local: localUrl },
      });
    } catch (err) {
      fail(
        err.code === 'EADDRINUSE'
          ? `cannot start the inspector: port ${inspect.port} is already in use`
          : `cannot start the inspector: ${err.message}`
      );
      return;
    }
  }

  openTunnel(localUrl);
}

main();
