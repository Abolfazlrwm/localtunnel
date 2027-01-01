'use strict';

const zlib = require('zlib');

const { getHeader } = require('../http');

// compressed bodies that grow beyond this when decoded are shown as they are
const MAX_DECODED_SIZE = 1024 * 1024;
// media types shown as text: text/* and these subtypes (also as a suffix, as in +json)
const TEXT_SUBTYPE = /json|xml|javascript|ecmascript|x-www-form-urlencoded|graphql|yaml|csv|form-data/i;

function isTextType(contentType) {
  return contentType.toLowerCase().startsWith('text/') || TEXT_SUBTYPE.test(contentType);
}

// Undoes a Content-Encoding. A body that was cut off is decoded as far as it goes.
// Returns null when the encoding is unknown or the data cannot be decoded.
function decompress(data, encoding, partial) {
  const options = { maxOutputLength: MAX_DECODED_SIZE };
  try {
    switch (encoding) {
      case 'gzip':
      case 'x-gzip':
        return zlib.gunzipSync(data, partial ? { ...options, finishFlush: zlib.constants.Z_SYNC_FLUSH } : options);
      case 'deflate': {
        const deflateOptions = partial ? { ...options, finishFlush: zlib.constants.Z_SYNC_FLUSH } : options;
        try {
          return zlib.inflateSync(data, deflateOptions);
        } catch {
          // some servers send deflate data without the zlib header
          return zlib.inflateRawSync(data, deflateOptions);
        }
      }
      case 'br':
        return zlib.brotliDecompressSync(
          data,
          partial ? { ...options, finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH } : options
        );
      case 'zstd':
        // zstd support arrived in Node.js 23.8
        return typeof zlib.zstdDecompressSync === 'function' ? zlib.zstdDecompressSync(data, options) : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

// Control characters other than tab, line feed, form feed and carriage return.
function looksBinary(data) {
  return data.some(byte => byte < 9 || (byte > 13 && byte < 32) || byte === 127);
}

// The text of a body in the charset its Content-Type names (UTF-8 by default), or null
// when it is not valid text in that charset.
function decodeText(data, contentType, partial) {
  const charset = /;\s*charset="?([\w.:-]+)"?/i.exec(contentType);
  let decoder;
  try {
    decoder = new TextDecoder(charset ? charset[1] : 'utf-8', { fatal: true });
  } catch {
    decoder = new TextDecoder('utf-8', { fatal: true });
  }
  try {
    // a body that was cut off may end in the middle of a character
    return decoder.decode(data, { stream: partial });
  } catch {
    return null;
  }
}

// What the inspector shows of a request or response body: its size, how much of it was
// kept, and the kept part as text (decompressed when possible) or base64.
function describeBody(captured, size, headers = []) {
  if (!size) {
    return null;
  }
  const kept = captured || Buffer.alloc(0);
  const partial = kept.length < size;
  const contentType = getHeader(headers, 'content-type') || '';
  const contentEncoding = (getHeader(headers, 'content-encoding') || '').trim().toLowerCase();
  const body = { size, captured: kept.length, truncated: partial, contentType };

  let data = kept;
  if (contentEncoding && contentEncoding !== 'identity') {
    body.contentEncoding = contentEncoding;
    const decoded = decompress(kept, contentEncoding, partial);
    body.decoded = decoded !== null;
    if (decoded) {
      data = decoded;
    }
  }

  const compressed = body.contentEncoding && !body.decoded;
  const textual = !compressed && (isTextType(contentType) || (!contentType && !looksBinary(data)));
  const text = textual ? decodeText(data, contentType, partial) : null;
  if (text !== null) {
    body.text = text;
  } else {
    body.base64 = data.toString('base64');
  }
  return body;
}

module.exports = { describeBody, decompress, MAX_DECODED_SIZE };
