'use strict';

const crypto = require('crypto');

// HTTP Basic authentication for --auth: requests without the right user name and password
// are answered by the client itself and never reach the local server.

const REALM = 'localtunnel';
const UNAUTHORIZED_BODY = 'Authentication required.\n';
const UNAUTHORIZED_HEADERS = [
  ['WWW-Authenticate', `Basic realm="${REALM}", charset="UTF-8"`],
  ['Content-Type', 'text/plain; charset=utf-8'],
  ['Content-Length', String(Buffer.byteLength(UNAUTHORIZED_BODY))],
  ['Cache-Control', 'no-store'],
  ['Connection', 'close'],
];
const UNAUTHORIZED_RESPONSE = Buffer.from(
  [
    'HTTP/1.1 401 Unauthorized',
    ...UNAUTHORIZED_HEADERS.map(([name, value]) => `${name}: ${value}`),
    '',
    UNAUTHORIZED_BODY,
  ].join('\r\n')
);

// "user:password" -> { user, password }; the password may contain colons. Null when the
// user name or the password is missing.
function parseCredentials(value) {
  const text = typeof value === 'string' ? value : '';
  const colon = text.indexOf(':');
  if (colon < 1 || colon === text.length - 1) {
    return null;
  }
  return { user: text.slice(0, colon), password: text.slice(colon + 1) };
}

const digest = value => crypto.createHash('sha256').update(value).digest();

// Returns a function that tells whether an Authorization header value carries these
// credentials. The comparison takes the same time whatever the input.
function basicAuthChecker({ user, password }) {
  const expected = digest(`${user}:${password}`);
  return header => {
    const match = /^Basic +([A-Za-z0-9+/]+={0,2}) *$/i.exec(header || '');
    if (!match) {
      return false;
    }
    return crypto.timingSafeEqual(digest(Buffer.from(match[1], 'base64')), expected);
  };
}

module.exports = {
  parseCredentials,
  basicAuthChecker,
  UNAUTHORIZED_BODY,
  UNAUTHORIZED_HEADERS,
  UNAUTHORIZED_RESPONSE,
};
