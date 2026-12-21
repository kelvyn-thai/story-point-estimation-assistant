const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');

const st = (ts, id) => ({ id: id || 's' + Math.random(), ts });
const sample = () => [3, 5, 8, 5, 5, 2].map((t, i) => ({ id: 's' + i, title: 'T' + i, ts: t }));

test('Technical Size: sums assessed subtasks, not the average', () => {
  assert.equal(C.totalTS(sample()).total, 28);
});

test('Technical Size: unassessed and invalid values are not counted as zero effort', () => {
  const r = C.totalTS([st(3), st(null), st(''), st('abc'), st(-2), st(0), st(NaN), st('5')]);
  assert.equal(r.total, 8);
  assert.equal(r.assessed, 2);
  assert.equal(r.unassessed, 6);
  assert.deepEqual(C.totalTS(undefined), { total: 0, assessed: 0, unassessed: 0 });
});

test('framework: all 20 original reference tasks and values preserved', () => {
  const fw = C.defaultFramework();
  assert.equal(fw.refs.length, 20);
  const byTask = Object.fromEntries(fw.refs.map((r) => [r.task, r.values]));
  assert.deepEqual(byTask['Update UI copywriting'], [1]);
  assert.deepEqual(byTask['Integrate GET API for listing'], [2, 3]);
  assert.deepEqual(byTask['Capture analytics event'], [1, 2, 3]);
  assert.deepEqual(byTask['Integrate multiple APIs for one form'], [3]);
  assert.deepEqual(byTask['Upgrade library version'], [5, 8, 13]);
  assert.deepEqual(byTask['Refactor large frontend code'], [8, 13]);
  assert.equal(fw.measurement, 'Technical Size');
  assert.equal(fw.abbr, 'Coin');
});

test('framework: renaming terminology leaves numeric values untouched', () => {
  const a = C.defaultSettings(), b = C.defaultSettings();
  b.framework.measurement = 'Effort Unit';
  b.framework.abbr = 'EU';
  assert.deepEqual(C.compute(a, { subtasks: sample() }).ts, C.compute(b, { subtasks: sample() }).ts);
  assert.equal(C.compute(b, { subtasks: sample() }).suggested, 5);
});

test('custom assessment keeps any positive TS and counts it', () => {
  const fw = C.defaultFramework();
  assert.equal(C.reconcileTS(fw, C.CUSTOM_REF, 5), 5);
  assert.equal(C.reconcileTS(fw, C.CUSTOM_REF, 'x'), null);
  assert.equal(C.totalTS([{ refId: C.CUSTOM_REF, ts: 5 }]).total, 5);
});

test('reference change: one allowed value is auto-selected, several keep only a compatible TS', () => {
  const fw = C.defaultFramework();
  assert.equal(C.reconcileTS(fw, 'ref-1', null), 1);
  assert.equal(C.reconcileTS(fw, 'ref-1', 3), 1);
  assert.equal(C.reconcileTS(fw, 'ref-14', 5), 5);
  assert.equal(C.reconcileTS(fw, 'ref-14', 2), null);
  assert.equal(C.reconcileTS(fw, 'ref-14', null), null);
  assert.equal(C.reconcileTS(fw, '', 3), null);
  assert.equal(C.reconcileTS(fw, 'nope', 3), null);
  assert.deepEqual(C.allowedValues(fw, 'ref-20'), [5, 8, 13]);
  assert.deepEqual(C.allowedValues(fw, 'nope'), []);
});

test('parseTSValues handles "2 or 3", "1–3", "5, 8 or 13"', () => {
  assert.deepEqual(C.parseTSValues('2 or 3'), [2, 3]);
  assert.deepEqual(C.parseTSValues('1–3'), [1, 2, 3]);
  assert.deepEqual(C.parseTSValues('5, 8 or 13'), [5, 8, 13]);
  assert.deepEqual(C.parseTSValues(''), []);
  assert.deepEqual(C.parseTSValues('x'), []);
});

