'use strict';

// The public localtunnel server. The old default, https://localtunnel.me, cannot be
// reached from some networks; the server itself lives at loca.lt (tunnel urls are
// https://<name>.loca.lt).
const DEFAULT_HOST = 'https://loca.lt';

// Accepts "https://loca.lt", "loca.lt" or "http://example.com:8080/prefix/" and returns
// the base url of the server without a trailing slash.
function normalizeHost(host) {
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(host) ? host : `https://${host}`;
  const url = new URL(withScheme);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`unsupported protocol ${url.protocol}`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

// Host name to open tunnel connections to; IPv6 addresses lose their brackets.
function hostnameOf(baseUrl) {
  return new URL(baseUrl).hostname.replace(/^\[(.*)\]$/, '$1');
}

// True for the public server, the only one that shows visitors a reminder page that
// asks for a tunnel password.
function isPublicServer(host) {
  try {
    const hostname = hostnameOf(normalizeHost(host));
    return hostname === 'loca.lt' || hostname.endsWith('.loca.lt') || hostname === 'localtunnel.me';
  } catch {
    return false;
  }
}

module.exports = { DEFAULT_HOST, normalizeHost, hostnameOf, isPublicServer };
