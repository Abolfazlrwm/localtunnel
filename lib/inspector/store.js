'use strict';

const { EventEmitter } = require('events');

// Keeps the most recent exchanges of a tunnel for the inspector. Emits `request` when one
// is added, `response` when it is complete and `clear` when everything was removed.
class ExchangeStore extends EventEmitter {
  constructor({ limit = 100 } = {}) {
    super();
    this.limit = limit;
    // id -> exchange; a Map keeps insertion order, so the oldest comes first
    this.exchanges = new Map();
  }

  add(exchange) {
    this.exchanges.set(exchange.id, exchange);
    while (this.exchanges.size > this.limit) {
      this.exchanges.delete(this.exchanges.keys().next().value);
    }
    this.emit('request', exchange);
  }

  // The exchange got its response; ignored when it was dropped in the meantime.
  update(exchange) {
    if (this.exchanges.get(exchange.id) === exchange) {
      this.emit('response', exchange);
    }
  }

  get(id) {
    return this.exchanges.get(id);
  }

  // Newest first.
  list() {
    return [...this.exchanges.values()].reverse();
  }

  clear() {
    this.exchanges.clear();
    this.emit('clear');
  }

  // Records the exchanges of a tunnel; returns a function that stops recording.
  follow(tunnel) {
    const onRequest = exchange => this.add(exchange);
    const onResponse = exchange => this.update(exchange);
    tunnel.on('request', onRequest);
    tunnel.on('response', onResponse);
    return () => {
      tunnel.off('request', onRequest);
      tunnel.off('response', onResponse);
    };
  }
}

module.exports = ExchangeStore;
