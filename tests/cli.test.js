'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { once } = require('events');
const { test, before, after } = require('node:test');

const { MockTunnelServer, startLocalServer, stopServer, waitFor } = require('./mockServer');
const { version } = require('../package.json');

const LT = path.join(__dirname, '..', 'bin', 'lt.js');

// The current environment without the variables lt reads, so that the shell running the
// tests cannot influence them.
function cleanEnv(extra) {
  const env = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!/^(LT_.*|PORT|HOST|DEBUG|NO_COLOR|FORCE_COLOR)$/i.test(name)) {
      env[name] = value;
    }
  }
  return { ...env, ...extra };
}

// Runs lt and stops it once its output matches `until`.
function runLt(args, { env = {}, until, timeoutMs = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [LT, ...args], { env: cleanEnv(env) });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`lt did not finish in time\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', data => {
      stdout += data;
      if (until && until.test(stdout)) {
        child.kill();
      }
    });
    child.stderr.on('data', data => {
      stderr += data;
    });
    child.on('error', reject);
    child.on('close', code => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

// Starts lt in the background; waitFor() resolves once its output matches a pattern.
function startLt(args, { env = {} } = {}) {
  const child = spawn(process.execPath, [LT, ...args], { env: cleanEnv(env) });
  const output = { stdout: '', stderr: '' };
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', data => {
    output.stdout += data;
  });
  child.stderr.on('data', data => {
    output.stderr += data;
  });
  const closed = once(child, 'close');
  return {
    output,
    async waitFor(pattern, timeoutMs = 20000) {
      try {
        await waitFor(() => pattern.test(output.stdout), { timeoutMs });
      } catch {
        throw new Error(`lt never printed ${pattern}\nstdout: ${output.stdout}\nstderr: ${output.stderr}`);
      }
      return output.stdout.match(pattern);
    },
    async stop() {
      child.kill();
      await closed;
      return output;
    },
  };
}

let localServer;
let localPort;
let mock;

before(async () => {
  localServer = await startLocalServer();
  localPort = localServer.address().port;
  mock = await new MockTunnelServer().start();
});

after(async () => {
  await mock.close();
  await stopServer(localServer);
});

const URL_LINE = /your url is: \S+\n/;

test('prints the tunnel url', async () => {
  const result = await runLt(['--port', String(localPort), '--host', mock.host], {
    until: URL_LINE,
  });
  assert.match(result.stdout, /^your url is: https:\/\/mock\d+\.mock\.test$/m);
  assert.doesNotMatch(result.stdout, /tunnel password/);
  assert.equal(result.stderr, '');
});

test('reads PORT and LT_ variables but ignores HOST', async () => {
  const result = await runLt([], {
    env: {
      PORT: String(localPort),
      LT_HOST: mock.host,
      LT_SUBDOMAIN: 'fromenv',
      HOST: 'not-a-server.invalid',
    },
    until: URL_LINE,
  });
  assert.match(result.stdout, /your url is: https:\/\/fromenv\.mock\.test/);
});

test('exits with an error when no port is given', async () => {
  const result = await runLt(['--host', mock.host]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /`port` must be a number between 1 and 65535/);
});

test('exits with an error for an invalid port', async () => {
  const result = await runLt(['--port', 'abc', '--host', mock.host]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /`port` must be a number between 1 and 65535/);
});

test('exits with the server message when the subdomain is refused', async () => {
  const result = await runLt([
    '--port',
    String(localPort),
    '--host',
    mock.host,
    '--subdomain',
    'Not_Valid',
  ]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /^error: Invalid subdomain/m);
});

test('--print-requests logs each request with its status, duration and size', async () => {
  const lt = startLt(['--port', String(localPort), '--host', mock.host, '--print-requests']);
  try {
    const [, id] = await lt.waitFor(/your url is: https:\/\/(\w+)\.mock\.test\n/);
    const response = await mock.request(id, { path: '/logged?x=1' });
    assert.equal(response.status, 200);
    await lt.waitFor(/\/logged\?x=1\n/);
    assert.match(lt.output.stdout, /^\d\d:\d\d:\d\d\s+200\s+GET\s+\d+ ms\s+\d+ B\s+\/logged\?x=1$/m);
  } finally {
    await lt.stop();
  }
});

test('--json prints the url and each request as JSON lines', async () => {
  const lt = startLt(['--port', String(localPort), '--host', mock.host, '--json']);
  try {
    await lt.waitFor(/"type":"ready".*\n/);
    const ready = JSON.parse(lt.output.stdout.split('\n')[0]);
    assert.equal(ready.type, 'ready');
    assert.match(ready.url, /^https:\/\/mock\d+\.mock\.test$/);
    assert.equal(ready.local, `http://localhost:${localPort}`);
    assert.equal(ready.version, version);

    const id = new URL(ready.url).hostname.split('.')[0];
    await mock.request(id, { method: 'POST', path: '/json?y=2', body: 'hello' });
    await lt.waitFor(/"type":"request".*\n/);
    const entry = lt.output.stdout
      .trim()
      .split('\n')
      .map(line => JSON.parse(line))
      .find(item => item.type === 'request');
    assert.equal(entry.method, 'POST');
    assert.equal(entry.path, '/json?y=2');
    assert.equal(entry.status, 200);
    assert.equal(entry.requestSize, 5);
    assert.ok(entry.responseSize > 0);
    assert.equal(typeof entry.duration, 'number');
    assert.equal(lt.output.stderr, '');
  } finally {
    await lt.stop();
  }
});

