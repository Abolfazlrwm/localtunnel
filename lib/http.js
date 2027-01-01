'use strict';

// The tunnel carries raw TCP, so the HTTP/1.x messages on it are framed here instead of
// by Node's http module: enough to tell where each request and response starts and ends.

const CRLF = Buffer.from('\r\n');
const HEAD_END = Buffer.from('\r\n\r\n');
// give up on a connection (and pass the rest through unchanged) when a message head or a
// chunk-size line grows beyond this
const MAX_LINE_SIZE = 64 * 1024;

// Splits a message head, without its final empty line, into start line and headers.
function parseHead(head) {
  const lines = head.split('\r\n');
  const startLine = lines.shift() || '';
  const headers = [];
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon > 0) {
      headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
    }
  }
  return { startLine, headers };
}

function getHeader(headers, name) {
  const wanted = name.toLowerCase();
  const header = headers.find(([key]) => key.toLowerCase() === wanted);
  return header ? header[1] : undefined;
}

// How the body of a message with these headers is delimited, or null when the headers
// do not say (no body for a request, read until close for a response).
function bodyFraming(headers) {
  const transferEncoding = getHeader(headers, 'transfer-encoding');
  if (transferEncoding !== undefined && /(?:^|,)\s*chunked\s*$/i.test(transferEncoding)) {
    return { type: 'chunked' };
  }
  const contentLength = getHeader(headers, 'content-length');
  if (contentLength === undefined) {
    return null;
  }
  const length = Number.parseInt(contentLength, 10);
  return length > 0 ? { type: 'length', length } : { type: 'none' };
}

// Number of bytes of empty lines at the start of `buffer`; they may separate messages.
// Returns -1 when the buffer ends in the middle of one.
function leadingEmptyLines(buffer) {
  let offset = 0;
  while (offset < buffer.length && buffer[offset] === 0x0d) {
    if (offset + 1 >= buffer.length) {
      return -1;
    }
    if (buffer[offset + 1] !== 0x0a) {
      break;
    }
    offset += 2;
  }
  return offset;
}

// Reads one message body: a fixed length, chunked, or everything until the connection
// closes. read() tells how many bytes of the buffer belong to the body and hands the body
// data (without chunk framing) to onData.
class BodyReader {
  constructor({ type, length = 0 }) {
    this.type = type;
    this.remaining = length;
    this.state = 'size'; // chunked: size | data | data-end | trailers
    this.done = type === 'none';
    this.invalid = false;
  }

  read(buffer, onData) {
    let offset = 0;
    while (!this.done && !this.invalid && offset < buffer.length) {
      if (this.type === 'close') {
        onData(buffer.subarray(offset));
        return buffer.length;
      }

      if (this.type === 'length' || this.state === 'data') {
        const length = Math.min(this.remaining, buffer.length - offset);
        onData(buffer.subarray(offset, offset + length));
        offset += length;
        this.remaining -= length;
        if (this.remaining === 0) {
          if (this.type === 'length') {
            this.done = true;
          } else {
            this.state = 'data-end';
          }
        }
        continue;
      }

      // chunked framing, one line at a time
      const lineEnd = buffer.indexOf(CRLF, offset);
      if (lineEnd === -1) {
        this.invalid = buffer.length - offset > MAX_LINE_SIZE;
        break;
      }
      const line = buffer.toString('latin1', offset, lineEnd);
      offset = lineEnd + CRLF.length;
      if (this.state === 'size') {
        // parseInt stops at chunk extensions (";name=value")
        const size = Number.parseInt(line, 16);
        if (Number.isNaN(size)) {
          this.invalid = true;
        } else if (size === 0) {
          this.state = 'trailers';
        } else {
          this.remaining = size;
          this.state = 'data';
        }
      } else if (this.state === 'data-end') {
        this.invalid = line !== '';
        this.state = 'size';
      } else if (line === '') {
        this.done = true;
      }
    }
    return offset;
  }
}

// Follows the responses of the local server on one connection to tell the status,
// headers, body and end of each. Responses come in the order of the requests, whose
// methods are announced with expect().
class ResponseParser {
  constructor({ onResponse, onBody, onResponseEnd } = {}) {
    this.onResponse = onResponse;
    this.onBody = onBody;
    this.onResponseEnd = onResponseEnd;
    this.methods = [];
    this.buffered = Buffer.alloc(0);
    this.body = null;
    this.passthrough = false;
  }

  expect(method) {
    this.methods.push(String(method).toUpperCase());
  }

  push(chunk) {
    if (this.passthrough) {
      return;
    }
    this.buffered = this.buffered.length ? Buffer.concat([this.buffered, chunk]) : chunk;

    while (this.buffered.length > 0 && !this.passthrough) {
      if (this.body) {
        const used = this.body.read(this.buffered, data => this.onBody && this.onBody(data));
        this.buffered = this.buffered.subarray(used);
        if (this.body.invalid) {
          this.passthrough = true;
        } else if (this.body.done) {
          this._finish();
        } else {
          return;
        }
        continue;
      }

      const skip = leadingEmptyLines(this.buffered);
      if (skip === -1) {
        return;
      }
      this.buffered = this.buffered.subarray(skip);
      const headEnd = this.buffered.indexOf(HEAD_END);
      if (headEnd === -1) {
        this.passthrough = this.buffered.length > MAX_LINE_SIZE;
        return;
      }
      const head = this.buffered.toString('latin1', 0, headEnd);
      this.buffered = this.buffered.subarray(headEnd + HEAD_END.length);
      this._handleHead(head);
    }
  }

  // The connection ended: a response delimited by the end of the connection is complete.
  end() {
    if (this.body && this.body.type === 'close') {
      this._finish();
    }
  }

  _handleHead(head) {
    const { startLine, headers } = parseHead(head);
    const match = /^HTTP\/(\d(?:\.\d)?) (\d{3})(?: (.*))?$/.exec(startLine);
    if (!match) {
      this.passthrough = true;
      return;
    }
    const status = Number(match[2]);
    // informational responses (100 Continue, 103 Early Hints) precede the real one
    if (status >= 100 && status < 200 && status !== 101) {
      return;
    }

    const method = this.methods.shift();
    if (this.onResponse) {
      this.onResponse({ status, statusText: match[3] || '', httpVersion: match[1], headers });
    }

    if (status === 101 || (method === 'CONNECT' && status >= 200 && status < 300)) {
      // the connection now carries another protocol (e.g. WebSocket)
      this.passthrough = true;
      this._finish();
      return;
    }

    const framing =
      method === 'HEAD' || status === 204 || status === 304
        ? { type: 'none' }
        : bodyFraming(headers) || { type: 'close' };
    if (framing.type === 'none') {
      this._finish();
      return;
    }
    this.body = new BodyReader(framing);
  }

  _finish() {
    this.body = null;
    if (this.onResponseEnd) {
      this.onResponseEnd();
    }
  }
}

module.exports = {
  CRLF,
  HEAD_END,
  MAX_LINE_SIZE,
  parseHead,
  getHeader,
  bodyFraming,
  leadingEmptyLines,
  BodyReader,
  ResponseParser,
};
