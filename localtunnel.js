'use strict';

const Tunnel = require('./lib/Tunnel');

// localtunnel(port [, options] [, callback]) or localtunnel(options [, callback])
module.exports = function localtunnel(arg1, arg2, arg3) {
  let options;
  let callback;
  if (typeof arg1 === 'object' && arg1 !== null) {
    options = arg1;
    callback = arg2;
  } else if (typeof arg2 === 'function') {
    options = { port: arg1 };
    callback = arg2;
  } else {
    options = { ...arg2, port: arg1 };
    callback = arg3;
  }

  const client = new Tunnel(options);
  if (callback) {
    client.open(err => (err ? callback(err) : callback(null, client)));
    return client;
  }
  return new Promise((resolve, reject) =>
    client.open(err => (err ? reject(err) : resolve(client)))
  );
};

module.exports.Tunnel = Tunnel;
