# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 3.x | ✅ |
| 2.x and older (upstream localtunnel) | ❌ |

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Report it privately through GitHub instead: open the [Security tab](https://github.com/Abolfazlrwm/localtunnel/security) and choose **Report a vulnerability** ([direct link](https://github.com/Abolfazlrwm/localtunnel/security/advisories/new)). Describe what you found, how to reproduce it and what impact you see.

The maintainer aims to reply within 7 days. Once a fix is released, the advisory is published and you are credited, unless you prefer not to be.

## Scope

This repository contains the client: the `lt` command and the `localtunnel` library. The public server at loca.lt is run by the localtunnel project; report problems with the server to [localtunnel/server](https://github.com/localtunnel/server).

Keep in mind that a tunnel makes the exposed port reachable by anyone who knows its url, and that the connection between the tunnel server and your computer is not encrypted.
