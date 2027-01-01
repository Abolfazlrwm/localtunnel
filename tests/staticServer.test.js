'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { test, before, after } = require('node:test');

const { startStaticServer, parseRange, contentType } = require('../lib/staticServer');

let site;
let outside;
let server;

// Sends a raw request path (not normalised by a URL parser) and collects the response.
function get(requestPath, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: server.port, method, path: requestPath, headers },
      res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

before(async () => {
  site = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-site-'));
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-outside-'));
  fs.writeFileSync(path.join(site, 'index.html'), '<h1>home</h1>');
  fs.writeFileSync(path.join(site, 'style.css'), 'body { color: red }');
  fs.writeFileSync(path.join(site, 'digits.txt'), '0123456789');
  fs.writeFileSync(path.join(site, 'empty.txt'), '');
  fs.writeFileSync(path.join(site, '.env'), 'SECRET=1');
  fs.mkdirSync(path.join(site, 'docs'));
  fs.writeFileSync(path.join(site, 'docs', 'a & b.md'), '# a');
  fs.mkdirSync(path.join(site, 'docs', 'nested'));
  fs.writeFileSync(path.join(site, 'docs', '.hidden'), 'x');
  fs.mkdirSync(path.join(site, '.well-known'));
  fs.writeFileSync(path.join(site, '.well-known', 'assetlinks.json'), '[]');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'outside');
  server = await startStaticServer({ root: site });
});

after(() => {
  if (server) {
    server.close();
  }
  fs.rmSync(site, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

test('serves index.html and files with their content type', async () => {
  const home = await get('/');
  assert.equal(home.status, 200);
  assert.equal(home.body, '<h1>home</h1>');
  assert.equal(home.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(home.headers['x-content-type-options'], 'nosniff');

  const css = await get('/style.css?v=2');
  assert.equal(css.headers['content-type'], 'text/css; charset=utf-8');
  assert.equal(css.body, 'body { color: red }');

  const empty = await get('/empty.txt');
  assert.equal(empty.status, 200);
  assert.equal(empty.body, '');

  assert.equal(contentType('photo.JPG'), 'image/jpeg');
  assert.equal(contentType('unknown.bin'), 'application/octet-stream');
});

test('lists directories without index.html and redirects to the trailing slash', async () => {
  const redirect = await get('/docs?x=1');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.location, '/docs/?x=1');

  const listing = await get('/docs/');
  assert.equal(listing.status, 200);
  assert.match(listing.headers['content-type'], /^text\/html/);
  assert.match(listing.body, /Index of \/docs\//);
  assert.match(listing.body, /<a href="nested\/">nested\/<\/a>/);
  assert.match(listing.body, /<a href="a%20%26%20b\.md">a &amp; b\.md<\/a>/);
  assert.match(listing.body, /<a href="\.\.\/">/);
  assert.doesNotMatch(listing.body, /hidden/);

  const file = await get('/docs/a%20%26%20b.md');
  assert.equal(file.body, '# a');
});

// The request is refused (403 or 404) and nothing from outside the directory is sent.
async function assertRefused(requestPath) {
  const res = await get(requestPath);
  assert.ok(res.status === 403 || res.status === 404, `${requestPath} answered ${res.status}`);
  assert.notEqual(res.body, 'outside');
}

test('does not serve dotfiles or anything outside the directory', async () => {
  assert.equal((await get('/.env')).status, 404);
  assert.equal((await get('/docs/.hidden')).status, 404);
  assert.equal((await get('/%2eenv')).status, 404);
  const outsideName = path.basename(outside);
  await assertRefused(`/../${outsideName}/secret.txt`);
  await assertRefused(`/%2e%2e/${outsideName}/secret.txt`);
  await assertRefused(`/docs/..%2f..%2f..%2f${outsideName}%2fsecret.txt`);
  await assertRefused(`/docs/..%5c..%5c..%5c${outsideName}%5csecret.txt`);
  assert.equal((await get(`/..%2f${outsideName}%2fsecret.txt`)).status, 403);
  assert.equal((await get('/missing.txt')).status, 404);
  assert.equal((await get('/%E0%A4%A')).status, 400);
  assert.equal((await get('/.well-known/assetlinks.json')).body, '[]');
});

test('does not follow symbolic links out of the directory', async t => {
  try {
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(site, 'link.txt'));
  } catch (err) {
    t.skip(`symbolic links are not available here (${err.code})`);
    return;
  }
  assert.equal((await get('/link.txt')).status, 404);
});

test('answers only GET and HEAD', async () => {
  const head = await get('/digits.txt', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-length'], '10');
  assert.equal(head.body, '');

  const post = await get('/digits.txt', { method: 'POST' });
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
});

test('supports byte ranges', async () => {
  const first = await get('/digits.txt', { headers: { range: 'bytes=0-3' } });
  assert.equal(first.status, 206);
  assert.equal(first.body, '0123');
  assert.equal(first.headers['content-range'], 'bytes 0-3/10');

  assert.equal((await get('/digits.txt', { headers: { range: 'bytes=-2' } })).body, '89');
  assert.equal((await get('/digits.txt', { headers: { range: 'bytes=7-' } })).body, '789');
  assert.equal((await get('/digits.txt', { headers: { range: 'bytes=0-1,4-5' } })).status, 200);

  const unsatisfiable = await get('/digits.txt', { headers: { range: 'bytes=20-' } });
  assert.equal(unsatisfiable.status, 416);
  assert.equal(unsatisfiable.headers['content-range'], 'bytes */10');

  assert.deepEqual(parseRange('bytes=2-100', 10), { start: 2, end: 9 });
  assert.equal(parseRange('bytes=5-2', 10), 'unsatisfiable');
  assert.equal(parseRange('items=0-1', 10), null);
});

test('answers conditional requests with 304', async () => {
  const first = await get('/style.css');
  assert.ok(first.headers.etag);
  assert.equal(first.headers['cache-control'], 'no-cache');

  const byTag = await get('/style.css', { headers: { 'if-none-match': first.headers.etag } });
  assert.equal(byTag.status, 304);
  assert.equal(byTag.body, '');

  const byDate = await get('/style.css', { headers: { 'if-modified-since': first.headers['last-modified'] } });
  assert.equal(byDate.status, 304);

  const stale = await get('/style.css', { headers: { 'if-none-match': 'W/"other"' } });
  assert.equal(stale.status, 200);
});
