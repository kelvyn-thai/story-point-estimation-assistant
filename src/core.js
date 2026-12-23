(function (root) {
  'use strict';

  const REF_ROWS = [
    ['Update UI copywriting', 'Small', 'Low', [1]],
    ['Add field to existing form without API changes', 'Small', 'Low', [1]],
    ['Update component display logic', 'Small', 'Low', [1]],
    ['Add new React component', 'Moderate', 'Medium', [2]],
    ['Add new shared UI component', 'Moderate', 'Medium', [2]],
    ['Create simple UI form', 'Moderate', 'Low', [2]],
    ['Create table/listing UI', 'Moderate', 'Medium', [2]],
    ['Integrate API for UI form', 'Moderate', 'Low', [2]],
    ['Update existing API integration', 'Moderate', 'Low', [2]],
    ['Integrate GET API for listing', 'Depends on filtering', 'Medium', [2, 3]],
    ['Capture analytics event', 'Depends on integration and testing', 'Medium', [1, 2, 3]],
    ['Apply new token to shared UI component', 'Not specified', 'Medium', [1, 2, 3]],
    ['Integrate multiple APIs for one form', 'Complex', 'High', [3]],
    ['Create complex UI form', 'Complex', 'High', [3, 5]],
    ['Apply/replace component styles', 'Depends on affected scope', 'Medium', [3, 5]],
    ['Create UI component with complex animation', 'Depends on animation complexity', 'High', [3, 5]],
    ['Implement module/page', 'Requires further breakdown', 'High', [5, 8]],
    ['Install and use new library', 'Requires further breakdown', 'Medium', [5, 8]],
    ['Refactor large frontend code', 'Large and complex', 'High', [8, 13]],
    ['Upgrade library version', 'Requires further breakdown', 'High', [5, 8, 13]],
  ];

  const CUSTOM_REF = 'custom';

  function defaultFramework() {
    return {
      name: 'Frontend Technical Sizing Framework',
      measurement: 'Technical Size',
      abbr: 'Coin',
      refs: REF_ROWS.map((r, i) => ({ id: 'ref-' + (i + 1), task: r[0], complexity: r[1], work: r[2], values: r[3].slice() })),
    };
  }

  function unitLabel(abbr, n) {
    return /^[A-Za-z]{4,}$/.test(abbr) && n !== 1 ? abbr + 's' : abbr;
  }

  function defaultSettings() {
    return {
      unitMigrated: true,
      framework: defaultFramework(),
      capacity: { historicalSubtasks: 5, avgTS: 3, override: null, evidence: '' },
      calibration: {
        refTS: 15,
        refSP: 3,
        scale: [1, 2, 3, 5, 8, 13, 21],
        status: 'assumed',
        refStories: [],
      },
      jira: { site: '', project: '', sprint: '', assignee: '', issueTypes: ['Story', 'Work'] },
    };
  }

  function toTS(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function totalTS(subtasks) {
    let total = 0, assessed = 0, unassessed = 0;
    for (const s of subtasks || []) {
      const t = toTS(s && s.ts);
      if (t === null) unassessed++;
      else { total += t; assessed++; }
    }
    return { total, assessed, unassessed };
  }

  function allowedValues(framework, refId) {
    const r = (framework.refs || []).find((x) => x.id === refId);
    return r ? r.values.slice() : [];
  }

  function reconcileTS(framework, refId, ts) {
    const t = toTS(ts);
    if (!refId) return null;
    if (refId === CUSTOM_REF) return t;
    const allowed = allowedValues(framework, refId);
    if (allowed.length === 1) return allowed[0];
    return allowed.includes(t) ? t : null;
  }

  function reconcileDraft(framework, draft) {
    let changed = false;
    for (const st of draft.subtasks || []) {
      const ts = reconcileTS(framework, st.refId, st.ts);
      if (ts !== toTS(st.ts)) changed = true;
      st.ts = ts;
    }
    return changed;
  }

  function parseTSValues(text) {
    const s = String(text || '').trim();
    const range = s.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (range) {
      const a = +range[1], b = +range[2];
      if (b < a || b - a > 50) return [];
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    }
    const out = (s.match(/\d+(\.\d+)?/g) || []).map(Number).filter((n) => n > 0);
    return [...new Set(out)].sort((a, b) => a - b);
  }

  function baselineCapacity(cap) {
    const n = Number(cap.historicalSubtasks), a = Number(cap.avgTS);
    return Number.isFinite(n) && Number.isFinite(a) && n > 0 && a > 0 ? n * a : 0;
  }

  const ADJUST_KEYS = ['leave', 'other', 'meetings', 'incidents'];

  function availableCapacity(cap, adjust, draftOverride) {
    const own = draftOverride === null || draftOverride === undefined || draftOverride === '' ? NaN : Number(draftOverride);
    const saved = cap.override === null || cap.override === undefined || cap.override === '' ? NaN : Number(cap.override);
    const ov = Number.isFinite(own) && own >= 0 ? own : saved;
    const base = Number.isFinite(ov) && ov >= 0 ? ov : baselineCapacity(cap);
    let minus = 0;
    for (const k of ADJUST_KEYS) {
      const v = Number(adjust && adjust[k]);
      if (Number.isFinite(v) && v > 0) minus += v;
    }
    return { base, minus, available: Math.max(0, base - minus) };
  }

  function utilization(total, available) {
    if (!(available > 0) || !Number.isFinite(total)) return null;
    const ratio = total / available;
    return { percent: Math.round(ratio * 100), ratio, exceeds: total > available };
  }

  function rawSP(total, refTS, refSP) {
    const ts = Number(refTS), sp = Number(refSP);
    if (!(total > 0) || !(ts > 0) || !(sp > 0)) return null;
    return total * (sp / ts);
  }

  function cleanScale(scale) {
    return [...new Set((scale || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
  }

  function nearestScale(raw, scale) {
    const sc = cleanScale(scale);
    if (raw === null || !Number.isFinite(raw) || sc.length === 0) return null;
    let best = sc[0];
    for (const v of sc) {
      const d = Math.abs(v - raw), bd = Math.abs(best - raw);
      if (d < bd || (d === bd && v > best)) best = v;
    }
    return best;
  }

  function spBand(raw, scale) {
    const sc = cleanScale(scale);
    if (raw === null || !Number.isFinite(raw) || sc.length === 0) return null;
    const low = [...sc].reverse().find((v) => v <= raw) ?? sc[0];
    const high = sc.find((v) => v >= raw) ?? sc[sc.length - 1];
    return { low, high };
  }

  function effectiveSP(suggested, override) {
    const v = Number(override && override.value);
    if (override && Number.isFinite(v) && v > 0 && v !== suggested) return { value: v, overridden: true };
    return { value: suggested, overridden: false };
  }

  function calibrationStatus(cal) {
    const n = (cal.refStories || []).filter((r) => toTS(r.ts) !== null && Number(r.sp) > 0).length;
    return cal.status === 'calibrated' && n > 0 ? 'calibrated' : 'assumed';
  }

  function groupTotals(subtasks, group) {
    const byId = new Map((subtasks || []).map((s) => [s.id, s]));
    return totalTS((group.subtaskIds || []).map((id) => byId.get(id)).filter(Boolean));
  }

  function suggestSplit(subtasks, capacity) {
    const items = (subtasks || []).filter((s) => toTS(s.ts) !== null);
    if (!(capacity > 0) || items.length === 0) return [];
    const groups = [];
    let rest = items.slice();
    while (rest.length) {
      const fits = rest.filter((s) => toTS(s.ts) <= capacity);
      let pick;
      if (fits.length === 0) pick = [rest[0]];
      else {
        const reach = new Map([[0, []]]);
        fits.forEach((s) => {
          const t = toTS(s.ts);
          [...reach.keys()].sort((a, b) => b - a).forEach((sum) => {
            const ns = sum + t;
            if (ns <= capacity && !reach.has(ns)) reach.set(ns, reach.get(sum).concat(s));
          });
        });
        pick = reach.get(Math.max(...reach.keys()));
      }
      const ids = new Set(pick.map((s) => s.id));
      groups.push(pick.map((s) => s.id));
      rest = rest.filter((s) => !ids.has(s.id));
    }
    return groups.length > 1 ? groups : [];
  }

  function moveSubtask(groups, subtaskId, toGroupId) {
    if (toGroupId && !groups.some((g) => g.id === toGroupId)) return groups;
    return groups.map((g) => {
      const ids = g.subtaskIds.filter((id) => id !== subtaskId);
      if (g.id === toGroupId) ids.push(subtaskId);
      return Object.assign({}, g, { subtaskIds: ids });
    });
  }

  function checkSplit(subtasks, groups) {
    const all = (subtasks || []).filter((s) => toTS(s.ts) !== null);
    const known = new Set(all.map((s) => s.id));
    const seen = new Map();
    const duplicates = [], unknown = [];
    for (const g of groups) {
      for (const id of g.subtaskIds) {
        if (!known.has(id)) unknown.push(id);
        if (seen.has(id)) duplicates.push(id);
        seen.set(id, g.id);
      }
    }
    const unassigned = all.filter((s) => !seen.has(s.id)).map((s) => s.id);
    const original = totalTS(all).total;
    const groupSum = groups.reduce((a, g) => a + groupTotals(subtasks, g).total, 0);
    const ok = duplicates.length === 0 && unknown.length === 0 && unassigned.length === 0 && groupSum === original;
    return { ok, duplicates, unknown, unassigned, original, groupSum };
  }

  function groupEstimates(subtasks, groups, cal) {
    return groups.map((g) => {
      const t = groupTotals(subtasks, g);
      const raw = rawSP(t.total, cal.refTS, cal.refSP);
      const suggested = nearestScale(raw, cal.scale);
      return {
        id: g.id, title: g.title, ts: t.total, raw, suggested,
        band: spBand(raw, cal.scale),
        sp: effectiveSP(suggested, g.spOverride),
      };
    });
  }

  function compute(settings, draft) {
    const subtasks = draft.subtasks || [];
    const t = totalTS(subtasks);
    const cap = availableCapacity(settings.capacity, draft.capacityAdjust, draft.capacityOverride);
    const cal = settings.calibration;
    const raw = rawSP(t.total, cal.refTS, cal.refSP);
    const suggested = nearestScale(raw, cal.scale);
    const sp = effectiveSP(suggested, draft.spOverride);
    const util = utilization(t.total, cap.available);
    const groups = draft.groups || [];
    return {
      ts: t, capacity: cap, util, raw, suggested, sp,
      baseline: baselineCapacity(settings.capacity),
      calibrationStatus: calibrationStatus(cal),
      exceeds: !!(util && util.exceeds),
      partial: t.unassessed > 0,
      split: groups.length ? { check: checkSplit(subtasks, groups), groups: groupEstimates(subtasks, groups, cal) } : null,
    };
  }

  function fmt(n, d) { return n === null || n === undefined || !Number.isFinite(n) ? 'n/a' : (Math.round(n * 10 ** (d ?? 2)) / 10 ** (d ?? 2)).toString(); }

  function ticketLine(ticket) {
    return ticket ? `${ticket.key} — ${ticket.title}` : 'No ticket selected';
  }

  function calcLines(settings, draft, r) {
    const cal = settings.calibration, ab = settings.framework.abbr;
    const lines = [];
    if (r.partial) lines.push(`Partial estimation: ${r.ts.unassessed} of ${r.ts.assessed + r.ts.unassessed} subtask(s) not assessed yet, so the totals below are not final`);
    lines.push(`Total Technical Size = ${fmt(r.ts.total)} ${unitLabel(ab, r.ts.total)} (${r.ts.assessed} assessed, ${r.ts.unassessed} unassessed and not counted)`);
    lines.push(`Historical capacity: ${settings.capacity.historicalSubtasks} subtasks × ${settings.capacity.avgTS} ${unitLabel(ab, settings.capacity.avgTS)} = ${fmt(r.baseline)} ${unitLabel(ab, r.baseline)}/sprint (historical reference, not a delivery target)`);
    lines.push(r.capacity.minus > 0 ? `Available capacity: ${fmt(r.capacity.available)} ${unitLabel(ab, r.capacity.available)} (base ${fmt(r.capacity.base)} minus adjustments ${fmt(r.capacity.minus)})` : `Available capacity: ${fmt(r.capacity.available)} ${unitLabel(ab, r.capacity.available)}`);
    lines.push(`Story Point calibration: ${cal.refTS} ${unitLabel(ab, cal.refTS)} ≈ ${cal.refSP} SP (${r.calibrationStatus})`);
    lines.push(r.raw === null ? 'Raw SP: n/a' : `Raw SP: ${fmt(r.ts.total)} × (${cal.refSP} / ${cal.refTS}) = ${fmt(r.raw)}`);
    lines.push(`Suggested SP (nearest on scale ${cleanScale(cal.scale).join(', ')}): ${r.suggested ?? 'n/a'}`);
    if (r.sp.overridden) lines.push(`User-selected proposed SP: ${r.sp.value} (suggestion was ${r.suggested})`);
    lines.push(r.util ? `Capacity utilization: ${fmt(r.ts.total)} / ${fmt(r.capacity.available)} = ${r.util.percent}% (not a delivery date)${r.partial && !r.exceeds ? '; capacity fit not confirmed until all subtasks are assessed' : ''}` : 'Capacity utilization: unavailable (no available capacity)');
    return lines;
  }

  const noteText = (draft) => (draft && typeof draft.estimationNote === 'string' ? draft.estimationNote : '').replace(/\s*\n\s*/g, ' ').trim();

  function planningPoker(settings, draft, ticket) {
    const r = compute(settings, draft), ab = settings.framework.abbr;
    const lines = [
      ticketLine(ticket),
      `${r.partial ? 'Partial estimation. ' : ''}Technical assessment: ${fmt(r.ts.total)} ${unitLabel(ab, r.ts.total)}${r.ts.unassessed ? ` (+${r.ts.unassessed} unassessed subtask(s) not counted)` : ''}`,
      r.raw === null ? 'Raw SP: n/a' : `Calculation: ${fmt(r.ts.total)} × (${settings.calibration.refSP} / ${settings.calibration.refTS}) = ${fmt(r.raw)}`,
      r.sp.value === null ? 'Proposal for Planning Poker: none yet (no assessed subtasks)' : `Proposal for Planning Poker: ${r.sp.value} SP${r.sp.overridden ? ' (user override)' : ''} — a proposal, not the team-agreed estimate`,
      ticket && ticket.officialSP != null ? `Official Jira SP: ${ticket.officialSP}` : 'Official Jira SP: not set or not available',
      r.util ? `Capacity: ${r.util.percent}% of ${fmt(r.capacity.available)} ${unitLabel(ab, r.capacity.available)}${r.exceeds ? ' — exceeds capacity, consider splitting' : ''}` : 'Capacity: unavailable',
      `Baseline is ${r.calibrationStatus === 'calibrated' ? 'calibrated against team reference stories' : 'an initial assumption, not yet calibrated'}`,
    ];
    if (noteText(draft)) lines.push(`Estimation note: ${noteText(draft)}`);
    return lines.join('\n');
  }

  function frameworkMarkdown(fw) {
    const rows = fw.refs.map((r) => `| ${r.task} | ${r.complexity} | ${r.work} | ${r.values.join(' or ')} |`);
    return [`# ${fw.name}`, '', `Measurement: ${fw.measurement} (${fw.abbr}). Internal sizing metric; Story Points stay the team-agreed estimate.`, '',
      `| Task | Complexity | Amount of work | ${unitLabel(fw.abbr, 2)} |`, '|---|---|---|---|', ...rows].join('\n');
  }

  function reportMarkdown(settings, draft, ticket, opts) {
    const full = !opts || opts.full !== false;
    const r = compute(settings, draft), ab = settings.framework.abbr;
    const o = [];
    o.push(`# Estimation: ${ticketLine(ticket)}`, '');
    o.push(`_Data source: ${ticket ? ticket.source : 'none'}. Proposed Story Points are a proposal; Planning Poker decides._`, '');
    o.push('## 1. Jira context');
    if (ticket) {
      o.push(`- Type: ${ticket.type || 'n/a'} · Assignee: ${ticket.assignee || 'Unassigned'} · Status: ${ticket.status || 'n/a'}`);
      o.push(`- Official Jira SP: ${ticket.officialSP != null ? ticket.officialSP : 'not set or field not available'}`);
      if (ticket.url) o.push(`- Link: ${ticket.url}`);
      if (ticket.links && ticket.links.length) o.push(`- Linked issues: ${ticket.links.map((l) => `${l.relation} ${l.key}`).join('; ')}`);
    } else o.push('- No ticket selected');
    o.push('', '## 2. Sizing framework', `${settings.framework.name}: ${settings.framework.measurement} (${ab}), ${settings.framework.refs.length} reference tasks (see framework export).`, '');
    o.push('## 3. Historical capacity baseline');
    o.push(`1 developer · 1 sprint: ${settings.capacity.historicalSubtasks} subtasks × ${settings.capacity.avgTS} ${unitLabel(ab, settings.capacity.avgTS)} = ${fmt(r.baseline)} ${unitLabel(ab, r.baseline)}. Historical capacity reference, not a fixed delivery target.`);
    if (settings.capacity.evidence) o.push(`Evidence: ${settings.capacity.evidence}`);
    o.push('', '## 4. Subtask assessment', `| Subtask | Origin | Reference | ${unitLabel(ab, 2)} | Notes |`, '|---|---|---|---|---|');
    for (const s of draft.subtasks || []) {
      const ref = s.refId === CUSTOM_REF ? 'Custom assessment' : ((settings.framework.refs.find((x) => x.id === s.refId) || {}).task || '—');
      const tsv = toTS(s.ts);
      const notes = s.notes || '';
      o.push(`| ${s.title || '(untitled)'} | ${s.source === 'jira' ? 'Jira ' + (s.key || '') : 'Proposed (local)'} | ${ref} | ${tsv === null ? 'UNASSESSED' : tsv} | ${notes.replace(/\|/g, '/')} |`);
    }
    o.push('', '## 5–8. Calculation', ...calcLines(settings, draft, r).map((l) => '- ' + l), '');
    o.push('## 9. Suggested split');
    if (r.split) {
      for (const g of r.split.groups) o.push(`- ${g.title}: ${fmt(g.ts)} ${unitLabel(ab, g.ts)} → ${g.sp.value ?? 'n/a'} SP${g.sp.overridden ? ' (override)' : g.band && g.band.low !== g.band.high ? ` (review ${g.band.low}–${g.band.high})` : ''}`);
      o.push(r.split.check.ok ? `- Reconciles with original ${fmt(r.split.check.original)} ${unitLabel(ab, r.split.check.original)}. Group SPs are independent re-estimates and may not sum to the parent SP.` : '- WARNING: split does not reconcile (see split editor).');
      o.push('- Deployability of each group is not asserted; confirm dependencies before claiming a production release.');
    } else o.push(r.exceeds ? '- Capacity exceeded: review the scope for splitting (no split defined).' : r.partial ? '- Partial estimation: capacity fit cannot be confirmed until every subtask is assessed. No split is defined.' : '- No split needed or defined.');
    o.push('', '## 10. Official vs proposed', `- Official (Jira): ${ticket && ticket.officialSP != null ? ticket.officialSP : 'n/a'}`, `- Calculated suggestion: ${r.suggested ?? 'n/a'}`, `- Proposed (user-selected): ${r.sp.value ?? 'n/a'}`);
    if (noteText(draft)) o.push(`- Estimation note: ${noteText(draft)}`);
    o.push('', '## 11. Team reference stories');
    const rs = settings.calibration.refStories;
    if (rs.length) rs.forEach((x) => o.push(`- ${x.key}: ${x.ts} ${unitLabel(ab, x.ts)} → ${x.sp} SP agreed${x.note ? ' — ' + x.note : ''}`));
    else o.push('- None recorded; the baseline is an assumption.');
    if (!full) return o.slice(0, 1).concat(planningPoker(settings, draft, ticket)).join('\n');
    return o.join('\n');
  }

  function explainMarkdown(settings, draft, ticket) {
    const r = compute(settings, draft), ab = settings.framework.abbr;
    const o = [`# ${ticketLine(ticket)}`, '', '## Technical assessment', ...calcLines(settings, draft, r).map((l) => '- ' + l), ''];
    o.push('## Recommendation');
    if (r.split && r.split.check.ok) o.push(`- Review the defined split: ${r.split.groups.map((g) => `${g.title} ${fmt(g.ts)} ${unitLabel(ab, g.ts)}`).join(' + ')}.`);
    else if (r.exceeds) o.push('- Total exceeds available capacity: review the scope for splitting into independently verifiable deliverables. Do not force a split.');
    else if (r.partial) o.push('- Partial estimation: capacity fit cannot be confirmed until every subtask is assessed.');
    else o.push('- Fits available capacity. Confirm the proposal in Planning Poker.');
    if (noteText(draft)) o.push('', `Estimation note: ${noteText(draft)}`);
    o.push('', 'The proposed Story Points are a proposal for Planning Poker, not the team-agreed estimate.');
    if (ticket && ticket.source === 'demo') o.push('', 'This is illustrative data unless verified through Jira.');
    return o.join('\n');
  }

  const api = {
    CUSTOM_REF, ADJUST_KEYS, unitLabel, REF_ROWS,
    defaultFramework, defaultSettings, toTS, totalTS, allowedValues, reconcileTS, reconcileDraft, parseTSValues,
    baselineCapacity, availableCapacity, utilization, rawSP, cleanScale, nearestScale, spBand, effectiveSP,
    calibrationStatus, groupTotals, suggestSplit, moveSubtask, checkSplit, groupEstimates, compute,
    planningPoker, frameworkMarkdown, reportMarkdown, explainMarkdown, calcLines, fmt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
