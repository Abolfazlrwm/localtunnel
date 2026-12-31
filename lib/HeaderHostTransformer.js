'use strict';

const { Transform } = require('stream');

const CRLF = Buffer.from('\r\n');
const HEAD_END = Buffer.from('\r\n\r\n');
// stop parsing (and pass everything through unchanged) when a request head or a
// chunk-size line grows beyond this
const MAX_HEAD_SIZE = 64 * 1024;

// Rewrites the Host header of every HTTP/1.x request passing through, including all
// requests sent over one keep-alive connection. Request bodies (fixed length or chunked)
// are passed through byte for byte, and after a protocol upgrade (WebSocket) everything
// is passed through unchanged.
class HeaderHostTransformer extends Transform {
  constructor(opts = {}) {
    super(opts);
    this.host = opts.host || 'localhost';
    // head | body | chunk-size | chunk-data | trailers | passthrough
    this.state = 'head';
    this.remaining = 0;
    this.buffered = Buffer.alloc(0);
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
    this.push(this.buffered.subarray(0, length));
    this.buffered = this.buffered.subarray(length);
  }

  _process() {
    while (this.buffered.length > 0) {
      switch (this.state) {
        case 'passthrough':
          this._forward(this.buffered.length);
          break;

        case 'body':
        case 'chunk-data': {
          const length = Math.min(this.remaining, this.buffered.length);
          this._forward(length);
          this.remaining -= length;
          if (this.remaining === 0) {
            this.state = this.state === 'body' ? 'head' : 'chunk-size';
          }
          break;
        }

        case 'chunk-size':
        case 'trailers': {
          const lineEnd = this.buffered.indexOf(CRLF);
          if (lineEnd === -1) {
            if (this.buffered.length <= MAX_HEAD_SIZE) {
              return; // wait for the rest of the line
            }
            this.state = 'passthrough';
            break;
          }
          const line = this.buffered.toString('latin1', 0, lineEnd);
          this._forward(lineEnd + 2);
          if (this.state === 'trailers') {
            // an empty line ends the chunked body
            if (line === '') {
              this.state = 'head';
            }
            break;
          }
          // chunk size in hex; parseInt stops at chunk extensions (";name=value")
          const size = parseInt(line, 16);
          if (Number.isNaN(size)) {
            this.state = 'passthrough';
          } else if (size === 0) {
            this.state = 'trailers';
          } else {
            this.remaining = size + 2; // chunk data and its trailing CRLF
            this.state = 'chunk-data';
          }
          break;
        }

        default: {
          // 'head': tolerate empty lines between requests
          if (this.buffered[0] === 0x0d) {
            if (this.buffered.length < 2) {
              return;
            }
            if (this.buffered[1] === 0x0a) {
              this._forward(2);
              break;
            }
          }
          const headEnd = this.buffered.indexOf(HEAD_END);
          if (headEnd === -1) {
            if (this.buffered.length <= MAX_HEAD_SIZE) {
              return; // wait for the rest of the head
            }
            this.state = 'passthrough';
            break;
          }
          const head = this.buffered.toString('latin1', 0, headEnd + HEAD_END.length);
          this.buffered = this.buffered.subarray(headEnd + HEAD_END.length);
          this.push(Buffer.from(this._rewriteHead(head), 'latin1'));
          break;
        }
      }
    }
  }

  // Replaces the Host header and works out how the request body is framed.
  _rewriteHead(head) {
    const lines = head.split('\r\n');
    const method = lines[0].split(' ')[0].toUpperCase();
    let contentLength = 0;
    let chunked = false;
    let upgrade = false;

    for (let i = 1; i < lines.length; i++) {
      const colon = lines[i].indexOf(':');
      if (colon > 0) {
        const name = lines[i].slice(0, colon).trim().toLowerCase();
        const value = lines[i].slice(colon + 1).trim();
        if (name === 'host') {
          lines[i] = `${lines[i].slice(0, colon)}: ${this.host}`;
        } else if (name === 'content-length') {
          contentLength = parseInt(value, 10) || 0;
        } else if (name === 'transfer-encoding') {
          chunked = /(?:^|,)\s*chunked\s*$/i.test(value);
        } else if (name === 'upgrade') {
          upgrade = true;
        }
      }
    }

    if (upgrade || method === 'CONNECT') {
      this.state = 'passthrough';
    } else if (chunked) {
      this.state = 'chunk-size';
    } else if (contentLength > 0) {
      this.state = 'body';
      this.remaining = contentLength;
    } else {
      this.state = 'head';
    }
    return lines.join('\r\n');
  }
}

module.exports = HeaderHostTransformer;