test('--inspect starts the inspector and reports its address', async () => {
  const lt = startLt(['--port', String(localPort), '--host', mock.host, '--json', '--inspect', '0']);
  try {
    await lt.waitFor(/"type":"ready".*\n/);
    const ready = JSON.parse(lt.output.stdout.split('\n')[0]);
    assert.match(ready.inspector, /^http:\/\/127\.0\.0\.1:\d+$/);
    const status = await (await fetch(`${ready.inspector}/api/status`)).json();
    assert.equal(status.url, ready.url);
    assert.equal(status.local, `http://localhost:${localPort}`);
    assert.equal(status.version, version);
  } finally {
    await lt.stop();
  }
});

test('exits with an error for an invalid inspector port', async () => {
  const result = await runLt(['--port', String(localPort), '--host', mock.host, '--inspect', 'abc']);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /`inspect` must be a port number between 0 and 65535/);
});

test('--serve exposes the files of a directory', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-serve-'));
  fs.writeFileSync(path.join(dir, 'hello.txt'), 'hello from a file');
  const lt = startLt(['--serve', dir, '--host', mock.host, '--json']);
  try {
    await lt.waitFor(/"type":"ready".*\n/);
    const ready = JSON.parse(lt.output.stdout.split('\n')[0]);
    assert.equal(ready.serving, path.resolve(dir));
    assert.match(ready.local, /^http:\/\/127\.0\.0\.1:\d+$/);

    const id = new URL(ready.url).hostname.split('.')[0];
    const response = await mock.request(id, { path: '/hello.txt' });
    assert.equal(response.status, 200);
    assert.equal(response.body, 'hello from a file');
    assert.equal(response.headers['content-type'], 'text/plain; charset=utf-8');
  } finally {
    await lt.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('--serve refuses a path that is not a directory', async () => {
  const result = await runLt(['--serve', path.join(__dirname, 'no-such-dir'), '--host', mock.host]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /cannot serve .*no-such-dir: not a directory/);
});

test('--auth shows the user in the JSON output and refuses a bad value', async () => {
  const lt = startLt(['--port', String(localPort), '--host', mock.host, '--json', '--auth', 'admin:s3cret']);
  try {
    await lt.waitFor(/"type":"ready".*\n/);
    const ready = JSON.parse(lt.output.stdout.split('\n')[0]);
    assert.deepEqual(ready.auth, { type: 'basic', user: 'admin' });
    assert.doesNotMatch(lt.output.stdout, /s3cret/);
  } finally {
    await lt.stop();
  }

  const result = await runLt(['--port', String(localPort), '--host', mock.host, '--auth', 'admin']);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /`auth` must be a user name and a password separated by a colon/);
});

test('--qr prints a QR code of the url', async () => {
  const result = await runLt(['--port', String(localPort), '--host', mock.host, '--qr'], {
    until: /your url is: \S+\n(?:.*\n){15}/,
  });
  const lines = result.stdout.split('\n');
  assert.match(lines[0], /^your url is: /);
  assert.match(lines[1], /^\u2588{25,}$/);
  assert.ok(lines.slice(1, 15).every(line => /^[ \u2580\u2584\u2588]+$/.test(line)));
});

test('prints the version', async () => {
  const result = await runLt(['--version']);
  assert.equal(result.code, 0);
  assert.equal(result.stdout.trim(), version);
});
