'use strict';

const qrcodegen = require('./vendor/qrcodegen');

// light margin around the code, in modules; scanners need some quiet space
const BORDER = 2;
const BLACK_ON_WHITE = '\u001b[30;107m';
const RESET = '\u001b[0m';

// The modules of a QR code for `text`, with the border: rows of booleans, true for dark.
function qrMatrix(text) {
  const code = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.LOW);
  const size = code.size + BORDER * 2;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      // getModule() is false (light) outside the code, which makes the border
      row.push(code.getModule(x - BORDER, y - BORDER));
    }
    rows.push(row);
  }
  return rows;
}

// Lines that draw a QR code for `text` in a terminal, two modules per character cell.
// With colors the code is black on white whatever the terminal theme; without, the
// light modules are drawn, which suits the usual light-on-dark terminal.
function renderQr(text, { colors = false } = {}) {
  const matrix = qrMatrix(text);
  const lines = [];
  for (let y = 0; y < matrix.length; y += 2) {
    const top = matrix[y];
    const bottom = matrix[y + 1] || top.map(() => false);
    let line = '';
    for (let x = 0; x < top.length; x++) {
      // the modules drawn with the foreground color: dark ones on white, light ones otherwise
      const upper = colors ? top[x] : !top[x];
      const lower = colors ? bottom[x] : !bottom[x] && y + 1 < matrix.length;
      line += upper && lower ? '\u2588' : upper ? '\u2580' : lower ? '\u2584' : ' ';
    }
    lines.push(colors ? `${BLACK_ON_WHITE}${line}${RESET}` : line);
  }
  return lines;
}

// An SVG image of a QR code for `text`, black on white.
function qrSvg(text) {
  const matrix = qrMatrix(text);
  const size = matrix.length;
  let path = '';
  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        path += `M${x} ${y}h1v1h-1z`;
      }
    });
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
  );
}

module.exports = { qrMatrix, renderQr, qrSvg, BORDER };
