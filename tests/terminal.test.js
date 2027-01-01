'use strict';

const assert = require('assert/strict');
const { test } = require('node:test');

const {
  useColors,
  createPalette,
  formatBytes,
  formatDuration,
  formatTime,
  formatExchange,
} = require('../lib/terminal');
const { createReporter } = require('../lib/reporter');

const plain = createPalette(false);
const startTime = new Date(2026, 0, 2, 12, 3, 45).getTime();

// A writable stand-in that keeps everything written to it.
function memoryStream() {
  const stream = {
    text: '',
    write(chunk) {
      stream.text += chunk;
      return true;
    },
  };
  return stream;
}

test('useColors follows the terminal, NO_COLOR and FORCE_COLOR', () => {
  const terminal = { isTTY: true };
  const pipe = { isTTY: false };
  assert.equal(useColors(terminal, {}), true);
  assert.equal(useColors(pipe, {}), false);
  assert.equal(useColors(terminal, { TERM: 'dumb' }), false);
  assert.equal(useColors(terminal, { NO_COLOR: '1' }), false);
  assert.equal(useColors(pipe, { FORCE_COLOR: '1' }), true);
  assert.equal(useColors(terminal, { FORCE_COLOR: '0' }), false);
});

test('createPalette adds ANSI codes only when enabled', () => {
  assert.equal(createPalette(true).red('x'), '\u001b[31mx\u001b[39m');
  assert.equal(plain.red('x'), 'x');
  assert.equal(plain.bold(42), '42');
});

test('formatBytes uses SI units', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(999), '999 B');
  assert.equal(formatBytes(1234), '1.2 kB');
  assert.equal(formatBytes(56789), '57 kB');
  assert.equal(formatBytes(3400000), '3.4 MB');
});

test('formatDuration picks a readable unit', () => {
  assert.equal(formatDuration(0), '0 ms');
  assert.equal(formatDuration(14.4), '14 ms');
  assert.equal(formatDuration(1500), '1.50 s');
  assert.equal(formatDuration(12345), '12.3 s');
  assert.equal(formatDuration(125000), '2 min 5 s');
});

test('formatTime shows the local time of day', () => {
  assert.equal(formatTime(new Date(2026, 0, 2, 3, 4, 5).getTime()), '03:04:05');
});

test('formatExchange puts the columns first and the path last', () => {
  const line = formatExchange(
    { method: 'GET', path: '/api/users', startTime, status: 200, duration: 14, responseSize: 1234 },
    plain
  );
  assert.equal(line, `12:03:45  200  GET${' '.repeat(9)}14 ms${' '.repeat(4)}1.2 kB  /api/users`);
});

test('formatExchange marks a request that got no response', () => {
  const line = formatExchange(
    {
      method: 'POST',
      path: '/upload',
      startTime,
      duration: 5,
      responseSize: 0,
      error: 'the connection closed before the response was complete',
    },
    plain
  );
  assert.match(line, /^12:03:45 {2}--- {2}POST\s+5 ms\s+0 B {2}\/upload {2}\(no response\)$/);
});

test('the plain reporter prints the classic lines that scripts read', () => {
  const stdout = memoryStream();
  const stderr = memoryStream();
  const reporter = createReporter({ mode: 'plain', version: '1.2.3', stdout, stderr });
  assert.equal(reporter.waitsForPassword, false);

  reporter.ready({ url: 'https://abc.loca.lt', local: 'http://localhost:3000' });
  reporter.password('203.0.113.7');
  reporter.reconnected('https://abc.loca.lt');
  reporter.error('boom');

  assert.equal(
    stdout.text,
    [
      'your url is: https://abc.loca.lt',
      'tunnel password: 203.0.113.7 (visitors may be asked for it on their first visit)',
      'tunnel reconnected, your url is: https://abc.loca.lt',
      '',
    ].join('\n')
  );
  assert.equal(stderr.text, 'error: boom\n');
});

test('the pretty reporter prints a banner', () => {
  const stdout = memoryStream();
  const reporter = createReporter({
    mode: 'pretty',
    version: '1.2.3',
    stdout,
    stderr: memoryStream(),
  });
  assert.equal(reporter.waitsForPassword, true);

  reporter.ready({
    url: 'https://abc.loca.lt',
    local: 'http://localhost:3000',
    password: '203.0.113.7',
  });

  assert.match(stdout.text, /^ {2}localtunnel 1\.2\.3$/m);
  assert.match(stdout.text, /^ {2}Forwarding {2}https:\/\/abc\.loca\.lt -> http:\/\/localhost:3000$/m);
  assert.match(stdout.text, /^ {2}Password {4}203\.0\.113\.7$/m);
  assert.match(stdout.text, /Press Ctrl\+C to stop\./);
});

test('the json reporter writes one object per line', () => {
  const stdout = memoryStream();
  const stderr = memoryStream();
  const reporter = createReporter({ mode: 'json', version: '1.2.3', stdout, stderr });
  assert.equal(reporter.waitsForPassword, false);

  reporter.ready({ url: 'https://abc.loca.lt', local: 'http://localhost:3000' });
  reporter.exchange({
    id: 7,
    method: 'POST',
    path: '/hook',
    httpVersion: '1.1',
    requestHeaders: [['host', 'abc.loca.lt']],
    requestSize: 12,
    startTime,
    status: 204,
    responseSize: 0,
    duration: 3,
  });
  reporter.warn('could not reach the server');

  const entries = stdout.text.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.equal(stderr.text, '');
  assert.equal(entries.length, 3);
  for (const entry of entries) {
    assert.match(entry.time, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  }
  assert.deepEqual(
    { ...entries[0], time: undefined },
    {
      type: 'ready',
      time: undefined,
      url: 'https://abc.loca.lt',
      local: 'http://localhost:3000',
      version: '1.2.3',
    }
  );
  assert.deepEqual(entries[1], {
    type: 'request',
    time: new Date(startTime).toISOString(),
    id: 7,
    method: 'POST',
    path: '/hook',
    status: 204,
    duration: 3,
    requestSize: 12,
    responseSize: 0,
  });
  assert.equal(entries[2].type, 'warning');
  assert.equal(entries[2].message, 'could not reach the server');
});
