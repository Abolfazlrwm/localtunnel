#!/usr/bin/env node
'use strict';

// Prints the release notes of a version: its section of CHANGELOG.md followed by
// install instructions. Used by .github/workflows/release.yml.
//
//   node scripts/release-notes.js 3.1.0

const fs = require('fs');
const path = require('path');

const packageJson = require('../package.json');

// The lines under "# <version>" up to the next version heading.
function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const heading = new RegExp(`^# ${version.replace(/[.+]/g, '\\$&')}(?:\\s|$)`);
  const start = lines.findIndex(line => heading.test(line));
  if (start === -1) {
    return null;
  }
  const next = lines.findIndex((line, index) => index > start && line.startsWith('# '));
  return lines
    .slice(start + 1, next === -1 ? lines.length : next)
    .join('\n')
    .trim();
}

// https://github.com/<owner>/<repo> from the repository field of package.json
function repositoryUrl(repository = packageJson.repository) {
  const url = typeof repository === 'string' ? repository : repository.url;
  return url.replace(/^git\+/, '').replace(/\.git$/, '');
}

function releaseNotes(changelog, version, repoUrl = repositoryUrl()) {
  const section = changelogSection(changelog, version);
  if (!section) {
    throw new Error(`CHANGELOG.md has no section for ${version}`);
  }
  return [
    section,
    '',
    '### Install',
    '',
    '```bash',
    `npm install -g --allow-remote=root ${repoUrl}/releases/download/v${version}/localtunnel-${version}.tgz`,
    '```',
    '',
    'npm 12 and later need `--allow-remote=root` to install from a url; older versions accept it too.',
    '',
    '```bash',
    '# or run it without installing',
    `npx --allow-remote=root ${repoUrl}/releases/download/v${version}/localtunnel-${version}.tgz --port 3000`,
    '```',
    '',
  ].join('\n');
}

if (require.main === module) {
  const version = (process.argv[2] || packageJson.version).replace(/^v/, '');
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  try {
    process.stdout.write(releaseNotes(changelog, version));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

module.exports = { changelogSection, repositoryUrl, releaseNotes };