const sp = (ts, over) => {
  const s = C.defaultSettings();
  if (over) Object.assign(s.calibration, over);
  return C.compute(s, { subtasks: [st(ts, 'a')] });
};

test('Story Points: default 15 TS / 3 SP reference cases', () => {
  assert.equal(sp(5).suggested, 1);
  assert.equal(sp(10).suggested, 2);
  assert.equal(sp(15).suggested, 3);
  const r = sp(28);
  assert.ok(Math.abs(r.raw - 5.6) < 1e-9);
  assert.equal(r.suggested, 5);
});

test('Story Points: raw is not rounded before normalization', () => {
  assert.equal(C.nearestScale(5.6, [1, 2, 3, 5, 8, 13, 21]), 5);
  assert.equal(C.nearestScale(6.4, [1, 2, 3, 5, 8, 13, 21]), 5);
  assert.equal(C.nearestScale(6.5, [1, 2, 3, 5, 8, 13, 21]), 8);
  assert.equal(C.nearestScale(6.51, [1, 2, 3, 5, 8, 13, 21]), 8);
});

test('Story Points: tie goes to the higher value; bounds clamp', () => {
  assert.equal(C.nearestScale(4, [3, 5]), 5);
  assert.equal(C.nearestScale(0.2, [1, 2, 3]), 1);
  assert.equal(C.nearestScale(99, [1, 2, 3]), 3);
});

test('Story Points: custom reference and custom scale', () => {
  assert.equal(sp(20, { refTS: 10, refSP: 5 }).raw, 10);
  assert.equal(sp(20, { refTS: 10, refSP: 5, scale: [1, 4, 9, 16] }).suggested, 9);
  assert.equal(sp(20, { scale: [1, 1, 'x', -3, 0] }).suggested, 1);
});

test('Story Points: invalid reference or empty total gives n/a, never NaN', () => {
  assert.equal(C.rawSP(10, 0, 3), null);
  assert.equal(C.rawSP(0, 15, 3), null);
  assert.equal(C.rawSP(10, 15, 'x'), null);
  assert.equal(C.nearestScale(null, [1, 2]), null);
  assert.equal(C.nearestScale(3, []), null);
  assert.equal(C.compute(C.defaultSettings(), { subtasks: [] }).suggested, null);
});

test('Story Points: a chosen value differing from the suggestion applies without a reason', () => {
  assert.deepEqual(C.effectiveSP(5, { value: 8, reason: 'unknown build risk' }), { value: 8, overridden: true });
  assert.deepEqual(C.effectiveSP(5, { value: 8, reason: '  ' }), { value: 8, overridden: true });
  assert.deepEqual(C.effectiveSP(5, { value: 8 }), { value: 8, overridden: true });
  assert.deepEqual(C.effectiveSP(5, { value: 5 }), { value: 5, overridden: false });
  assert.deepEqual(C.effectiveSP(5, { value: 'x', reason: 'r' }), { value: 5, overridden: false });
  assert.deepEqual(C.effectiveSP(5, undefined), { value: 5, overridden: false });
});

test('calibration status: assumed until marked calibrated with reference stories', () => {
  const cal = C.defaultSettings().calibration;
  assert.equal(C.calibrationStatus(cal), 'assumed');
  cal.status = 'calibrated';
  assert.equal(C.calibrationStatus(cal), 'assumed');
  cal.refStories = [{ key: 'X-1', ts: 15, sp: 3 }];
  assert.equal(C.calibrationStatus(cal), 'calibrated');
});

