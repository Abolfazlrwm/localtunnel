<div align="center">

<img src=".github/assets/banner.svg" alt="localtunnel: expose localhost to the world in one command" width="100%">

<br>

[![CI](https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg)](https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Abolfazlrwm/localtunnel?color=22d3ee&label=release)](https://github.com/Abolfazlrwm/localtunnel/releases)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20deps-2-22d3ee)](package.json)
[![Types included](https://img.shields.io/badge/types-included-3178c6?logo=typescript&logoColor=white)](localtunnel.d.ts)
[![License: MIT](https://img.shields.io/badge/license-MIT-a78bfa)](LICENSE)

### Share your localhost with the world in one command.

No sign-up, no config, free. A maintained, drop-in fork of [localtunnel](https://github.com/localtunnel/localtunnel)<br>
with **proxy support**, **automatic reconnection**, clear errors and a friendlier CLI.

[**Quick start**](#-quick-start) ·
[Why this fork](#-why-this-fork) ·
[Usage](#-usage) ·
[API](#-api) ·
[FAQ](#-faq) ·
[فارسی](README.fa.md)

</div>

## 🚀 Quick start

```bash
npx --allow-git=root github:Abolfazlrwm/localtunnel --port 3000
```

<p align="center">
  <img src=".github/assets/demo.svg" alt="lt prints a public https url and the tunnel password" width="820">
</p>

Share the printed `https://….loca.lt` url and anyone can reach the app running on your port 3000, until you press <kbd>Ctrl</kbd>+<kbd>C</kbd>.

> [!NOTE]
> npm 12 and newer only install packages straight from GitHub when `allow-git` permits it. `--allow-git=root` allows it just for the package you name, and older npm versions accept the flag as well.

## ✨ Why this fork

The original client has not had a release since 2021. This fork keeps its API and the `lt` command, and fixes what gets in the way today:

| | localtunnel 2.0.2 | **this fork** |
| --- | --- | --- |
| Default server | `localtunnel.me`, unreachable on some networks | `loca.lt` |
| SOCKS5 / HTTP proxy | ❌ | ✅ `--proxy` |
| After sleep or a network drop | exits with *connection refused* | reconnects and keeps the subdomain |
| Invalid subdomain | retries forever, silently | clear error right away |
| Tunnel server unreachable | hangs without a word | says so and retries with backoff |
| `--local-host` on keep-alive connections | rewrites only the first request | rewrites every request |
| `--local-https` without certificate files | crashes | works |
| loca.lt tunnel password | look it up yourself | printed for you |
| `HOST=0.0.0.0` in your environment | hijacks the server address | ignored, only `LT_*` variables count |
| `npm audit` | 3 high-severity packages (axios, follow-redirects, ansi-regex) | 0 vulnerabilities |
| Runtime dependencies | 4 | 2 |
| TypeScript types | separate `@types` package | bundled |
| Tests | needed the public server | offline suite, CI on Linux and Windows with Node.js 20 to 26 |

## 📦 Installation

Requires [Node.js](https://nodejs.org) 20 or newer.

**Global install**, for the `lt` command:

```bash
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

**As a dependency.** The package is still called `localtunnel`, so `require('localtunnel')` keeps working:

```bash
npm install --allow-git=root github:Abolfazlrwm/localtunnel
```

With npm 12 or newer, also put `allow-git=root` in the project's `.npmrc` so that later `npm install` and `npm ci` runs can fetch it.

**From source:**

```bash
git clone https://github.com/Abolfazlrwm/localtunnel.git
cd localtunnel
npm install
npm link   # makes the lt command available
```

## 🛠 Usage

```bash
# expose port 3000
lt --port 3000

# ask for a fixed subdomain: https://myapp.loca.lt
lt --port 3000 --subdomain myapp

# go through a local SOCKS5 proxy (v2rayN, Clash, ...)
lt --port 3000 --proxy socks5://127.0.0.1:10808

# dev servers that check the Host header (Vite, webpack, Django, Rails, ...)
lt --port 5173 --local-host localhost

# a local HTTPS server with a self-signed certificate
lt --port 8443 --local-https --allow-invalid-cert

# open the url in your browser and log every request
lt --port 3000 --open --print-requests
```

`lt` survives restarts of your local server and of your network: it waits for your server to come back, retries the tunnel server with a growing delay, and registers the tunnel again with the same subdomain when the server has dropped it.

### Tunnel password

The public server at loca.lt shows people who open your url in a normal web browser a one-time reminder page that asks for a *tunnel password*: the public IP address the tunnel was opened from. `lt` prints it right after the url (see the demo above), so you can pass it on.

Webhooks and other programs never see that page when they send a `bypass-tunnel-reminder` header (any value) or a non-browser `User-Agent`. Use `--no-print-password` to hide the password.

### Behind a proxy or a filtered network

Some networks block the tunnel server's ports, for example in Iran. Then `lt` prints a url, but opening it times out. Route the tunnel through a proxy:

```bash
lt --port 3000 --proxy socks5://127.0.0.1:10808
```

The registration and every tunnel connection then go through the proxy, and the tunnel password becomes the proxy's public IP. `socks5://user:password@host:port` and HTTP proxies (`http://host:port`, using CONNECT) work too. A VPN in system-wide (TUN) mode needs no flag at all.

### Options

| Option | Description |
| --- | --- |
| `-p`, `--port` | Local port to expose (required; the `PORT` environment variable is used when it is not given) |
| `-s`, `--subdomain` | Request a named subdomain (default: random words) |
| `-h`, `--host` | Upstream localtunnel server (default: `https://loca.lt`) |
| `--proxy` | Reach the tunnel server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808` |
| `-l`, `--local-host` | Proxy to this hostname instead of `localhost`, and rewrite the `Host` header of every request to it |
| `--local-https` | Tunnel traffic to a local HTTPS server |
| `--local-cert` | Path to the certificate PEM file of the local HTTPS server |
| `--local-key` | Path to the certificate key file of the local HTTPS server |
| `--local-ca` | Path to a certificate authority file, for self-signed certificates |
| `--allow-invalid-cert` | Skip the certificate checks of your local HTTPS server (ignores cert/key/ca) |
| `-o`, `--open` | Open the tunnel url in your browser |
| `--print-requests` | Print basic info about every request |
| `--no-print-password` | Do not print the loca.lt tunnel password |
| `--help`, `--version` | Show the help or the version |

### Environment variables

Every option can also come from an `LT_` environment variable:

```bash
LT_PORT=3000 LT_SUBDOMAIN=myapp LT_PROXY=socks5://127.0.0.1:10808 lt
```

`PORT` is read when no port is given, so `PORT=3000 lt` works as before. Unprefixed variables such as `HOST` are ignored.

## 🧩 API

```js
const localtunnel = require('localtunnel');

(async () => {
  const tunnel = await localtunnel({ port: 3000, subdomain: 'myapp' });
  console.log(tunnel.url); // https://myapp.loca.lt

  tunnel.on('request', ({ method, path }) => console.log(method, path));
  tunnel.on('error', err => console.error(err.message));
  tunnel.on('close', () => console.log('tunnel closed'));

  // later: tunnel.close();
})();
```

TypeScript types are included; with `esModuleInterop` use `import localtunnel from 'localtunnel'`.

### `localtunnel(port [, options] [, callback])`

Creates a new localtunnel to the specified local `port`. Returns a Promise that resolves once you have been assigned a public url. Pass a `callback` instead to use the Node-style callback API. You may also pass a single options object with `port` as a property.

#### Options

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

#### Events

| Event | Arguments | Description |
| --- | --- | --- |
| `request` | `info` | A request went through the tunnel; `info` has `method` and `path` |
| `url` | `url` | The first connection is up, and again after the tunnel was registered anew |
| `retry` | `info` | The tunnel server could not be reached and the attempt will be repeated; `info` has `attempt`, `delay` (ms), `error` and `target` |
| `error` | `err` | An error that stops the tunnel from working |
| `close` | | The tunnel was closed |

#### Methods

| Method | Description |
| --- | --- |
| `close()` | Closes the tunnel and all of its connections |

## 💡 Use cases

- **Webhooks on your laptop:** Stripe, GitHub, Telegram bots, payment gateways and any service that needs a public callback url.
- **Testing on real devices:** open your dev server on a phone or a tablet without any network setup.
- **Sharing work in progress:** send a link to a client or a teammate without deploying.
- **Automated tests:** open a tunnel from a script or a test suite through the API and point external services at it.

## ❓ FAQ

<details>
<summary><b>The url is printed, but opening it times out.</b></summary>
<br>

Your network lets `lt` reach the server's API but blocks the tunnel connections themselves. Use `--proxy` (see [Behind a proxy or a filtered network](#behind-a-proxy-or-a-filtered-network)) or a VPN in system-wide mode.

</details>

<details>
<summary><b>Visitors see a page that asks for a "tunnel password".</b></summary>
<br>

That is loca.lt's anti-phishing reminder. Give visitors the password `lt` printed, or let programs send the `bypass-tunnel-reminder` header. See [Tunnel password](#tunnel-password).

</details>

<details>
<summary><b>I asked for a subdomain but got another one.</b></summary>
<br>

Someone else is using it right now, and `lt` tells you so. Subdomains are 4 to 63 lowercase letters or digits.

</details>

<details>
<summary><b>I get "503 - Tunnel Unavailable", or the tunnel is slow.</b></summary>
<br>

The public server is shared by many people and is sometimes overloaded. `lt` keeps retrying; for something dependable, run your own server.

</details>

<details>
<summary><b>Can I use my own server?</b></summary>
<br>

Yes. Run [localtunnel/server](https://github.com/localtunnel/server) on a machine with a public IP address and a wildcard domain, then use `lt --port 3000 --host https://tunnel.example.com`.

</details>

<details>
<summary><b>Is it safe?</b></summary>
<br>

Anyone who has the url can reach whatever runs on the exposed port, so expose development servers only and close the tunnel when you are done. Visitors reach loca.lt over HTTPS, but the connection between the tunnel server and your computer is not encrypted. The public server is run by the localtunnel project, not by this repository.

</details>

## 🔗 Related projects

- [localtunnel/server](https://github.com/localtunnel/server): the server behind loca.lt, for self-hosting
- Clients in other languages: [go-localtunnel](https://github.com/localtunnel/go-localtunnel) and [gotunnelme](https://github.com/NoahShen/gotunnelme) (Go), [localtunnel.net](https://github.com/angelobreuer/localtunnel.net) (C#/.NET), [rlt](https://github.com/kaichaosun/rlt) (Rust)

## 🤝 Contributing

Bug reports, ideas and pull requests are welcome! Start with [CONTRIBUTING.md](CONTRIBUTING.md); `npm test` runs the whole suite offline in a few seconds. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security problems privately as described in [SECURITY.md](SECURITY.md).

## 📄 License

[MIT](LICENSE). Based on [localtunnel](https://github.com/localtunnel/localtunnel) by Roman Shtylman and contributors.

<div align="center">
<br>

**If `lt` saves you time, give the repo a ⭐, it helps others find it.**

</div>
