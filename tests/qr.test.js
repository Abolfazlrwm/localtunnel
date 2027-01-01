'use strict';

const assert = require('assert/strict');
const { test } = require('node:test');

const { qrMatrix, renderQr, qrSvg, BORDER } = require('../lib/qr');

// encodes as a version 2 code: 25 by 25 modules
const TEXT = 'https://example.com';
const SIZE = 25 + 2 * BORDER;
// the finder pattern in the top left corner of every QR code
const FINDER = ['#######', '#.....#', '#.###.#', '#.###.#', '#.###.#', '#.....#', '#######'];

test('qrMatrix returns the modules with a light border', () => {
  const matrix = qrMatrix(TEXT);
  assert.equal(matrix.length, SIZE);
  assert.ok(matrix.every(row => row.length === SIZE));
  assert.ok(matrix[0].every(dark => !dark));
  assert.ok(matrix.every(row => !row[0] && !row[SIZE - 1]));
  const corner = FINDER.map((_, y) =>
    matrix[y + BORDER]
      .slice(BORDER, BORDER + 7)
      .map(dark => (dark ? '#' : '.'))
      .join('')
  );
  assert.deepEqual(corner, FINDER);
});

test('renderQr draws two rows of modules per line', () => {
  const plain = renderQr(TEXT);
  assert.equal(plain.length, Math.ceil(SIZE / 2));
  assert.ok(plain.every(line => line.length === SIZE));
  assert.match(plain.join(''), /^[ \u2580\u2584\u2588]+$/);
  // without colors the light modules are drawn, so the border is solid
  assert.equal(plain[0], '\u2588'.repeat(SIZE));

  const colored = renderQr(TEXT, { colors: true });
  assert.equal(colored.length, plain.length);
  // with colors the code is black on a white background
  assert.equal(colored[0], `\u001b[30;107m${' '.repeat(SIZE)}\u001b[0m`);
});

test('qrSvg draws the dark modules on white', () => {
  const svg = qrSvg(TEXT);
  assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"`));
  const dark = qrMatrix(TEXT).flat().filter(Boolean).length;
  assert.equal(svg.match(/h1v1h-1z/g).length, dark);
});

// Reads the modules back from rendered lines. With colors the drawn half blocks are the
// dark modules, without colors the light ones.
function readBack(lines, drawnIsDark) {
  const rows = [];
  for (const line of lines) {
    const cells = [...line.split('\u001b[30;107m').join('').split('\u001b[0m').join('')];
    rows.push(cells.map(cell => cell === '\u2588' || cell === '\u2580'));
    rows.push(cells.map(cell => cell === '\u2588' || cell === '\u2584'));
  }
  return rows.slice(0, SIZE).map(row => row.map(drawn => drawn === drawnIsDark));
}

test('the rendered lines hold exactly the modules of the code', () => {
  const matrix = qrMatrix(TEXT);
  assert.deepEqual(readBack(renderQr(TEXT, { colors: true }), true), matrix);
  assert.deepEqual(readBack(renderQr(TEXT), false), matrix);
});