test('capacity: baseline derived from historical inputs and updates', () => {
  const s = C.defaultSettings();
  assert.equal(C.baselineCapacity(s.capacity), 15);
  s.capacity.historicalSubtasks = 6;
  s.capacity.avgTS = 2.5;
  assert.equal(C.baselineCapacity(s.capacity), 15);
  s.capacity.historicalSubtasks = 4;
  assert.equal(C.baselineCapacity(s.capacity), 10);
  s.capacity.avgTS = 'x';
  assert.equal(C.baselineCapacity(s.capacity), 0);
});

test('capacity: within, exactly at, and over capacity', () => {
  assert.deepEqual(C.utilization(10, 15).exceeds, false);
  const at = C.utilization(15, 15);
  assert.equal(at.percent, 100);
  assert.equal(at.exceeds, false);
  const over = C.utilization(28, 15);
  assert.equal(over.percent, 187);
  assert.equal(over.exceeds, true);
  assert.equal(C.fmt(over.ratio), '1.87');
});

test('capacity: zero or negative availability is handled safely', () => {
  assert.equal(C.utilization(10, 0), null);
  assert.equal(C.utilization(10, -5), null);
  assert.equal(C.utilization(NaN, 15), null);
  const s = C.defaultSettings();
  s.capacity.historicalSubtasks = 0;
  const r = C.compute(s, { subtasks: sample() });
  assert.equal(r.util, null);
  assert.equal(r.capacity.available, 0);
});

test('capacity: override and adjustments reduce availability, never below zero', () => {
  const s = C.defaultSettings();
  assert.equal(C.availableCapacity(s.capacity, { leave: 3, meetings: 2 }).available, 10);
  s.capacity.override = 12;
  assert.equal(C.availableCapacity(s.capacity, { incidents: 2, other: 1 }).available, 9);
  assert.equal(C.availableCapacity(s.capacity, { leave: 99 }).available, 0);
  assert.equal(C.availableCapacity(s.capacity, { leave: -4, other: 'x' }).available, 12);
  const r = C.compute(s, { subtasks: sample(), capacityAdjust: { leave: 3 } });
  assert.equal(r.util.percent, Math.round((28 / 9) * 100));
});

const groups15_13 = () => [
  { id: 'g1', title: 'Work 1', subtaskIds: ['s0', 's1', 's3', 's5'] },
  { id: 'g2', title: 'Work 2', subtaskIds: ['s2', 's4'] },
];

test('split: 28 TS into 15 and 13 reconciles', () => {
  const sub = sample();
  const r = C.compute(C.defaultSettings(), { subtasks: sub, groups: groups15_13() });
  assert.deepEqual(r.split.groups.map((g) => g.ts), [15, 13]);
  assert.equal(r.split.check.ok, true);
  assert.equal(r.split.groups[0].sp.value, 3);
  assert.equal(r.split.groups[1].sp.value, 3);
  assert.deepEqual(r.split.groups[1].band, { low: 2, high: 3 });
});

test('split: suggestSplit packs to capacity and covers every subtask exactly once', () => {
  const sub = sample();
  const g = C.suggestSplit(sub, 15);
  assert.equal(g.length, 2);
  const flat = g.flat().sort();
  assert.deepEqual(flat, sub.map((s) => s.id).sort());
  g.forEach((ids) => assert.ok(ids.reduce((a, id) => a + sub.find((s) => s.id === id).ts, 0) <= 15));
  assert.deepEqual(C.suggestSplit(sub, 0), []);
  assert.deepEqual(C.suggestSplit(sub, 100), []);
});

test('split: moving a subtask never duplicates or loses it', () => {
  const sub = sample();
  let g = C.moveSubtask(groups15_13(), 's2', 'g1');
  assert.equal(C.checkSplit(sub, g).ok, true);
  assert.deepEqual(C.groupTotals(sub, g[0]).total, 23);
  g = C.moveSubtask(g, 's2', 'g2');
  g = C.moveSubtask(g, 's2', 'g2');
  assert.equal(g[1].subtaskIds.filter((x) => x === 's2').length, 1);
  g = C.moveSubtask(g, 's2', null);
  const c = C.checkSplit(sub, g);
  assert.equal(c.ok, false);
  assert.deepEqual(c.unassigned, ['s2']);
});

