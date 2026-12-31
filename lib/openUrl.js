'use strict';

const { spawn } = require('child_process');

// The command that opens a url in the default browser.
function getOpenCommand(url, platform = process.platform) {
  if (platform === 'win32') {
    return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', url] };
  }
  if (platform === 'darwin') {
    return { command: 'open', args: [url] };
  }
  return { command: 'xdg-open', args: [url] };
}

// Opens `url` in the default browser. Resolves with an error instead of throwing when no
// browser can be started (for example on a server without xdg-open), otherwise with null.
function openUrl(url) {
  return new Promise(resolve => {
    const { command, args } = getOpenCommand(url);
    let child;
    try {
      child = spawn(command, args, { stdio: 'ignore', detached: true });
    } catch (err) {
      resolve(err);
      return;
    }
    child.once('error', resolve);
    child.once('spawn', () => {
      child.unref();
      resolve(null);
    });
  });
}

module.exports = openUrl;
module.exports.getOpenCommand = getOpenCommand;
