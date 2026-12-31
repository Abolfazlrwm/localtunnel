# localtunnel

[![CI](https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg)](https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml)

**English** | [فارسی](README.fa.md)

localtunnel exposes your localhost to the world for easy testing and sharing! No need to mess with DNS or deploy just to have others test out your changes.

Great for working with browser testing tools like browserling or external api callback services like twilio which require a public url for callbacks.

> This is a maintained fork of [localtunnel/localtunnel](https://github.com/localtunnel/localtunnel), whose last release (2.0.2) dates from 2021. It is a drop-in replacement with the same API and the same `lt` command. See [what is different](#differences-from-upstream-localtunnel).

## Quickstart

Requires [Node.js](https://nodejs.org) 20 or newer.

```
npx --allow-git=root github:Abolfazlrwm/localtunnel --port 8000
```

> npm 12 and newer refuse to install packages straight from GitHub unless `allow-git` permits it. `--allow-git=root` allows it only for the package you name; older npm versions accept the option as well.

## Installation

### Globally

```
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

This installs the `lt` command.

### As a dependency in your project

```
npm install --allow-git=root github:Abolfazlrwm/localtunnel
```

The package keeps the name `localtunnel`, so existing `require('localtunnel')` code keeps working. With npm 12 or newer, also put `allow-git=root` in the project's `.npmrc` so that later `npm install` and `npm ci` runs can fetch it.

### From source

```
git clone https://github.com/Abolfazlrwm/localtunnel.git
cd localtunnel
npm install
npm link
```

`npm link` makes the `lt` command available.

## CLI usage

When localtunnel is installed globally, just use the `lt` command to start the tunnel.

```
lt --port 8000
```

Thats it! It will connect to the tunnel server, setup the tunnel, and tell you what url to use for your testing. This url will remain active for the duration of your session; so feel free to share it with others for happy fun time!

You can restart your local server all you want, `lt` is smart enough to detect this and reconnect once it is back. If your computer sleeps or the network drops, `lt` keeps retrying and registers the tunnel again (asking for the same subdomain) instead of exiting.

Press `Ctrl+C` to close the tunnel.

### Tunnel password

The public server at `loca.lt` shows first-time visitors who use a normal web browser a reminder page that asks for a *tunnel password*. The password is the public IP address the tunnel was opened from, and `lt` prints it right after the url:

```
your url is: https://wild-cats-sing.loca.lt
tunnel password: 203.0.113.7 (visitors may be asked for it on their first visit)
```

Programs such as webhooks and API clients can skip the reminder page by sending a `bypass-tunnel-reminder` request header (any value) or a custom `User-Agent`. Use `--no-print-password` to hide the password.

### Using a proxy

On networks that block or filter the connections to the tunnel server, `lt` prints a url but requests to it time out. Route the tunnel through a SOCKS5 or HTTP proxy (for example the local proxy of v2rayN, Clash or a similar app):

```
lt --port 8000 --proxy socks5://127.0.0.1:10808
```

Both the registration and the tunnel connections then go through the proxy; the tunnel password becomes the proxy's public IP. `socks5://user:password@host:port` and `http://host:port` (HTTP CONNECT) work as well.

### Arguments

| Argument | Description |
| --- | --- |
| `-p`, `--port` | Local port to expose (required; the `PORT` environment variable is used when it is not given) |
| `-h`, `--host` | Upstream localtunnel server (default `https://loca.lt`) |
| `-s`, `--subdomain` | Request a named subdomain on the localtunnel server (default is random characters) |
| `-l`, `--local-host` | Proxy to this hostname instead of `localhost`; also rewrites the `Host` header of every request to it |
| `--local-https` | Tunnel traffic to a local HTTPS server |
| `--local-cert` | Path to certificate PEM file for the local HTTPS server |
| `--local-key` | Path to certificate key file for the local HTTPS server |
| `--local-ca` | Path to certificate authority file for self-signed certificates |
| `--allow-invalid-cert` | Disable certificate checks for your local HTTPS server (ignore cert/key/ca options) |
| `--proxy` | Reach the tunnel server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808` |
| `-o`, `--open` | Open the tunnel url in your browser |
| `--print-requests` | Print basic request info |
| `--no-print-password` | Do not print the loca.lt tunnel password |
| `--help`, `--version` | Show the help or the version number |

### Environment variables

Every argument can also be given as an environment variable with the `LT_` prefix:

```
LT_PORT=3000 LT_SUBDOMAIN=myapp LT_PROXY=socks5://127.0.0.1:10808 lt
```

`PORT` is also read when neither `--port` nor `LT_PORT` is set, so `PORT=3000 lt` keeps working. Other unprefixed variables such as `HOST` are ignored.

## API

The localtunnel client is also usable through an API (for test integration, automation, etc)

### localtunnel(port [,options][,callback])

Creates a new localtunnel to the specified local `port`. Will return a Promise that resolves once you have been assigned a public localtunnel url. `options` can be used to request a specific `subdomain`. A `callback` function can be passed, in which case it won't return a Promise. This exists for backwards compatibility with the old Node-style callback API. You may also pass a single options object with `port` as a property.

```js
const localtunnel = require('localtunnel');

(async () => {
  const tunnel = await localtunnel({ port: 3000 });

  // the assigned public url for your tunnel
  // i.e. https://abcdefgjhij.loca.lt
  tunnel.url;

  tunnel.on('close', () => {
    // tunnels are closed
  });
})();
```

#### options

- `port` (number) [required] The local port number to expose through localtunnel.
- `subdomain` (string) Request a specific subdomain on the proxy server. **Note** You may not actually receive this name depending on availability.
- `host` (string) URL for the upstream proxy server. Defaults to `https://loca.lt`.
- `local_host` (string) Proxy to this hostname instead of `localhost`. This will also cause the `Host` header to be re-written to this value in proxied requests.
- `local_https` (boolean) Enable tunneling to local HTTPS server.
- `local_cert` (string) Path to certificate PEM file for local HTTPS server.
- `local_key` (string) Path to certificate key file for local HTTPS server.
- `local_ca` (string) Path to certificate authority file for self-signed certificates.
- `allow_invalid_cert` (boolean) Disable certificate checks for your local HTTPS server (ignore cert/key/ca options).
- `proxy` (string) Reach the tunnel server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808`.

Refer to [tls.createSecureContext](https://nodejs.org/api/tls.html#tls_tls_createsecurecontext_options) for details on the certificate options.

### Tunnel

The `tunnel` instance returned to your callback emits the following events

| event | args | description |
| --- | --- | --- |
| request | info | fires when a request is processed by the tunnel, contains _method_ and _path_ fields |
| url | url | fires when the first connection of the tunnel is up, and again after the tunnel had to be registered anew |
| retry | info | fires when the tunnel server could not be reached and the attempt will be repeated; contains _attempt_, _delay_ (ms), _error_ and _target_ |
| error | err | fires when an error happens on the tunnel |
| close | | fires when the tunnel has closed |

The `tunnel` instance has the following methods

| method | args | description |
| --- | --- | --- |
| close | | close the tunnel |

## Differences from upstream localtunnel

- **Default server `https://loca.lt`.** The old default `https://localtunnel.me` cannot be reached from some networks; the public server itself lives at loca.lt.
- **Proxy support.** `--proxy socks5://…` or `http://…` sends the registration and all tunnel connections through a proxy, for networks that block the tunnel server's ports.
- **Clear errors instead of silent retries.** A refused subdomain, or a host that is not a localtunnel server, fails right away with the server's message. While the server cannot be reached, `lt` says so and keeps retrying with a growing delay.
- **Recovers from sleep and network loss.** Failed tunnel connections are retried instead of being lost, and a tunnel that the server dropped is registered again with the same subdomain.
- **`--local-host` works for every request.** The `Host` header is rewritten on every request of a keep-alive connection, not only the first one, and binary request bodies are no longer corrupted.
- **`--local-https` fixes.** It no longer crashes without `--local-cert`/`--local-key`, and certificate problems are reported with a hint.
- **Friendlier CLI.** Prints the loca.lt tunnel password, warns when the requested subdomain was taken, closes cleanly on `Ctrl+C`, shows errors without stack traces, and only reads `LT_` environment variables (plus `PORT`), so variables like `HOST=0.0.0.0` no longer change where it connects.
- **Maintenance.** Runtime dependencies are down to `debug` and `yargs` (axios and openurl were removed), tests run offline against a mock server with the Node.js test runner, and GitHub Actions replaces Travis CI.

See [CHANGELOG.md](CHANGELOG.md) for the details.

## Development

```
npm install
npm test           # offline tests against a mock tunnel server
npm run lint
npm run test:live  # end-to-end tests through the public loca.lt server
```

Set `DEBUG=localtunnel:*` to see what the client is doing.

## other clients

Clients in other languages

_go_ [gotunnelme](https://github.com/NoahShen/gotunnelme)

_go_ [go-localtunnel](https://github.com/localtunnel/go-localtunnel)

_C#/.NET_ [localtunnel-client](https://github.com/angelobreuer/localtunnel.net)

_Rust_ [rlt](https://github.com/kaichaosun/rlt)

## server

See [localtunnel/server](https://github.com/localtunnel/server) for details on the server that powers localtunnel.

## License

MIT. Originally written by Roman Shtylman and the localtunnel contributors; see [LICENSE](LICENSE).