test('split: duplicates, unknown ids and mismatched totals are detected', () => {
  const sub = sample();
  const dup = [{ id: 'a', subtaskIds: ['s0', 's1'] }, { id: 'b', subtaskIds: ['s1', 's2', 's3', 's4', 's5'] }];
  const c = C.checkSplit(sub, dup);
  assert.deepEqual(c.duplicates, ['s1']);
  assert.equal(c.ok, false);
  assert.deepEqual(C.checkSplit(sub, [{ id: 'a', subtaskIds: ['zzz', 's0', 's1', 's2', 's3', 's4', 's5'] }]).unknown, ['zzz']);
});

test('split: unassessed subtasks are outside the reconciliation', () => {
  const sub = sample().concat([{ id: 'u', ts: null }]);
  assert.equal(C.checkSplit(sub, groups15_13()).ok, true);
});

test('split: groups are re-estimated independently and group SP is not added to the parent', () => {
  const sub = sample();
  const g = groups15_13();
  g[1].spOverride = { value: 2, reason: 'regression scope is smaller' };
  const r = C.compute(C.defaultSettings(), { subtasks: sub, groups: g });
  assert.equal(r.split.groups[1].sp.value, 2);
  assert.equal(r.split.groups[1].sp.overridden, true);
  assert.equal(r.sp.value, 5);
  assert.equal(r.ts.total, 28);
});

test('exports: Planning Poker text and report never overstate certainty', () => {
  const s = C.defaultSettings();
  const d = { subtasks: sample().concat([{ id: 'u', title: 'Unknown', ts: null }]), groups: groups15_13(), assumptions: 'A', risks: 'R', dependencies: 'D' };
  const t = { key: 'DEMO-1', title: 'Demo', source: 'demo', officialSP: null };
  const pp = C.planningPoker(s, d, t);
  assert.match(pp, /28 × \(3 \/ 15\) = 5\.6/);
  assert.match(pp, /5 SP/);
  assert.match(pp, /not the team-agreed estimate/);
  assert.match(pp, /1 unassessed/);
  const md = C.reportMarkdown(s, d, t);
  assert.match(md, /UNASSESSED/);
  assert.match(md, /Group SPs are independent/);
  assert.match(md, /Deployability/);
  assert.doesNotMatch(md, /Infinity|NaN|undefined/);
  assert.match(C.frameworkMarkdown(s.framework), /Update UI copywriting/);
});

test('exports: zero capacity renders without Infinity or NaN', () => {
  const s = C.defaultSettings();
  s.capacity.historicalSubtasks = 0;
  const md = C.reportMarkdown(s, { subtasks: sample() }, null);
  assert.match(md, /unavailable/);
  assert.doesNotMatch(md, /Infinity|NaN/);
});

test('explainMarkdown recommends review, not a forced split, and flags demo data', () => {
  const s = C.defaultSettings();
  const md = C.explainMarkdown(s, { subtasks: sample() }, { key: 'DEMO-1', title: 'Demo', source: 'demo' });
  assert.match(md, /28 × \(3 \/ 15\) = 5\.6/);
  assert.match(md, /Do not force a split/);
  assert.match(md, /illustrative data/);
  const within = C.explainMarkdown(s, { subtasks: [{ id: 'a', ts: 3 }] }, null);
  assert.match(within, /Fits available capacity/);
});

test('capacity: an explicit override of 0 means zero capacity, blank means use baseline', () => {
  const s = C.defaultSettings();
  s.capacity.override = 0;
  assert.equal(C.availableCapacity(s.capacity, {}).available, 0);
  assert.equal(C.compute(s, { subtasks: sample() }).util, null);
  s.capacity.override = null;
  assert.equal(C.availableCapacity(s.capacity, {}).available, 15);
  s.capacity.override = '';
  assert.equal(C.availableCapacity(s.capacity, {}).available, 15);
});

