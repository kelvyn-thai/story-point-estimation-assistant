const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

// v1.0.1 shipped with a syntax error in app.js that no test loaded; the page rendered blank.
test('every runtime script parses', () => {
  for (const f of fs.readdirSync(path.join(root, 'src')).filter((x) => x.endsWith('.js'))) {
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(root, 'src', f), 'utf8'), { filename: f }), f);
  }
});

test('styles.css uses tokens: no color literals outside the token blocks', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const end = css.indexOf('/* end tokens */');
  assert.ok(end > -1, 'token blocks end with the "/* end tokens */" marker');
  const stray = css.slice(end).match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) || [];
  assert.deepEqual(stray, []);
});
