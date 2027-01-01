// Type definitions for localtunnel
// Project: https://github.com/Abolfazlrwm/localtunnel

/// <reference types="node" />

import { EventEmitter } from 'events';

declare namespace localtunnel {
  /** Options of a tunnel. */
  interface TunnelOptions {
    /** Local port to expose. */
    port?: number;
    /** Request this subdomain. You may get another one if it is taken. */
    subdomain?: string;
    /** Upstream localtunnel server. Defaults to `https://loca.lt`. */
    host?: string;
    /** Proxy to this hostname instead of `localhost`; also rewrites the `Host` header of every request. */
    local_host?: string;
    /** Tunnel traffic to a local HTTPS server. */
    local_https?: boolean;
    /** Path to the certificate PEM file of the local HTTPS server. */
    local_cert?: string;
    /** Path to the certificate key file of the local HTTPS server. */
    local_key?: string;
    /** Path to a certificate authority file, for self-signed certificates. */
    local_ca?: string;
    /** Skip the certificate checks of the local HTTPS server (ignores the cert/key/ca options). */
    allow_invalid_cert?: boolean;
    /** Reach the tunnel server through a SOCKS5 or HTTP proxy, e.g. `socks5://127.0.0.1:10808`. */
    proxy?: string;
    /** Keep up to this many bytes of each request and response body on the exchange. Default 0. */
    capture_body_limit?: number;
    /**
     * Ask visitors for this user name and password, as `user:password` (HTTP Basic).
     * Requests without them are answered with 401 and never reach the local server.
     */
    auth?: string;
  }

  /** Tunnel options that include the port. */
  interface TunnelConfig extends TunnelOptions {
    port: number;
  }

  /**
   * A request that went through the tunnel and, once complete, its response. The same
   * object is passed to `request` listeners and later to `response` listeners.
   */
  interface Exchange {
    /** Unique within the process. */
    id: number;
    method: string;
    path: string;
    httpVersion: string;
    /** Header name/value pairs in the order they were received. */
    requestHeaders: Array<[string, string]>;
    /** Size of the request body in bytes. */
    requestSize: number;
    /** The first `capture_body_limit` bytes of the request body. */
    requestBody?: Buffer;
    /** When the request arrived, in milliseconds since the epoch. */
    startTime: number;
    status?: number;
    statusText?: string;
    responseHeaders?: Array<[string, string]>;
    /** Size of the response body in bytes. */
    responseSize: number;
    /** The first `capture_body_limit` bytes of the response body. */
    responseBody?: Buffer;
    /** Milliseconds from the request to the end of the response. */
    duration?: number;
    /** Set when the exchange ended without a complete response. */
    error?: string;
  }

  /** @deprecated Use `Exchange`. */
  type RequestInfo = Exchange;

  /** Passed to `retry` listeners when the tunnel server could not be reached. */
  interface RetryInfo {
    /** Number of the failed attempt, counting from 1. */
    attempt: number;
    /** Milliseconds until the next attempt. */
    delay: number;
    /** Why the attempt failed. */
    error: Error;
    /** What could not be reached: the server url, or host:port of a tunnel connection. */
    target: string;
  }

  type OpenCallback = (err: Error | null, tunnel?: Tunnel) => void;

  class Tunnel extends EventEmitter {
    /** The public server used when no `host` is given: `https://loca.lt`. */
    static readonly DEFAULT_HOST: string;

    constructor(options: TunnelConfig);

    /** The options of this tunnel, with `host` filled in. */
    opts: TunnelOptions;
    /** Public url of the tunnel; set once the tunnel is open. */
    url: string;
    /** The name (subdomain) the server assigned; set once the tunnel is open. */
    clientId: string;
    /** Url of a cached copy, only from servers that support caching. */
    cachedUrl?: string;
    /** True once `close()` was called. */
    closed: boolean;

    /** Registers the tunnel with the server and opens its connections. */
    open(callback: (err?: Error) => void): void;
    /** Closes the tunnel and all of its connections. */
    close(): void;

    on(event: 'request', listener: (exchange: Exchange) => void): this;
    on(event: 'response', listener: (exchange: Exchange) => void): this;
    on(event: 'url', listener: (url: string) => void): this;
    on(event: 'retry', listener: (info: RetryInfo) => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    on(event: 'close', listener: () => void): this;
    on(event: string | symbol, listener: (...args: any[]) => void): this;

    once(event: 'request', listener: (exchange: Exchange) => void): this;
    once(event: 'response', listener: (exchange: Exchange) => void): this;
    once(event: 'url', listener: (url: string) => void): this;
    once(event: 'retry', listener: (info: RetryInfo) => void): this;
    once(event: 'error', listener: (err: Error) => void): this;
    once(event: 'close', listener: () => void): this;
    once(event: string | symbol, listener: (...args: any[]) => void): this;
  }
}

/** Opens a tunnel to `options.port` and resolves once a public url has been assigned. */
declare function localtunnel(options: localtunnel.TunnelConfig): Promise<localtunnel.Tunnel>;
/** Opens a tunnel to `options.port`; `callback` receives the open tunnel. */
declare function localtunnel(
  options: localtunnel.TunnelConfig,
  callback: localtunnel.OpenCallback
): localtunnel.Tunnel;
/** Opens a tunnel to `port` and resolves once a public url has been assigned. */
declare function localtunnel(
  port: number,
  options?: localtunnel.TunnelOptions
): Promise<localtunnel.Tunnel>;
/** Opens a tunnel to `port`; `callback` receives the open tunnel. */
declare function localtunnel(port: number, callback: localtunnel.OpenCallback): localtunnel.Tunnel;
/** Opens a tunnel to `port`; `callback` receives the open tunnel. */
declare function localtunnel(
  port: number,
  options: localtunnel.TunnelOptions,
  callback: localtunnel.OpenCallback
): localtunnel.Tunnel;

export = localtunnel;
