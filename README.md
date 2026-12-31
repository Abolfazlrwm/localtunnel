<p align="center">
  <img src=".github/logo.svg" width="88" alt="">
</p>

<h1 align="center">localtunnel</h1>

<p align="center">
  Expose your localhost to the world for easy testing and sharing.
</p>

<p align="center">
  <a href="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml"><img src="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Abolfazlrwm/localtunnel/releases"><img src="https://img.shields.io/github/v/release/Abolfazlrwm/localtunnel" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Abolfazlrwm/localtunnel" alt="MIT license"></a>
</p>

<p align="center">
  English · <a href="README.fa.md">فارسی</a>
</p>

localtunnel gives the web server on your machine a public HTTPS url. Others can try out your changes, and services such as Stripe, GitHub or a Telegram bot can reach your webhook, without you touching DNS or deploying anything.

This repository is a maintained fork of [localtunnel/localtunnel](https://github.com/localtunnel/localtunnel), whose last release (2.0.2) dates from 2021. It is a drop-in replacement with the same API and the same `lt` command. On top of that it can tunnel through a SOCKS5 or HTTP proxy, reconnects on its own after the network drops, and fixes a number of long-standing bugs; see [Changes from upstream](#changes-from-upstream).

## Quick start

You need Node.js 20 or newer.

```
$ npx --allow-git=root github:Abolfazlrwm/localtunnel --port 3000
your url is: https://wise-dolphins-sing-4f2a.loca.lt
tunnel password: 203.0.113.7 (visitors may be asked for it on their first visit)
```

Anyone with that url can now reach the server on your port 3000, until you stop `lt` with Ctrl+C.

npm 12 and later only install packages from git repositories when the `allow-git` setting permits it. `--allow-git=root` allows it for the package you name; older versions of npm accept the flag too.

## Installation

Globally, to get the `lt` command:

```
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

As a dependency of your project. The package is still called `localtunnel`, so existing `require('localtunnel')` calls keep working:

```
npm install --allow-git=root github:Abolfazlrwm/localtunnel
```

With npm 12 or later, also add `allow-git=root` to the project's `.npmrc`; otherwise later `npm install` and `npm ci` runs refuse to fetch it.

From source:

```
git clone https://github.com/Abolfazlrwm/localtunnel.git
cd localtunnel
npm install
npm link
```

## CLI usage

```
lt --port 8000
```

That's it! It connects to the tunnel server, sets up the tunnel and tells you what url to use for your testing. The url stays active for as long as `lt` runs.

You can restart your local server all you want; `lt` notices and reconnects once it is back. It also survives sleep and network drops: it retries with a growing delay and, if the server dropped the tunnel in the meantime, registers it again under the same subdomain.

More examples:

```
# ask for a fixed subdomain: https://myapp.loca.lt
lt --port 3000 --subdomain myapp

# tunnel through a local SOCKS5 proxy
lt --port 3000 --proxy socks5://127.0.0.1:10808

# dev servers that check the Host header (Vite, webpack-dev-server, Django, Rails)
lt --port 5173 --local-host localhost

# a local HTTPS server with a self-signed certificate
lt --port 8443 --local-https --allow-invalid-cert
```

### Arguments

| Argument | Description |
| --- | --- |
| `-p`, `--port` | Local port to expose. Required; `PORT` from the environment is used when it is missing |
| `-s`, `--subdomain` | Request this subdomain (default: a random name) |
| `-h`, `--host` | Upstream server providing forwarding (default: `https://loca.lt`) |
| `--proxy` | Reach the server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808` |
| `-l`, `--local-host` | Tunnel traffic to this host instead of localhost, and rewrite the `Host` header of every request to it |
| `--local-https` | Tunnel traffic to a local HTTPS server |
| `--local-cert` | Path to the certificate PEM file of the local HTTPS server |
| `--local-key` | Path to the certificate key file of the local HTTPS server |
| `--local-ca` | Path to a certificate authority file, for self-signed certificates |
| `--allow-invalid-cert` | Disable certificate checks for the local HTTPS server (ignores cert/key/ca) |
| `-o`, `--open` | Open the tunnel url in your browser |
| `--print-requests` | Print basic request info |
| `--no-print-password` | Do not print the loca.lt tunnel password |

Run `lt --help` for the full list.

### Environment variables

Every argument can also be set through an environment variable with the `LT_` prefix:

```
LT_SUBDOMAIN=myapp LT_PROXY=socks5://127.0.0.1:10808 lt --port 3000
```

`PORT` is read when no port is given, so `PORT=3000 lt` works as before. Other unprefixed variables, such as a `HOST` meant for your dev server, are ignored.

### Tunnel password

When someone opens your url in a regular browser, loca.lt first shows a reminder page that asks for a *tunnel password*. The password is the public IP address the tunnel was opened from, and `lt` prints it right after the url so you can pass it on.

Webhooks and other programs skip that page when they send a `bypass-tunnel-reminder` header (any value) or a non-browser `User-Agent`. Use `--no-print-password` if you do not want the password printed.

### Proxies and filtered networks

Some networks, for example in Iran, block the ports the tunnel server uses for its connections. `lt` then prints a url, but opening it times out. Route the tunnel through a proxy:

```
lt --port 3000 --proxy socks5://127.0.0.1:10808
```

The registration and every tunnel connection go through the proxy, and the tunnel password becomes the proxy's public IP. `socks5://user:password@host:port` and HTTP proxies (`http://host:port`, using CONNECT) work as well. A VPN in system-wide mode needs no flag at all.

## API

The localtunnel client is also usable through an API (for test integration, automation, etc).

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

TypeScript types are included; with `esModuleInterop` enabled, `import localtunnel from 'localtunnel'` works too.

#### options

- `port` (number) [required] The local port number to expose through localtunnel.
- `subdomain` (string) Request a specific subdomain on the proxy server. **Note** You may not actually receive this name depending on availability.
- `host` (string) URL for the upstream proxy server. Defaults to `https://loca.lt`.
- `proxy` (string) Reach the tunnel server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808`.
- `local_host` (string) Proxy to this hostname instead of `localhost`. This will also cause the `Host` header to be re-written to this value in proxied requests.
- `local_https` (boolean) Enable tunneling to local HTTPS server.
- `local_cert` (string) Path to certificate PEM file for local HTTPS server.
- `local_key` (string) Path to certificate key file for local HTTPS server.
- `local_ca` (string) Path to certificate authority file for self-signed certificates.
- `allow_invalid_cert` (boolean) Disable certificate checks for your local HTTPS server (ignore cert/key/ca options).

Refer to [tls.createSecureContext](https://nodejs.org/api/tls.html#tls_tls_createsecurecontext_options) for details on the certificate options.

### Tunnel

The `tunnel` instance returned to your callback emits the following events

| event   | args | description                                                                          |
| ------- | ---- | ------------------------------------------------------------------------------------ |
| request | info | fires when a request is processed by the tunnel, contains _method_ and _path_ fields |
| url     | url  | fires when the first connection is up, and again after the tunnel was registered anew |
| retry   | info | fires when the server could not be reached and the attempt will be repeated; contains _attempt_, _delay_ (ms), _error_ and _target_ |
| error   | err  | fires when an error happens on the tunnel                                            |
| close   |      | fires when the tunnel has closed                                                     |

The `tunnel` instance has the following methods

| method | args | description      |
| ------ | ---- | ---------------- |
| close  |      | close the tunnel |

## Changes from upstream

- The default server is `https://loca.lt`. The old default, `localtunnel.me`, cannot be reached from some networks, and the client then hung without saying why.
- `--proxy` routes the registration and all tunnel connections through a SOCKS5 or HTTP proxy.
- Lost connections are retried with a growing delay, and a tunnel the server dropped is registered again under the same subdomain. 2.0.2 exited with "connection refused" instead.
- Server errors are reported. An invalid subdomain used to be retried silently forever.
- `--local-host` rewrites the `Host` header of every request on a keep-alive connection. 2.0.2 only rewrote the first one and could corrupt binary request bodies.
- `--local-https` works without `--local-cert` and `--local-key` (2.0.2 crashed), and certificate errors are reported.
- The CLI prints the loca.lt tunnel password, warns when the requested subdomain is taken, closes the tunnel on Ctrl+C and no longer prints stack traces.
- Only `LT_` environment variables (plus `PORT`) are read. 2.0.2 read any variable named like an option, so a `HOST=0.0.0.0` meant for a dev server broke `lt`.
- axios and openurl were dropped. The runtime dependencies are `debug` and `yargs`, with no known vulnerabilities; 2.0.2 pulls in three packages with high-severity advisories.
- TypeScript types are included, and the tests run offline against a mock server.

[CHANGELOG.md](CHANGELOG.md) has the full list.

## Troubleshooting

**The url is printed, but opening it times out.** Your network lets `lt` register the tunnel but blocks the tunnel connections themselves. Use `--proxy` or a VPN in system-wide mode.

**Visitors are asked for a tunnel password.** That is loca.lt's anti-phishing page; see [Tunnel password](#tunnel-password).

**You got a different subdomain than you asked for.** Somebody else is using it right now. Subdomains are 4 to 63 lowercase letters or digits.

**"503 - Tunnel Unavailable" or slow responses.** The public server is shared and sometimes overloaded. `lt` keeps retrying; for something dependable, run your own [server](https://github.com/localtunnel/server) and point `--host` at it.

**Is it safe?** Anyone who has the url can reach the exposed port, so only expose development servers and stop `lt` when you are done. Visitors reach loca.lt over HTTPS, but the connection between the tunnel server and your machine is not encrypted.

## Development

```
npm install
npm test            # offline tests against a mock tunnel server and proxies
npm run lint
npm run typecheck
npm run test:live   # end-to-end through loca.lt, needs internet access
```

Set `DEBUG=localtunnel:*` to see what the client is doing. Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Other clients

Clients in other languages

_go_ [gotunnelme](https://github.com/NoahShen/gotunnelme)

_go_ [go-localtunnel](https://github.com/localtunnel/go-localtunnel)

_C#/.NET_ [localtunnel-client](https://github.com/angelobreuer/localtunnel.net)

_Rust_ [rlt](https://github.com/kaichaosun/rlt)

## Server

See [localtunnel/server](https://github.com/localtunnel/server) for details on the server that powers localtunnel.

## License

MIT, see [LICENSE](LICENSE). Originally written by Roman Shtylman and the localtunnel contributors.
