const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('src/version.js matches package.json (single source of truth)', () => {
  global.window = global;
  delete global.APP_VERSION;
  require('../src/version.js');
  assert.equal(window.APP_VERSION, pkg.version);
});

test('CHANGELOG top release matches package.json', () => {
  const m = /^## \[(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]/m.exec(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'));
  assert.ok(m, 'CHANGELOG has a versioned heading');
  assert.equal(m[1], pkg.version);
});

test('index.html loads version.js before app.js', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('src/version.js') > -1 && html.indexOf('src/version.js') < html.indexOf('src/app.js'));
});
