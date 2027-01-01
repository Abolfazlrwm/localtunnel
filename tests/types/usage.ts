// Compiled by `npm run typecheck` to check localtunnel.d.ts; never executed.
import localtunnel = require('../../localtunnel');

async function promiseApi(): Promise<void> {
  const tunnel = await localtunnel({
    port: 3000,
    subdomain: 'myapp',
    proxy: 'socks5://127.0.0.1:10808',
  });
  const url: string = tunnel.url;
  const name: string = tunnel.clientId;

  tunnel.on('request', info => {
    const method: string = info.method;
    const path: string = info.path;
    const headers: Array<[string, string]> = info.requestHeaders;
    console.log(method, path, headers.length);
  });
  tunnel.on('response', exchange => {
    const status: number | undefined = exchange.status;
    const body: Buffer | undefined = exchange.responseBody;
    console.log(exchange.id, status, exchange.duration, exchange.responseSize, body?.length, exchange.error);
  });
  tunnel.on('retry', ({ attempt, delay, error, target }) => {
    console.log(attempt.toFixed(0), delay.toFixed(0), error.message, target.toUpperCase());
  });
  tunnel.once('url', (newUrl: string) => console.log(newUrl));
  tunnel.on('error', (err: Error) => console.error(err.message));
  tunnel.on('close', () => console.log('closed'));
  tunnel.close();

  const byPort = await localtunnel(3000, {
    host: 'https://loca.lt',
    local_host: 'localhost',
    capture_body_limit: 65536,
    auth: 'admin:s3cret',
  });
  byPort.close();
  console.log(url, name);
}

function callbackApi(): void {
  const tunnel: localtunnel.Tunnel = localtunnel(3000, (err, opened) => {
    if (err) {
      console.error(err.message);
      return;
    }
    opened?.close();
  });
  tunnel.on('url', console.log);

  localtunnel({ port: 3000, local_https: true, allow_invalid_cert: true }, err => {
    if (err) {
      console.error(err.message);
    }
  });
}

function tunnelClass(): void {
  const tunnel = new localtunnel.Tunnel({ port: 3000 });
  tunnel.open(err => {
    if (err) {
      throw err;
    }
  });
  const defaultHost: string = localtunnel.Tunnel.DEFAULT_HOST;
  console.log(defaultHost);
}

function mistakes(): void {
  // @ts-expect-error the port is required
  void localtunnel({ subdomain: 'no-port' });
  // @ts-expect-error the port must be a number
  void localtunnel({ port: '3000' });
}

void promiseApi();
callbackApi();
tunnelClass();
mistakes();
