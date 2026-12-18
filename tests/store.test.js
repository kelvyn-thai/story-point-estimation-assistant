const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
global.Core = require('../src/core.js');
require('../src/store.js');

test('normalizeDraft drops duplicate subtask ids and invalid values', () => {
  const d = window.Store.normalizeDraft({ subtasks: [{ id: 'a', ts: 3 }, { id: 'a', ts: 5 }, { id: 'b', ts: 'x' }, null], spOverride: { value: 8, reason: 'r' } });
  assert.deepEqual(d.subtasks.map((s) => [s.id, s.ts]), [['a', 3], ['b', null]]);
  assert.deepEqual(d.spOverride, { value: 8, reason: 'r' });
});

test('normalizeSettings falls back to defaults on junk and keeps valid values', () => {
  const s = window.Store.normalizeSettings({ capacity: { historicalSubtasks: 4, avgTS: 'x', override: 0 }, calibration: { scale: [] } });
  assert.equal(s.capacity.historicalSubtasks, 4);
  assert.equal(s.capacity.avgTS, 3);
  assert.equal(s.capacity.override, 0);
  assert.deepEqual(s.calibration.scale, [1, 2, 3, 5, 8, 13, 21]);
  assert.equal(s.framework.refs.length, 20);
  assert.equal(window.Store.normalizeSettings(null).framework.abbr, 'TS');
});
