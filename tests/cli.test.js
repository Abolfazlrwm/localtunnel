'use strict';

const assert = require('assert/strict');
const path = require('path');
const { spawn } = require('child_process');
const { test, before, after } = require('node:test');

const { MockTunnelServer, startLocalServer, stopServer } = require('./mockServer');
const { version } = require('../package.json');

const LT = path.join(__dirname, '..', 'bin', 'lt.js');

// The current environment without the variables lt reads, so that the shell running the
// tests cannot influence them.
function cleanEnv(extra) {
  const env = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!/^(LT_.*|PORT|HOST|DEBUG)$/i.test(name)) {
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

test('prints the version', async () => {
  const result = await runLt(['--version']);
  assert.equal(result.code, 0);
  assert.equal(result.stdout.trim(), version);
});