test('split: moving to an unknown group changes nothing', () => {
  const g = groups15_13();
  assert.deepEqual(C.moveSubtask(g, 's0', 'missing'), g);
});

test('report and explain text: no reason, equivalents, adjustments or assumptions section', () => {
  const s = C.defaultSettings();
  const t = { key: 'DEMO-1', title: 'Demo', source: 'demo', officialSP: null };
  const d = { subtasks: sample(), spOverride: { value: 8, reason: 'old reason' }, capacityAdjust: { leave: 0, other: 0, meetings: 0, incidents: 0 }, assumptions: 'A', risks: 'R', dependencies: 'D' };
  const all = [C.reportMarkdown(s, d, t), C.explainMarkdown(s, d, t), C.planningPoker(s, d, t), C.calcLines(s, d, C.compute(s, d)).join('\n')].join('\n');
  assert.match(all, /User-selected proposed SP: 8/);
  assert.doesNotMatch(all, /old reason|reason|equivalents|adjustment|Risks, uncertainty/i);
});

test('legacy non-zero adjustments still reduce capacity and are named only when active', () => {
  const s = C.defaultSettings();
  const d = { subtasks: sample(), capacityAdjust: { leave: 3, other: 0, meetings: 0, incidents: 0 } };
  assert.equal(C.compute(s, d).capacity.available, 12);
  assert.match(C.calcLines(s, d, C.compute(s, d)).join('\n'), /adjustments 3/);
});

test('draft capacity override replaces the baseline, blank falls back, zero means zero', () => {
  const s = C.defaultSettings();
  assert.equal(C.compute(s, { subtasks: sample(), capacityOverride: 28 }).util.percent, 100);
  assert.equal(C.compute(s, { subtasks: sample(), capacityOverride: null }).util.percent, 187);
  assert.equal(C.compute(s, { subtasks: sample(), capacityOverride: 0 }).util, null);
});

test('partial estimation flags unassessed subtasks and the text never claims a capacity fit', () => {
  const s = C.defaultSettings();
  const draft = { subtasks: [{ id: 'a', refId: C.CUSTOM_REF, ts: 3 }, { id: 'b', refId: '', ts: null }] };
  const r = C.compute(s, draft);
  assert.equal(r.partial, true);
  assert.equal(C.compute(s, { subtasks: [draft.subtasks[0]] }).partial, false);
  assert.match(C.calcLines(s, draft, r).join('\n'), /Partial estimation/);
  assert.doesNotMatch(C.explainMarkdown(s, draft, null), /Fits available capacity/);
  assert.match(C.explainMarkdown(s, draft, null), /Partial estimation/);
});

test('unitLabel pluralizes word units longer than 3 letters and leaves short units alone', () => {
  assert.equal(C.unitLabel('Coin', 1), 'Coin');
  assert.equal(C.unitLabel('Coin', 3), 'Coins');
  assert.equal(C.unitLabel('Coin', 0), 'Coins');
  assert.equal(C.unitLabel('Coin', 1.5), 'Coins');
  assert.equal(C.unitLabel('EU', 3), 'EU');
  assert.equal(C.unitLabel('TS', 3), 'TS');
  assert.equal(C.unitLabel('Unit', 2), 'Units');
});

test('text outputs say Coins with no icon or emoji and numbers are unchanged', () => {
  const s = C.defaultSettings();
  const t = { key: 'DEMO-1', title: 'Demo', source: 'demo', officialSP: null };
  const d = { subtasks: sample() };
  const all = [C.reportMarkdown(s, d, t), C.explainMarkdown(s, d, t), C.planningPoker(s, d, t), C.frameworkMarkdown(s.framework)].join('\n');
  assert.match(all, /28 Coins/);
  assert.match(all, /28 × \(3 \/ 15\) = 5\.6/);
  assert.doesNotMatch(all, /\bTS\b|<svg|🪙/);
});

