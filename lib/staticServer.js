'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const http = require('http');
const path = require('path');

// content types by file extension; text types are sent as UTF-8
const MIME_TYPES = {
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.cjs': 'text/javascript',
  '.json': 'application/json',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.xml': 'application/xml',
  '.yaml': 'text/yaml',
  '.yml': 'text/yaml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};
const UTF8_TYPES = /^text\/|^application\/(?:json|manifest\+json|xml)$|^image\/svg\+xml$/;
const COMMON_HEADERS = { 'x-content-type-options': 'nosniff' };

function contentType(filePath) {
  const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  return UTF8_TYPES.test(type) ? `${type}; charset=utf-8` : type;
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

// Names that are not served: dotfiles such as .env or .git, except .well-known.
function isHidden(name) {
  return name.startsWith('.') && name !== '.well-known';
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function formatSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KiB', 'MiB', 'GiB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

// The byte range asked for with a Range header: null to send the whole file (no header,
// or a form that is not supported, such as several ranges), or 'unsatisfiable'.
function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!match || (match[1] === '' && match[2] === '')) {
    return null;
  }
  if (match[1] === '') {
    const suffix = Number(match[2]);
    return suffix === 0 || size === 0 ? 'unsatisfiable' : { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(match[1]);
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  return start >= size || start > end ? 'unsatisfiable' : { start, end };
}

// Whether the browser's cached copy is still current.
function isFresh(headers, etag, modified) {
  const noneMatch = headers['if-none-match'];
  if (noneMatch !== undefined) {
    return noneMatch
      .split(',')
      .map(tag => tag.trim().replace(/^W\//, ''))
      .some(tag => tag === '*' || tag === etag.replace(/^W\//, ''));
  }
  const modifiedSince = Date.parse(headers['if-modified-since'] || '');
  return !Number.isNaN(modifiedSince) && Math.floor(modified.getTime() / 1000) * 1000 <= modifiedSince;
}

function sendText(res, status, text, headers = {}) {
  res.writeHead(status, {
    ...COMMON_HEADERS,
    'content-type': 'text/plain; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    ...headers,
  });
  res.end(text);
}

function sendFile(req, res, filePath, stats) {
  const etag = `W/"${stats.size.toString(16)}-${Math.floor(stats.mtimeMs).toString(16)}"`;
  const lastModified = stats.mtime.toUTCString();
  const cacheHeaders = { etag, 'last-modified': lastModified, 'cache-control': 'no-cache' };
  if (isFresh(req.headers, etag, stats.mtime)) {
    res.writeHead(304, { ...COMMON_HEADERS, ...cacheHeaders });
    res.end();
    return;
  }

  const headers = {
    ...COMMON_HEADERS,
    ...cacheHeaders,
    'content-type': contentType(filePath),
    'accept-ranges': 'bytes',
  };
  const range = parseRange(req.headers.range, stats.size);
  if (range === 'unsatisfiable') {
    res.writeHead(416, { ...COMMON_HEADERS, 'content-range': `bytes */${stats.size}` });
    res.end();
    return;
  }
  const start = range ? range.start : 0;
  const end = range ? range.end : stats.size - 1;
  if (range) {
    headers['content-range'] = `bytes ${start}-${end}/${stats.size}`;
  }
  headers['content-length'] = stats.size === 0 ? 0 : end - start + 1;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD' || stats.size === 0) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath, { start, end });
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

async function sendListing(req, res, directory, urlPath) {
  const entries = (await fsp.readdir(directory, { withFileTypes: true })).filter(entry => !isHidden(entry.name));
  const rows = [];
  for (const entry of entries) {
    let stats;
    try {
      stats = await fsp.stat(path.join(directory, entry.name));
    } catch {
      continue; // a broken link
    }
    rows.push({ name: entry.name, directory: stats.isDirectory(), size: stats.size, modified: stats.mtime });
  }
  rows.sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name));

  const title = `Index of ${urlPath}`;
  const lines = rows.map(row => {
    const href = encodeURIComponent(row.name) + (row.directory ? '/' : '');
    const name = escapeHtml(row.name) + (row.directory ? '/' : '');
    const size = row.directory ? '' : formatSize(row.size);
    const modified = row.modified.toISOString().slice(0, 16).replace('T', ' ');
    return `<tr><td><a href="${href}">${name}</a></td><td>${size}</td><td>${modified}</td></tr>`;
  });
  if (urlPath !== '/') {
    lines.unshift('<tr><td><a href="../">../</a></td><td></td><td></td></tr>');
  }
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; --accent: #e8590c; }
  body { margin: 0 auto; max-width: 860px; padding: 32px 20px; font: 14px/1.5 system-ui, sans-serif; }
  h1 { margin: 0 0 20px; font-size: 18px; font-weight: 600; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 7px 10px; border-bottom: 1px solid rgba(128, 128, 128, 0.2); text-align: left; }
  th { color: gray; font-size: 12px; font-weight: 500; }
  td:nth-child(n+2), th:nth-child(n+2) { color: gray; white-space: nowrap; font-variant-numeric: tabular-nums; }
  td:first-child { word-break: break-all; }
  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
  footer { margin-top: 20px; color: gray; font-size: 12px; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<table>
<thead><tr><th>Name</th><th>Size</th><th>Modified (UTC)</th></tr></thead>
<tbody>
${lines.join('\n')}
</tbody>
</table>
<footer>Served by localtunnel</footer>
</body>
</html>
`;
  res.writeHead(200, {
    ...COMMON_HEADERS,
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(html),
    'cache-control': 'no-cache',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
  });
  res.end(req.method === 'HEAD' ? undefined : html);
}

// Serves the files in `root` over HTTP: GET and HEAD, index.html or a listing for
// directories, conditional requests and single byte ranges. Dotfiles (except
// .well-known) and anything outside `root`, also through symbolic links, are not served.
function createStaticHandler(root) {
  // the same (native) realpath as for the requested files, so that both resolve drive
  // mappings and links the same way
  const realRoot = fs.realpathSync.native(root);

  return async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed\n', { allow: 'GET, HEAD' });
      return;
    }

    const url = new URL(req.url, 'http://static.invalid');
    let decoded;
    try {
      decoded = decodeURIComponent(url.pathname);
    } catch {
      sendText(res, 400, 'Bad request\n');
      return;
    }
    const segments = decoded.split(/[\\/]+/).filter(Boolean);
    if (decoded.includes('\0') || segments.includes('..')) {
      sendText(res, 403, 'Forbidden\n');
      return;
    }
    if (segments.some(isHidden)) {
      sendText(res, 404, 'Not found\n');
      return;
    }

    let filePath;
    let stats;
    try {
      filePath = await fsp.realpath(path.join(realRoot, ...segments));
      stats = await fsp.stat(filePath);
    } catch {
      sendText(res, 404, 'Not found\n');
      return;
    }
    // a symbolic link that leads out of the directory
    if (!isInside(realRoot, filePath)) {
      sendText(res, 404, 'Not found\n');
      return;
    }

    if (stats.isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        sendText(res, 301, 'Moved permanently\n', { location: `${url.pathname}/${url.search}` });
        return;
      }
      const index = path.join(filePath, 'index.html');
      try {
        const indexStats = await fsp.stat(index);
        if (indexStats.isFile()) {
          sendFile(req, res, index, indexStats);
          return;
        }
      } catch {
        // no index.html: list the directory
      }
      await sendListing(req, res, filePath, url.pathname);
      return;
    }
    if (!stats.isFile()) {
      sendText(res, 404, 'Not found\n');
      return;
    }
    sendFile(req, res, filePath, stats);
  };
}

// Starts a static file server for `root` and resolves once it listens.
async function startStaticServer({ root, host = '127.0.0.1', port = 0 }) {
  const handle = createStaticHandler(root);
  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => {
      if (res.headersSent) {
        res.destroy();
      } else {
        sendText(res, 500, 'Internal server error\n');
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  return {
    root: path.resolve(root),
    port: address.port,
    url: `http://${host}:${address.port}`,
    server,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

module.exports = { startStaticServer, createStaticHandler, parseRange, contentType };
