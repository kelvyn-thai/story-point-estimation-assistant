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
  assert.equal(window.Store.normalizeSettings(null).framework.abbr, 'Coin');
});

test('old drafts with adjustments, reasons and notes sections still load; capacityOverride defaults to null', () => {
  const d = window.Store.normalizeDraft({ subtasks: [{ id: 'a', ts: 3, override: 'why' }], spOverride: { value: 8, reason: 'r' }, capacityAdjust: { leave: 2, other: 1, meetings: 1, incidents: 0 }, assumptions: 'A', risks: 'R', dependencies: 'D' });
  assert.equal(d.capacityOverride, null);
  assert.deepEqual(d.capacityAdjust, { leave: 2, other: 1, meetings: 1, incidents: 0 });
  assert.equal(d.assumptions, 'A');
  assert.equal(window.Store.normalizeDraft({ capacityOverride: 20 }).capacityOverride, 20);
  assert.equal(window.Store.normalizeDraft({ capacityOverride: '' }).capacityOverride, null);
});

test('settings migration: exact saved TS becomes Coin once, later edits stick, custom units stay', () => {
  const fw = (abbr) => ({ name: 'N', measurement: 'Technical Size', abbr, refs: [{ id: 'r1', task: 't', values: [1] }] });
  const old = window.Store.normalizeSettings({ framework: fw('TS') });
  assert.equal(old.framework.abbr, 'Coin');
  assert.equal(old.unitMigrated, true);
  assert.equal(window.Store.normalizeSettings(Object.assign({}, old, { framework: fw('TS') })).framework.abbr, 'TS');
  assert.equal(window.Store.normalizeSettings({ framework: fw('EU') }).framework.abbr, 'EU');
  assert.equal(window.Store.normalizeSettings({ framework: fw('ts') }).framework.abbr, 'ts');
  assert.equal(window.Store.normalizeSettings({ capacity: { avgTS: 4 } }).framework.abbr, 'Coin');
});

test('estimationNote: old drafts load with an empty note; saved notes round-trip; junk and oversize are handled', () => {
  assert.equal(window.Store.normalizeDraft({ subtasks: [] }).estimationNote, '');
  assert.equal(window.Store.normalizeDraft(null).estimationNote, '');
  assert.equal(window.Store.normalizeDraft({ estimationNote: 'Mostly UI reuse' }).estimationNote, 'Mostly UI reuse');
  assert.equal(window.Store.normalizeDraft({ estimationNote: 42 }).estimationNote, '');
  assert.equal(window.Store.normalizeDraft({ estimationNote: 'x'.repeat(900) }).estimationNote.length, window.Store.NOTE_MAX);
  const d = window.Store.normalizeDraft({ estimationNote: 'keep' });
  assert.equal(window.Store.normalizeDraft(JSON.parse(JSON.stringify(d))).estimationNote, 'keep');
});
