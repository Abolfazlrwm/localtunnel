# 3.2.0 (2027-01-02)

### Features

- `--serve [dir]` shares a folder without a local web server: index.html or a directory listing, content types, caching headers with 304 answers and byte ranges for media. Dotfiles (except `.well-known`) and anything outside the folder, also through symbolic links, are never served. `--port` is optional with `--serve` and picks the port of the file server.
- `--auth user:password` (or `LT_AUTH`, or the `auth` option of the API) protects the tunnel with HTTP Basic authentication. Requests without the right credentials are answered with 401 by the client and never reach your server; the `Authorization` header is removed from the requests that pass.
- `--qr` prints a QR code of the public url under the banner, to open it on a phone. The inspector shows the same code behind a button next to the url.

### Maintenance

- Project Nayuki's QR Code generator library (MIT License) is included in `lib/vendor/`.
- The CLI starts the file server, the inspector and the tunnel from one `main()` function.

# 3.1.0 (2027-01-02)

### Features

- Request inspector: `lt --inspect` serves a page on http://127.0.0.1:4040 that shows every request and response as it arrives, with headers, query parameters and bodies (JSON pretty-printed, gzip, deflate and brotli decoded, binary data as hex), filters, copy as cURL and light and dark themes.
- Replay: the inspector sends a recorded request to the local server again, with one click or the R key.
- Request log: in a terminal, `lt` starts with a short banner and prints one line per request with its status, duration and size. `--print-requests` turns the log on for piped output, `--no-print-requests` turns it off.
- `--json` prints one JSON object per line (url, password, requests, notes, warnings and errors) for scripts.
- New `response` event. `request` and `response` listeners get an exchange with the headers, sizes, status and duration of the request, and with the new `capture_body_limit` option the beginning of each body.
- Releases are built by GitHub Actions with the npm package attached; `npm install -g --allow-remote=root https://github.com/Abolfazlrwm/localtunnel/releases/latest/download/localtunnel.tgz` installs the latest one.

### Changes

- `--print-requests` lines changed from `<date> <method> <path>` to `<time>  <status>  <method>  <duration>  <size>  <path>`, printed when the response is complete.
- The traffic on each tunnel connection is parsed as HTTP/1.x, so `request` events fire exactly once per request, also for keep-alive connections, pipelined requests and requests split across packets. WebSocket upgrades pass through untouched.

### Maintenance

- CodeQL scans the JavaScript code and the workflows.
- `RequestStream` replaces `HeaderHostTransformer` and also rewrites the `Host` header for `--local-host`.
- TypeScript: new `Exchange` type; `RequestInfo` remains as a deprecated alias.

# 3.0.0 (2026-12-31)

First release of the maintained fork at https://github.com/Abolfazlrwm/localtunnel.

### Breaking changes

- Requires Node.js 20 or newer.
- The default server is `https://loca.lt` instead of `https://localtunnel.me`.
- The CLI reads only `LT_`-prefixed environment variables (plus `PORT`); unprefixed variables
  such as `HOST`, `SUBDOMAIN` or `VERSION` are ignored.

### Features

- `--proxy` / `proxy` option: reach the tunnel server through a SOCKS5 or HTTP (CONNECT) proxy,
  with optional username and password.
- The CLI prints the loca.lt tunnel password (`--no-print-password` hides it), reports when the
  server cannot be reached, warns when the requested subdomain was not available, closes the
  tunnel on Ctrl+C/SIGTERM and prints errors without stack traces.
- New `retry` event; `url` is emitted again after the tunnel was registered anew.
- The `host` option accepts a bare host name such as `loca.lt`.
- Bundled TypeScript types (`localtunnel.d.ts`).

### Fixes

- A refused request, such as an invalid subdomain, is reported instead of being retried forever.
- Tunnel connections that fail are retried with a growing delay instead of being lost, and a
  tunnel that the server dropped (after sleep or network loss) is registered again with the same
  subdomain instead of ending with "connection refused".
- `--local-host` rewrites the Host header of every request on a keep-alive connection, handles
  headers split across packets and no longer corrupts binary request bodies.
- `--local-https` no longer crashes without `--local-cert`/`--local-key`; certificate errors are
  reported. Connections to `localhost` try both IPv4 and IPv6.
- `localtunnel(port, callback)` calls the callback; `close()` while the tunnel is being opened
  stops it; the options object passed in is no longer modified.
- `request` events are only emitted for actual HTTP request lines.

### Maintenance

- Replaced axios (vulnerable 0.21.4) with Node's http/https modules and openurl with a small
  built-in helper; updated debug to 4.4.3 and yargs to 17.7.3.
- Replaced the mocha tests, which needed the public server, with offline tests (node:test and a
  mock tunnel server and proxies); `npm run test:live` tests against loca.lt.
- GitHub Actions CI and Dependabot instead of Travis CI; ESLint 10 flat config; npm lockfile
  instead of yarn.lock.
- Rewritten README, a Persian README, contributing guide, code of conduct, security policy,
  and issue and pull request templates.

# 2.0.2 (2021-09-18)

- Upgrade dependencies

# 2.0.1 (2021-01-09)

- Upgrade dependencies

# 2.0.0 (2019-09-16)

- Add support for tunneling a local HTTPS server
- Add support for localtunnel server with IP-based tunnel URLs
- Node.js client API is now Promise-based, with backwards compatibility to callback
- Major refactor of entire codebase using modern ES syntax (requires Node.js v8.3.0 or above)

# 1.9.2 (2019-06-01)

- Update debug to 4.1.1
- Update axios to 0.19.0

# 1.9.1 (2018-09-08)

- Update debug to 2.6.9

# 1.9.0 (2018-04-03)

- Add _request_ event to Tunnel emitter
- Update yargs to support config via environment variables
- Add basic request logging when --print-requests argument is used

# 1.8.3 (2017-06-11)

- update request dependency
- update debug dependency
- update openurl dependency

# 1.8.2 (2016-11-17)

- fix host header transform
- update request dependency

# 1.8.1 (2016-01-20)

- fix bug w/ HostHeaderTransformer and binary data

# 1.8.0 (2015-11-04)

- pass socket errors up to top level

# 1.7.0 (2015-07-22)

- add short arg options

# 1.6.0 (2015-05-15)

- keep sockets alive after connecting
- add --open param to CLI

# 1.5.0 (2014-10-25)

- capture all errors on remote socket and restart the tunnel

# 1.4.0 (2014-08-31)

- don't emit errors for ETIMEDOUT

# 1.2.0 / 2014-04-28

- return `client` from `localtunnel` API instantiation

# 1.1.0 / 2014-02-24

- add a host header transform to change the 'Host' header in requests

# 1.0.0 / 2014-02-14

- default to localltunnel.me for host
- remove exported `connect` method (just export one function that does the same thing)
- change localtunnel signature to (port, opt, fn)

# 0.2.2 / 2014-01-09
