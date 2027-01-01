<p align="center">
  <img src=".github/logo.svg" width="88" alt="">
</p>

<h1 align="center">localtunnel</h1>

<p align="center">
  Expose your localhost to the world for easy testing and sharing.
</p>

<p align="center">
  <a href="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml"><img src="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/codeql.yml"><img src="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="https://github.com/Abolfazlrwm/localtunnel/releases"><img src="https://img.shields.io/github/v/release/Abolfazlrwm/localtunnel" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Abolfazlrwm/localtunnel" alt="MIT license"></a>
</p>

<p align="center">
  English · <a href="README.fa.md">فارسی</a>
</p>

localtunnel gives the web server on your machine a public HTTPS url. Others can try out your changes, and services such as Stripe, GitHub or a Telegram bot can reach your webhook, without you touching DNS or deploying anything.

This repository is a maintained fork of [localtunnel/localtunnel](https://github.com/localtunnel/localtunnel), whose last release (2.0.2) dates from 2021. It is a drop-in replacement with the same API and the same `lt` command, and adds a request inspector, a live request log, proxy support and automatic reconnection; see [Changes from upstream](#changes-from-upstream).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/screenshots/inspector-dark.png">
  <img src=".github/screenshots/inspector-light.png" alt="The request inspector showing a GitHub webhook that came through the tunnel, with its headers and JSON body">
</picture>

- A public HTTPS url for any local port, with a fixed subdomain if it is free
- Share a folder without running a web server: `lt --serve ./dist`
- A request inspector in your browser: headers and bodies of every request and response, replay, copy as cURL
- A live request log in the terminal, and JSON output for scripts
- Password protection for the url, and a QR code to open it on a phone
- Works on filtered networks by tunneling through a SOCKS5 or HTTP proxy
- Reconnects by itself after your server restarts, the computer sleeps or the network drops
- Local HTTPS servers and `Host` header rewriting for dev servers such as Vite
- A Node.js API with TypeScript types

## Quick start

You need Node.js 20 or newer.

```
$ npx --allow-git=root github:Abolfazlrwm/localtunnel --port 3000 --inspect

  localtunnel 3.2.0

  Forwarding  https://wise-dolphins-sing-4f2a.loca.lt -> http://localhost:3000
  Inspector   http://127.0.0.1:4040
  Password    203.0.113.7

  Press Ctrl+C to stop.

  14:02:11  200  GET         12 ms    1.4 kB  /
  14:02:12  200  GET          9 ms     211 B  /api/products?page=1
  14:02:19  200  POST         3 ms      17 B  /webhooks/github
```

Anyone with that url can now reach the server on your port 3000, until you stop `lt` with Ctrl+C. Each request shows up in the terminal, and in more detail in the [inspector](#inspecting-requests).

npm 12 and later only install packages from git repositories when the `allow-git` setting permits it. `--allow-git=root` allows it for the package you name; older versions of npm accept the flag too.

## Installation

The latest release, globally, to get the `lt` command:

```
npm install -g --allow-remote=root https://github.com/Abolfazlrwm/localtunnel/releases/latest/download/localtunnel.tgz
```

Or the current state of the main branch:

```
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

As a dependency of your project, pinned to a release. The package is still called `localtunnel`, so existing `require('localtunnel')` calls keep working:

```
npm install --allow-remote=root https://github.com/Abolfazlrwm/localtunnel/releases/download/v3.2.0/localtunnel-3.2.0.tgz
```

npm 12 and later refuse to install from urls and git repositories unless the `allow-remote` and `allow-git` settings permit it; `=root` permits it for the package you name. In a project, also add `allow-remote=root` to its `.npmrc`, otherwise later `npm install` and `npm ci` runs refuse to fetch it. Older versions of npm accept these settings too.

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

# watch the requests in your browser at http://127.0.0.1:4040
lt --port 3000 --inspect

# share a folder, no local server needed
lt --serve ./dist

# ask visitors for a user name and password
lt --port 3000 --auth admin:s3cret

# show a QR code of the url, to open it on a phone
lt --port 3000 --qr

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
| `-p`, `--port` | Local port to expose. Required unless `--serve` is given; `PORT` from the environment is used when it is missing |
| `-s`, `--subdomain` | Request this subdomain (default: a random name) |
| `-h`, `--host` | Upstream server providing forwarding (default: `https://loca.lt`) |
| `--serve` | Serve the files of this directory (the current one when empty) instead of a local server |
| `--auth` | Ask visitors for a user name and password, as `user:password` (HTTP Basic) |
| `-i`, `--inspect` | Start the request inspector at http://127.0.0.1:4040; `--inspect <port>` picks the port |
| `--qr` | Show a QR code of the public url under the banner |
| `--proxy` | Reach the server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808` |
| `-l`, `--local-host` | Tunnel traffic to this host instead of localhost, and rewrite the `Host` header of every request to it |
| `--local-https` | Tunnel traffic to a local HTTPS server |
| `--local-cert` | Path to the certificate PEM file of the local HTTPS server |
| `--local-key` | Path to the certificate key file of the local HTTPS server |
| `--local-ca` | Path to a certificate authority file, for self-signed certificates |
| `--allow-invalid-cert` | Disable certificate checks for the local HTTPS server (ignores cert/key/ca) |
| `-o`, `--open` | Open the tunnel url in your browser |
| `--print-requests` | Log each request. On by default in a terminal and with `--json`; `--no-print-requests` turns it off |
| `--json` | Print one JSON object per line instead of text, for scripts |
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

### Sharing a folder

`lt --serve ./dist` shares a folder without a local web server: `lt` starts a small file server on a free port of 127.0.0.1 and tunnels to it. `lt --serve` alone shares the current directory. Directories show their `index.html`, or a listing when there is none. Files are sent with their content type, with caching headers that make browsers check for changes, and with byte ranges so that video and audio can be seeked.

Dotfiles such as `.env` or `.git` are never served (`.well-known` is, for app links and similar checks), and neither is anything outside the folder, also not through symbolic links. `--port` is optional here and picks the port of the file server.

### Password protection

`lt --port 3000 --auth admin:s3cret` asks every visitor for that user name and password (HTTP Basic authentication; browsers show a login prompt). Requests without them get a `401` from `lt` itself and never reach your server; they still show up in the log and the inspector. The `Authorization` header of the requests that pass is removed, as it was meant for the tunnel, so this does not combine with an app that uses Basic or Bearer authentication itself.

Webhook senders usually accept the credentials in the url: `https://admin:s3cret@wise-dolphins-sing-4f2a.loca.lt/webhooks/github`. To keep the password out of your shell history and the process list, set it as `LT_AUTH` instead.

### QR code

`lt --port 3000 --qr` prints a QR code of the public url under the banner. Point a phone's camera at it to open your local site on the phone. The inspector shows the same code behind the button next to the url.

## Inspecting requests

Start `lt` with `--inspect` and open http://127.0.0.1:4040. Every request that comes through the tunnel shows up there as it arrives:

- method, path, status, duration and sizes, with a filter for text and status class (2xx, 4xx, ...);
- the request and response headers, query parameters and the first 64 KiB of each body. JSON is pretty-printed, form data is shown as a table, gzip, deflate and brotli bodies are decoded and binary data is shown as hex;
- **Replay** (or the R key) sends the request to your local server again, with the same method, headers and body. Handy for retrying a webhook while you fix its handler, without triggering it at the sender again;
- **Copy as cURL** gives you a curl command that sends the same request to the public url.

The inspector keeps the last 100 requests in memory. It listens on 127.0.0.1 only and answers only requests addressed to localhost, so other computers and web pages cannot read it. If port 4040 is taken it uses the next free one and prints which; `--inspect 5000` asks for a specific port. The page follows your system's light or dark setting, and the moon button switches it.

## Request log and JSON output

In a terminal, `lt` prints one line per request: time, status, method, duration, response size and path. `--no-print-requests` turns the log off. When the output is not a terminal, `lt` prints the classic `your url is: ...` line that existing scripts look for, and logs requests only with `--print-requests`.

For scripts there is `--json`: one JSON object per line for the url, the tunnel password, each request, and notes, warnings and errors. Each has a `type` and an ISO 8601 `time`.

```
$ lt --port 3000 --json
{"type":"ready","time":"2027-01-02T10:32:01.512Z","url":"https://wise-dolphins-sing-4f2a.loca.lt","local":"http://localhost:3000","version":"3.2.0"}
{"type":"password","time":"2027-01-02T10:32:01.904Z","password":"203.0.113.7"}
{"type":"request","time":"2027-01-02T10:32:07.220Z","id":1,"method":"POST","path":"/webhooks/github","status":200,"duration":3,"requestSize":297,"responseSize":17}
```

For example, `lt --port 3000 --json | jq -c 'select(.type == "request")'` prints just the requests.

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

  tunnel.on('response', exchange => {
    console.log(exchange.method, exchange.path, exchange.status, `${exchange.duration} ms`);
  });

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
- `capture_body_limit` (number) Keep up to this many bytes of each request and response body on the exchanges passed to `request` and `response` listeners. Defaults to 0.
- `auth` (string) Ask visitors for this user name and password, as `user:password` (HTTP Basic). Requests without them are answered with 401 and never reach the local server.

Refer to [tls.createSecureContext](https://nodejs.org/api/tls.html#tls_tls_createsecurecontext_options) for details on the certificate options.

### Tunnel

The `tunnel` instance returned to your callback emits the following events

| event    | args     | description                                                                          |
| -------- | -------- | ------------------------------------------------------------------------------------ |
| request  | exchange | fires when a request arrives through the tunnel                                      |
| response | exchange | fires when the response to that request is complete, or the connection closed before |
| url      | url      | fires when the first connection is up, and again after the tunnel was registered anew |
| retry    | info     | fires when the server could not be reached and the attempt will be repeated; contains _attempt_, _delay_ (ms), _error_ and _target_ |
| error    | err      | fires when an error happens on the tunnel                                            |
| close    |          | fires when the tunnel has closed                                                     |

An exchange has `id`, `method`, `path`, `httpVersion`, `requestHeaders` (name/value pairs in the order received), `requestSize` and `startTime`. By the `response` event it also has `status`, `statusText`, `responseHeaders`, `responseSize` and `duration` in milliseconds, or `error` when the connection closed before the response was complete. With `capture_body_limit`, `requestBody` and `responseBody` hold the beginning of each body as a Buffer.

The `tunnel` instance has the following methods

| method | args | description      |
| ------ | ---- | ---------------- |
| close  |      | close the tunnel |

## Changes from upstream

- The default server is `https://loca.lt`. The old default, `localtunnel.me`, cannot be reached from some networks, and the client then hung without saying why.
- A request inspector in the browser (`--inspect`) with replay and copy as cURL, a live request log in the terminal and `--json` output.
- `--serve` shares a folder, `--auth` protects the url with a password and `--qr` prints a QR code of it.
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

**The inspector is not at port 4040.** Another program, maybe a second `lt`, has that port; `lt` then takes the next free one and shows it in the banner. The inspector only listens on 127.0.0.1, so open it on the same computer.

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

QR codes are made with the [QR Code generator library](https://www.nayuki.io/page/qr-code-generator-library) by Project Nayuki (MIT License), included in `lib/vendor/`.
