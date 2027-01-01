'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');

const { changelogSection, repositoryUrl, releaseNotes } = require('../scripts/release-notes');
const { version } = require('../package.json');

const sample = [
  '# 2.1.0 (2027-01-02)',
  '',
  '### Features',
  '',
  '- a new thing',
  '',
  '# 2.0.10 (2026-12-01)',
  '',
  '- an old thing',
  '',
].join('\n');

test('changelogSection returns the notes of one version', () => {
  assert.equal(changelogSection(sample, '2.1.0'), '### Features\n\n- a new thing');
  assert.equal(changelogSection(sample, '2.0.10'), '- an old thing');
  assert.equal(changelogSection(sample, '2.0.1'), null);
  assert.equal(changelogSection(sample, '2.1'), null);
  assert.equal(changelogSection(sample.replace(/\n/g, '\r\n'), '2.0.10'), '- an old thing');
});

test('releaseNotes adds install instructions', () => {
  const notes = releaseNotes(sample, '2.1.0', 'https://github.com/someone/localtunnel');
  assert.match(notes, /^### Features\n\n- a new thing\n\n### Install\n/);
  assert.ok(
    notes.includes(
      'npm install -g --allow-remote=root https://github.com/someone/localtunnel/releases/download/v2.1.0/localtunnel-2.1.0.tgz'
    )
  );
  assert.throws(() => releaseNotes(sample, '9.9.9'), /CHANGELOG\.md has no section for 9\.9\.9/);
});

test('repositoryUrl reads the repository field of package.json', () => {
  assert.equal(repositoryUrl({ type: 'git', url: 'git+https://github.com/a/b.git' }), 'https://github.com/a/b');
  assert.equal(repositoryUrl('https://github.com/a/b'), 'https://github.com/a/b');
  assert.equal(repositoryUrl(), 'https://github.com/Abolfazlrwm/localtunnel');
});

test('CHANGELOG.md has a section for the current version', () => {
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.ok(changelogSection(changelog, version), `add a "# ${version}" section to CHANGELOG.md`);
});
