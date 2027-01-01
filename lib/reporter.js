'use strict';

const { summarizeExchange } = require('./exchange');
const { createPalette, formatExchange } = require('./terminal');

const LABEL_WIDTH = 11;

// Prints what happens to a tunnel. "pretty" is for a person at a terminal; "plain" keeps
// the classic `your url is: ...` lines that scripts parse; "json" writes one JSON object
// per line to stdout.
function createReporter({ mode, colors = false, version, stdout = process.stdout, stderr = process.stderr }) {
  const palette = createPalette(colors);
  const out = line => stdout.write(`${line}\n`);
  const err = line => stderr.write(`${line}\n`);

  if (mode === 'json') {
    // every entry has a type and the time it happened; undefined fields are left out
    const emit = (type, fields) =>
      out(JSON.stringify({ type, time: new Date().toISOString(), ...fields }));
    return {
      waitsForPassword: false,
      ready({ url, cachedUrl, local, serving, inspector, authUser }) {
        const auth = authUser ? { type: 'basic', user: authUser } : undefined;
        emit('ready', { url, cachedUrl, local, serving, inspector, auth, version });
      },
      password(password) {
        emit('password', { password });
      },
      exchange(exchange) {
        emit('request', {
          time: new Date(exchange.startTime).toISOString(),
          ...summarizeExchange(exchange),
        });
      },
      reconnected(url) {
        emit('reconnected', { url });
      },
      note(message) {
        emit('note', { message });
      },
      warn(message) {
        emit('warning', { message });
      },
      error(message) {
        emit('error', { message });
      },
    };
  }

  if (mode === 'plain') {
    return {
      waitsForPassword: false,
      ready({ url, cachedUrl, serving, inspector, qr }) {
        out(`your url is: ${url}`);
        if (cachedUrl) {
          out(`your cachedUrl is: ${cachedUrl}`);
        }
        if (serving) {
          out(`serving: ${serving}`);
        }
        if (inspector) {
          out(`inspector: ${inspector}`);
        }
        if (qr) {
          qr.forEach(out);
        }
      },
      password(password) {
        out(`tunnel password: ${password} (visitors may be asked for it on their first visit)`);
      },
      exchange(exchange) {
        out(formatExchange(exchange, palette));
      },
      reconnected(url) {
        out(`tunnel reconnected, your url is: ${url}`);
      },
      note(message) {
        err(`note: ${message}`);
      },
      warn(message) {
        err(message);
      },
      error(message) {
        err(`error: ${message}`);
      },
    };
  }

  const row = (label, value) => out(`  ${palette.dim(label.padEnd(LABEL_WIDTH))} ${value}`);
  return {
    // the banner looks better with the password in it, so wait a moment for it
    waitsForPassword: true,
    ready({ url, cachedUrl, local, serving, inspector, authUser, password, qr }) {
      out('');
      out(`  ${palette.bold('localtunnel')} ${palette.dim(version)}`);
      out('');
      row('Forwarding', `${palette.accent(palette.bold(url))} ${palette.dim('->')} ${local}`);
      if (serving) {
        row('Serving', serving);
      }
      if (cachedUrl) {
        row('Cached', cachedUrl);
      }
      if (inspector) {
        row('Inspector', inspector);
      }
      if (authUser) {
        // the password is never printed, not even its length
        row('Auth', `${authUser}:${palette.dim('********')}`);
      }
      if (password) {
        row('Password', password);
      }
      if (qr) {
        out('');
        for (const line of qr) {
          out(`  ${line}`);
        }
      }
      out('');
      out(palette.dim('  Press Ctrl+C to stop.'));
      out('');
    },
    password(password) {
      row('Password', password);
    },
    exchange(exchange) {
      out(`  ${formatExchange(exchange, palette)}`);
    },
    reconnected(url) {
      out(`  ${palette.cyan('reconnected')}  ${url}`);
    },
    note(message) {
      err(`  ${palette.yellow('note')}  ${message}`);
    },
    warn(message) {
      err(`  ${palette.yellow('!')} ${message}`);
    },
    error(message) {
      err(`  ${palette.red('error')}  ${message}`);
    },
  };
}

module.exports = { createReporter };
