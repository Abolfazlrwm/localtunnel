'use strict';

const { createPalette, formatExchange } = require('./terminal');

const LABEL_WIDTH = 11;

// Prints what happens to a tunnel. "pretty" is for a person at a terminal; "plain" keeps
// the classic `your url is: ...` lines that scripts parse.
function createReporter({ mode, colors = false, version, stdout = process.stdout, stderr = process.stderr }) {
  const palette = createPalette(colors);
  const out = line => stdout.write(`${line}\n`);
  const err = line => stderr.write(`${line}\n`);

  if (mode === 'plain') {
    return {
      waitsForPassword: false,
      ready({ url, cachedUrl }) {
        out(`your url is: ${url}`);
        if (cachedUrl) {
          out(`your cachedUrl is: ${cachedUrl}`);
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
    ready({ url, cachedUrl, local, password }) {
      out('');
      out(`  ${palette.bold('localtunnel')} ${palette.dim(version)}`);
      out('');
      row('Forwarding', `${palette.accent(palette.bold(url))} ${palette.dim('->')} ${local}`);
      if (cachedUrl) {
        row('Cached', cachedUrl);
      }
      if (password) {
        row('Password', password);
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
