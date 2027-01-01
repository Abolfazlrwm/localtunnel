'use strict';

const { Transform } = require('stream');

const {
  HEAD_END,
  MAX_LINE_SIZE,
  parseHead,
  getHeader,
  bodyFraming,
  leadingEmptyLines,
  BodyReader,
} = require('./http');

// Sits between a tunnel connection and the local server and follows every HTTP/1.x
// request on it, including all requests of a keep-alive connection. It reports each
// request (onRequest, onBody, onRequestEnd) and rewrites the Host header when `host` is
// set. Bodies pass through byte for byte; after a protocol upgrade (WebSocket) or
// anything it cannot parse, the rest of the connection passes through unchanged.
class RequestStream extends Transform {
  constructor({ host, onRequest, onBody, onRequestEnd } = {}) {
    super();
    this.host = host;
    this.onRequest = onRequest;
    this.onBody = onBody;
    this.onRequestEnd = onRequestEnd;
    this.buffered = Buffer.alloc(0);
    this.body = null;
    this.passthrough = false;
  }

  _transform(chunk, encoding, callback) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding);
    this.buffered = this.buffered.length ? Buffer.concat([this.buffered, data]) : data;
    this._process();
    callback();
  }

  _flush(callback) {
    if (this.buffered.length) {
      this.push(this.buffered);
      this.buffered = Buffer.alloc(0);
    }
    callback();
  }

  _forward(length) {
    if (length > 0) {
      this.push(this.buffered.subarray(0, length));
      this.buffered = this.buffered.subarray(length);
    }
  }

  _process() {
    while (this.buffered.length > 0) {
      if (this.passthrough) {
        this._forward(this.buffered.length);
        return;
      }

      if (this.body) {
        const used = this.body.read(this.buffered, data => this.onBody && this.onBody(data));
        this._forward(used);
        if (this.body.invalid) {
          this.passthrough = true;
        } else if (this.body.done) {
          this.body = null;
          if (this.onRequestEnd) {
            this.onRequestEnd();
          }
        } else {
          return;
        }
        continue;
      }

      const skip = leadingEmptyLines(this.buffered);
      if (skip === -1) {
        return;
      }
      this._forward(skip);
      const headEnd = this.buffered.indexOf(HEAD_END);
      if (headEnd === -1) {
        if (this.buffered.length <= MAX_LINE_SIZE) {
          return; // wait for the rest of the head
        }
        this.passthrough = true;
        continue;
      }
      const head = this.buffered.toString('latin1', 0, headEnd);
      this.buffered = this.buffered.subarray(headEnd + HEAD_END.length);
      this._handleHead(head);
    }
  }

  _handleHead(head) {
    const { startLine, headers } = parseHead(head);
    const [method = '', path = '', version = ''] = startLine.split(' ');
    const request = { method, path, httpVersion: version.replace(/^HTTP\//, ''), headers };

    if (this.onRequest) {
      this.onRequest(request);
    }

    const lines = [startLine];
    for (const [name, value] of headers) {
      lines.push(this.host && name.toLowerCase() === 'host' ? `${name}: ${this.host}` : `${name}: ${value}`);
    }
    this.push(Buffer.from(`${lines.join('\r\n')}\r\n\r\n`, 'latin1'));

    if (getHeader(headers, 'upgrade') !== undefined || method.toUpperCase() === 'CONNECT') {
      this.passthrough = true;
    } else {
      const framing = bodyFraming(headers);
      if (framing && framing.type !== 'none') {
        this.body = new BodyReader(framing);
        return;
      }
    }
    if (this.onRequestEnd) {
      this.onRequestEnd();
    }
  }
}

module.exports = RequestStream;
