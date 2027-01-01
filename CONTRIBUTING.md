# Contributing

Thanks for helping to make localtunnel better! Bug reports, ideas, documentation fixes and code are all welcome.

## Reporting bugs and asking for features

- Search the [issues](https://github.com/Abolfazlrwm/localtunnel/issues) first; maybe it is already known.
- Use the issue templates. For a bug, include the command you ran, your Node.js version and operating system, and the output with debug logs: `DEBUG=localtunnel:* lt --port 3000` (PowerShell: `$env:DEBUG = "localtunnel:*"`). Remove anything private first.
- Problems with the public server itself, such as loca.lt being down, belong to [localtunnel/server](https://github.com/localtunnel/server/issues).
- Security problems: follow [SECURITY.md](SECURITY.md) and do not open a public issue.

## Development setup

You need Node.js 20 or newer and git.

```bash
git clone https://github.com/<your-name>/localtunnel.git
cd localtunnel
npm install
npm test            # offline tests against a mock tunnel server and mock proxies
npm run lint        # ESLint
npm run typecheck   # checks localtunnel.d.ts
npm run test:live   # optional: end-to-end through the public loca.lt server
```

Run your working copy with `node bin/lt.js --port 3000`, or run `npm link` to get it as `lt`.

## Project layout

| Path | Contents |
| --- | --- |
| `bin/lt.js` | the `lt` command line |
| `localtunnel.js` | library entry point, `localtunnel()` |
| `localtunnel.d.ts` | TypeScript types |
| `lib/Tunnel.js` | registration with the server, retries and re-registration |
| `lib/TunnelCluster.js` | the TCP connections between the tunnel server and your local server |
| `lib/RequestStream.js`, `lib/http.js` | follow the requests and responses on each connection, and rewrite the `Host` header for `--local-host` |
| `lib/exchange.js` | the request/response records passed to `request` and `response` listeners |
| `lib/reporter.js`, `lib/terminal.js` | what the CLI prints: the banner, the request log and `--json` output |
| `lib/inspector/` | the web inspector (`--inspect`): recent exchanges, the HTTP API and the single-file page `ui.html` |
| `lib/staticServer.js` | the file server behind `--serve` |
| `lib/auth.js` | HTTP Basic authentication for `--auth` |
| `lib/qr.js`, `lib/vendor/qrcodegen.js` | QR codes for `--qr` and the inspector, drawn with [Project Nayuki's generator](https://www.nayuki.io/page/qr-code-generator-library) (vendored, not linted) |
| `lib/proxy.js`, `lib/request.js` | SOCKS5 and HTTP CONNECT proxies, and the HTTP client |
| `lib/host.js`, `lib/tunnelPassword.js`, `lib/openUrl.js` | small helpers |
| `tests/` | `node:test` suites; `mockServer.js` and `mockProxy.js` stand in for the real servers |
| `scripts/release-notes.js` | the release notes of a version, taken from `CHANGELOG.md` |

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep each pull request to one fix or feature.
3. Add or update tests. A bug fix comes with a test that fails without it; `tests/mockServer.js` can simulate most server behaviour, including dropped tunnels and refused connections.
4. Keep runtime dependencies to a minimum and prefer Node.js built-ins.
5. Follow the existing style (`.prettierrc.json`, `.editorconfig`) and make sure `npm test`, `npm run lint` and `npm run typecheck` pass.
6. Update `README.md` (and `README.fa.md` if you can) for user-facing changes, and add a line to `CHANGELOG.md`.

CI runs the tests on Linux and Windows with Node.js 20, 22, 24 and 26; CodeQL scans the code and the workflows.

## Releasing (maintainers)

1. Run `npm version <major|minor|patch> --no-git-tag-version` and move the changelog entries under a new `# X.Y.Z (date)` heading.
2. Commit, push to `main` and wait for CI to pass.
3. Tag the commit and push the tag: `git tag -a vX.Y.Z -m "vX.Y.Z"` and `git push origin vX.Y.Z`.

The [release workflow](.github/workflows/release.yml) then tests the tagged commit, checks the tag against `package.json` and publishes the GitHub release with the notes from `CHANGELOG.md` (see `scripts/release-notes.js`) and the packed package attached.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE) and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