test('reconcileDraft: framework edits update loaded subtasks; invalid values become unassessed, not zero', () => {
  const mk = () => ({ subtasks: [
    { id: 'a', refId: 'ref-14', ts: 5 },
    { id: 'b', refId: 'ref-14', ts: 5 },
    { id: 'c', refId: 'ref-1', ts: 1 },
    { id: 'd', refId: C.CUSTOM_REF, ts: 4 },
  ] });
  const fw = C.defaultFramework();
  const d = mk();
  assert.equal(C.reconcileDraft(fw, d), false);
  assert.equal(C.totalTS(d.subtasks).total, 15);

  fw.refs.find((r) => r.id === 'ref-14').values = [3];
  assert.equal(C.reconcileDraft(fw, d), true);
  assert.deepEqual(d.subtasks.map((s) => s.ts), [3, 3, 1, 4]);

  const e = mk();
  fw.refs.find((r) => r.id === 'ref-14').values = [2, 8];
  C.reconcileDraft(fw, e);
  assert.deepEqual(e.subtasks.map((s) => s.ts), [null, null, 1, 4]);
  assert.equal(C.totalTS(e.subtasks).unassessed, 2);

  const f = mk();
  fw.refs = fw.refs.filter((r) => r.id !== 'ref-14');
  assert.equal(C.reconcileDraft(fw, f), true);
  assert.deepEqual(f.subtasks.map((s) => s.ts), [null, null, 1, 4]);

  const g = mk();
  g.subtasks[0].ts = 2;
  assert.equal(C.reconcileDraft(C.defaultFramework(), g), true);
  assert.equal(g.subtasks[0].ts, null);
});

test('report section 9: partial estimate under capacity does not claim no split is needed', () => {
  const s = C.defaultSettings();
  const d = { subtasks: [1, 1, 1].map((t, i) => ({ id: 'p' + i, title: 'P' + i, ts: t })).concat([{ id: 'u', title: 'Unknown', ts: null }]) };
  const t = { key: 'DEMO-1', title: 'Demo', source: 'demo', officialSP: null };
  const r = C.compute(s, d);
  assert.equal(r.partial, true);
  assert.equal(r.exceeds, false);
  const sec = C.reportMarkdown(s, d, t).split('## 9. Suggested split')[1].split('## 10.')[0];
  assert.doesNotMatch(sec, /No split needed/);
  assert.match(sec, /capacity fit cannot be confirmed until every subtask is assessed/);
  d.subtasks[3].ts = 1;
  assert.match(C.reportMarkdown(s, d, t), /No split needed or defined/);
});

test('estimation note: appears in every export when set, absent when empty, and never changes calculations', () => {
  const s = C.defaultSettings(), t = { key: 'DEMO-9', title: 'No subtasks', source: 'demo' };
  const base = { subtasks: [] };
  const withNote = { subtasks: [], estimationNote: 'Reuses the existing form.\nBackend change is small. | pipe' };
  for (const fn of [C.reportMarkdown, C.explainMarkdown, C.planningPoker]) {
    assert.equal(fn(s, base, t), fn(s, { subtasks: [], estimationNote: '   ' }, t), 'blank note leaves output identical');
    assert.doesNotMatch(fn(s, base, t), /Estimation note/);
    assert.match(fn(s, withNote, t), /Estimation note[\s\S]*Reuses the existing form\. Backend change is small\./);
  }
  const d1 = { subtasks: sample() }, d2 = { subtasks: sample(), estimationNote: 'because' };
  assert.deepEqual(C.compute(s, d1), C.compute(s, d2));
  assert.equal(C.calcLines(s, d1, C.compute(s, d1)).join('\n'), C.calcLines(s, d2, C.compute(s, d2)).join('\n'));
});
