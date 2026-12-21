(function (root) {
  'use strict';

  const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d);
  const NOTE_MAX = 500;
  const text = (v, d) => (typeof v === 'string' ? v : d);

  function normalizeSettings(saved) {
    const d = Core.defaultSettings();
    if (!saved || typeof saved !== 'object') return d;
    const fw = saved.framework;
    if (fw && Array.isArray(fw.refs) && fw.refs.length) {
      d.framework = {
        name: text(fw.name, d.framework.name), measurement: text(fw.measurement, d.framework.measurement), abbr: text(fw.abbr, d.framework.abbr),
        refs: fw.refs.filter((r) => r && r.id).map((r) => ({ id: String(r.id), task: text(r.task, ''), complexity: text(r.complexity, ''), work: text(r.work, ''), values: Array.isArray(r.values) ? r.values.map(Number).filter((n) => n > 0) : [] })),
      };
    }
    d.framework.abbr = d.framework.abbr === 'TS' && saved.unitMigrated !== true ? 'Coin' : d.framework.abbr;
    const c = saved.capacity || {};
    d.capacity = { historicalSubtasks: num(c.historicalSubtasks, 5), avgTS: num(c.avgTS, 3), override: c.override === null || c.override === undefined || c.override === '' ? null : num(c.override, null), evidence: text(c.evidence, '') };
    const k = saved.calibration || {};
    d.calibration = {
      refTS: num(k.refTS, 15), refSP: num(k.refSP, 3),
      scale: Array.isArray(k.scale) && k.scale.length ? k.scale.map(Number).filter((n) => n > 0) : d.calibration.scale,
      status: k.status === 'calibrated' ? 'calibrated' : 'assumed',
      refStories: Array.isArray(k.refStories) ? k.refStories.map((r) => ({ key: text(r.key, ''), ts: num(r.ts, ''), sp: num(r.sp, ''), note: text(r.note, '') })) : [],
    };
    const j = saved.jira || {};
    d.jira = { site: text(j.site, ''), project: text(j.project, ''), sprint: text(j.sprint, ''), assignee: text(j.assignee, ''), issueTypes: Array.isArray(j.issueTypes) ? j.issueTypes.map(String) : d.jira.issueTypes };
    return d;
  }

  function normalizeDraft(saved) {
    const d = { subtasks: [], groups: [], spOverride: null, capacityOverride: null, capacityAdjust: { leave: 0, other: 0, meetings: 0, incidents: 0 }, assumptions: '', risks: '', dependencies: '', estimationNote: '' };
    if (!saved || typeof saved !== 'object') return d;
    const seen = new Set();
    d.subtasks = Array.isArray(saved.subtasks) ? saved.subtasks.filter((s) => s && s.id && !seen.has(String(s.id)) && seen.add(String(s.id))).map((s) => ({
      id: String(s.id), source: s.source === 'jira' ? 'jira' : 'local', key: text(s.key, ''), title: text(s.title, ''), assignee: text(s.assignee, ''),
      refId: text(s.refId, ''), ts: Core.toTS(s.ts), notes: text(s.notes, ''), override: text(s.override, ''),
    })) : [];
    d.groups = Array.isArray(saved.groups) ? saved.groups.filter((g) => g && g.id).map((g) => ({
      id: String(g.id), title: text(g.title, ''), subtaskIds: Array.isArray(g.subtaskIds) ? g.subtaskIds.map(String) : [],
      acceptance: text(g.acceptance, ''), dependencies: text(g.dependencies, ''), deployable: ['yes', 'no'].includes(g.deployable) ? g.deployable : 'unknown',
      spOverride: g.spOverride && typeof g.spOverride === 'object' ? { value: num(g.spOverride.value, ''), reason: text(g.spOverride.reason, '') } : null,
    })) : [];
    d.spOverride = saved.spOverride && typeof saved.spOverride === 'object' ? { value: num(saved.spOverride.value, ''), reason: text(saved.spOverride.reason, '') } : null;
    d.capacityOverride = saved.capacityOverride === null || saved.capacityOverride === undefined || saved.capacityOverride === '' ? null : Math.max(0, num(saved.capacityOverride, 0));
    const a = saved.capacityAdjust || {};
    for (const k of Core.ADJUST_KEYS) d.capacityAdjust[k] = Math.max(0, num(a[k], 0));
    d.assumptions = text(saved.assumptions, '');
    d.risks = text(saved.risks, '');
    d.dependencies = text(saved.dependencies, '');
    d.estimationNote = text(saved.estimationNote, '').slice(0, NOTE_MAX);
    return d;
  }

  function withTimeout(p, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), ms);
      p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
  }

  function create(onStatus) {
    let db = null, uid = null, kind = 'none';
    const timers = {}, busy = {}, pending = {};

    async function init() {
      try {
        if (window.claude && window.claude.use) {
          const user = await window.claude.use('user');
          const store = await window.claude.use('db');
          const id = user ? await user.id() : null;
          if (store && id) { db = store; uid = id; kind = 'artifact'; }
        }
      } catch (e) { db = null; }
      if (kind === 'none') {
        try { localStorage.setItem('sea:probe', '1'); localStorage.removeItem('sea:probe'); kind = 'browser'; } catch (e) { kind = 'none'; }
      }
      onStatus(kind);
      return kind;
    }

    async function read(id) {
      if (kind === 'artifact') {
        const snap = await withTimeout(db.collection('data/users/' + uid).doc(id).get(), 10000);
        return snap.exists ? snap.data() : null;
      }
      if (kind === 'browser') {
        const v = localStorage.getItem('sea:' + id);
        return v ? JSON.parse(v) : null;
      }
      return null;
    }

    async function write(id, data) {
      if (kind === 'artifact') await db.collection('data/users/' + uid).doc(id).set(data);
      else if (kind === 'browser') localStorage.setItem('sea:' + id, JSON.stringify(data));
      else throw new Error('no storage');
    }

    function save(id, getData) {
      pending[id] = getData;
      clearTimeout(timers[id]);
      onStatus(kind, 'saving');
      timers[id] = setTimeout(() => flush(id), 700);
    }

    async function flush(id) {
      if (busy[id]) { timers[id] = setTimeout(() => flush(id), 300); return; }
      const getData = pending[id];
      if (!getData) return;
      delete pending[id];
      busy[id] = true;
      try { await write(id, getData()); onStatus(kind, 'saved'); }
      catch (e) { onStatus(kind, 'error'); }
      finally { busy[id] = false; }
    }

    async function resetAll() {
      for (const id of Object.keys(timers)) clearTimeout(timers[id]);
      for (const id of Object.keys(pending)) delete pending[id];
      while (Object.values(busy).some(Boolean)) await new Promise((r) => setTimeout(r, 50));
      if (kind === 'artifact') {
        const snap = await db.collection('data/users/' + uid).get();
        for (const d of snap.docs) if (d.id === 'settings' || d.id.startsWith('draft-')) await db.collection('data/users/' + uid).doc(d.id).delete();
      } else if (kind === 'browser') {
        Object.keys(localStorage).filter((k) => k.startsWith('sea:')).forEach((k) => localStorage.removeItem(k));
      }
    }

    return { init, read, save, resetAll, get kind() { return kind; } };
  }

  root.Store = { create, normalizeSettings, normalizeDraft, NOTE_MAX };
})(window);
