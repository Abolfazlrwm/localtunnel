'use strict';

// Whether to color what is written to `stream`: terminals only, unless NO_COLOR or
// FORCE_COLOR say otherwise (see https://no-color.org).
function useColors(stream = process.stdout, env = process.env) {
  if (env.NO_COLOR) {
    return false;
  }
  if (env.FORCE_COLOR !== undefined) {
    return env.FORCE_COLOR !== '0' && env.FORCE_COLOR !== 'false';
  }
  return Boolean(stream.isTTY) && env.TERM !== 'dumb';
}

function createPalette(enabled) {
  const style = (open, close) => value =>
    enabled ? `\u001b[${open}m${value}\u001b[${close}m` : String(value);
  return {
    bold: style(1, 22),
    dim: style(2, 22),
    red: style(31, 39),
    green: style(32, 39),
    yellow: style(33, 39),
    cyan: style(36, 39),
    gray: style(90, 39),
    accent: style('38;5;166', 39),
  };
}

function formatBytes(bytes) {
  if (bytes < 1000) {
    return `${bytes} B`;
  }
  const units = ['kB', 'MB', 'GB', 'TB'];
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

function formatDuration(milliseconds) {
  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)} ms`;
  }
  if (milliseconds < 60000) {
    return `${(milliseconds / 1000).toFixed(milliseconds < 10000 ? 2 : 1)} s`;
  }
  const minutes = Math.floor(milliseconds / 60000);
  return `${minutes} min ${Math.round((milliseconds - minutes * 60000) / 1000)} s`;
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(part => String(part).padStart(2, '0'))
    .join(':');
}

function statusStyle(palette, status) {
  if (!status) {
    return palette.gray;
  }
  if (status >= 500) {
    return palette.red;
  }
  if (status >= 400) {
    return palette.yellow;
  }
  if (status >= 300) {
    return palette.cyan;
  }
  return palette.green;
}

// One line per finished request, columns first and the path last:
// "12:03:45  200  GET       14 ms   1.2 kB  /api/users"
function formatExchange(exchange, palette) {
  const status = exchange.status ? String(exchange.status) : '---';
  const columns = [
    palette.dim(formatTime(exchange.startTime)),
    statusStyle(palette, exchange.status)(status),
    palette.bold(exchange.method.padEnd(7)),
    palette.dim(formatDuration(exchange.duration || 0).padStart(8)),
    palette.dim(formatBytes(exchange.responseSize || 0).padStart(8)),
    exchange.path,
  ];
  if (exchange.error) {
    columns.push(palette.gray('(no response)'));
  }
  return columns.join('  ');
}

module.exports = {
  useColors,
  createPalette,
  formatBytes,
  formatDuration,
  formatTime,
  formatExchange,
};
