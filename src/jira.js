(function (root) {
  'use strict';

  function unwrap(result) {
    let v = result && result.payload;
    if (v === undefined || v === null) {
      const block = result && Array.isArray(result.content) ? result.content.find((c) => c && typeof c.text === 'string') : null;
      v = block ? block.text : null;
    }
    if (typeof v === 'string') {
      try { v = JSON.parse(v); } catch (e) { throw new JiraError('unexpected_shape', 'Jira returned text that is not JSON.'); }
    }
    if (v && typeof v === 'object' && v.data && typeof v.data === 'object') v = v.data;
    if (!v || typeof v !== 'object') throw new JiraError('unexpected_shape', 'Jira returned an empty or unknown response.');
    return v;
  }

  class JiraError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }

  function adfText(node) {
    if (!node || typeof node !== 'object') return '';
    if (typeof node.text === 'string') return node.text;
    const inner = Array.isArray(node.content) ? node.content.map(adfText).join(node.type === 'doc' || node.type === 'bulletList' || node.type === 'orderedList' ? '\n' : '') : '';
    return ['paragraph', 'heading', 'listItem'].includes(node.type) ? inner + '\n' : inner;
  }

  function pickCustom(cf, re) {
    if (!cf || typeof cf !== 'object') return undefined;
    const key = Object.keys(cf).find((k) => re.test(k));
    return key === undefined ? undefined : cf[key];
  }

  function customValue(entry) {
    return entry && typeof entry === 'object' && 'value' in entry ? entry.value : entry;
  }

  function storyPoints(fields) {
    const entry = pickCustom(fields.customFields, /story\s*points?/i);
    if (entry === undefined) return { found: false, value: null };
    const v = customValue(entry);
    const n = typeof v === 'number' ? v : v === null || v === '' ? NaN : Number(v);
    return { found: true, value: Number.isFinite(n) ? n : null };
  }

  function sprintsOf(fields) {
    const entry = pickCustom(fields.customFields, /^sprint$/i);
    const v = customValue(entry);
    return (Array.isArray(v) ? v : []).filter((s) => s && s.name).map((s) => ({ id: s.id, name: str(s.name), state: str(s.state).toLowerCase() }));
  }

  function acceptance(fields, description) {
    const entry = pickCustom(fields.customFields, /acceptance/i);
    const v = customValue(entry);
    if (typeof v === 'string' && v.trim()) return v.trim();
    const lines = description.split('\n');
    const start = lines.findIndex((l) => /^\s*#{1,6}\s*(acceptance criteria|done when)/i.test(l) || /^\s*\*\*(acceptance criteria|done when)/i.test(l));
    if (start < 0) return '';
    const out = [];
    for (let i = start + 1; i < lines.length; i++) {
      if (/^\s*#{1,6}\s/.test(lines[i])) break;
      out.push(lines[i]);
    }
    return out.join('\n').trim();
  }

  function linksOf(fields) {
    const raw = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
    return raw.map((l) => {
      const other = l.outwardIssue || l.inwardIssue;
      if (!other || !other.key) return null;
      const t = l.type || {};
      const relation = l.outwardIssue ? t.outward || t.name : t.inward || t.name;
      return { key: str(other.key), title: str(other.fields && other.fields.summary), relation: str(relation || 'relates to') };
    }).filter(Boolean);
  }

  function siteUrl(site) {
    const s = str(site).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s) ? 'https://' + s : '';
  }

  function parseIssue(raw, site) {
    if (!raw || !raw.key || !raw.fields) throw new JiraError('unexpected_shape', 'Issue is missing key or fields.');
    const f = raw.fields;
    const description = typeof f.description === 'object' && f.description ? adfText(f.description) : str(f.description);
    const sp = storyPoints(f);
    const sprints = sprintsOf(f);
    const base = siteUrl(site);
    return {
      key: str(raw.key),
      title: str(f.summary),
      type: str(f.issuetype && f.issuetype.name),
      status: str(f.status && f.status.name),
      assignee: f.assignee ? str(f.assignee.displayName) : '',
      description,
      acceptance: acceptance(f, description),
      officialSP: sp.value,
      spFieldFound: sp.found,
      sprints,
      sprint: (sprints.find((s) => s.state === 'active') || sprints.find((s) => s.state === 'future') || sprints[0] || null),
      parentKey: f.parent && f.parent.key ? str(f.parent.key) : '',
      links: linksOf(f),
      subtasks: [],
      url: base ? base + '/browse/' + encodeURIComponent(str(raw.key)) : '',
    };
  }

  function parseSearch(result, site) {
    const v = unwrap(result);
    if (!Array.isArray(v.issues)) throw new JiraError('unexpected_shape', 'Search response has no issues list.');
    return { issues: v.issues.map((i) => parseIssue(i, site)), next: v.isLast === false && v.nextPageToken ? v.nextPageToken : null };
  }

  function parseResources(result) {
    const v = unwrap(result);
    const list = Array.isArray(v.resources) ? v.resources : [];
    return list.filter((r) => r && r.cloudId).map((r) => ({ cloudId: str(r.cloudId), url: str(r.url) }));
  }

  function toLocalSubtask(issue) {
    return { id: 'jira-' + issue.key, source: 'jira', key: issue.key, title: issue.title, assignee: issue.assignee, refId: '', ts: null, notes: '', override: '' };
  }

  function parseImport(text, site) {
    let v;
    try { v = JSON.parse(text); } catch (e) { throw new JiraError('unexpected_shape', 'Pasted text is not valid JSON.'); }
    if (v && v.data && typeof v.data === 'object') v = v.data;
    const arr = Array.isArray(v) ? v : Array.isArray(v && v.issues) ? v.issues : v && v.key ? [v] : null;
    if (!arr || !arr.length) throw new JiraError('unexpected_shape', 'No issues found in the pasted JSON.');
    return arr.map((i) => parseIssue(i, site));
  }

  function jqlQuote(s) { return '"' + str(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }

  function buildSprintJql(prefs, query) {
    const parts = [];
    if (prefs.project) parts.push('project = ' + jqlQuote(prefs.project));
    const q = str(query).trim();
    if (/^[A-Za-z][A-Za-z0-9]+-\d+$/.test(q)) parts.push('key = ' + jqlQuote(q.toUpperCase()));
    else {
      parts.push('sprint in (openSprints(), futureSprints())');
      if (q) parts.push('(summary ~ ' + jqlQuote(q) + ')');
    }
    const types = (prefs.issueTypes || []).filter(Boolean);
    if (types.length && !/^[A-Za-z][A-Za-z0-9]+-\d+$/.test(q)) parts.push('issuetype in (' + types.map(jqlQuote).join(', ') + ')');
    return parts.join(' AND ') + ' ORDER BY updated DESC';
  }

  function classify(err) {
    const code = (err && err.code) || 'tool_error';
    if (code === 'unexpected_shape') return { code, message: err.message };
    if (/not_connected|not_granted|unauthor|auth/i.test(code + ' ' + (err && err.message))) return { code: 'not_connected', message: 'Jira connector is not connected or access was not granted.' };
    return { code, message: (err && err.message) || 'Jira request failed.' };
  }

  function createClient(mcp, getSite) {
    let cloud = null;
    async function cloudId() {
      const site = str(getSite());
      if (site) return site;
      if (cloud) return cloud.cloudId;
      const res = await mcp.callTool('Atlassian MCP', 'getAccessibleAtlassianResources', {});
      const list = parseResources(res);
      if (list.length === 0) throw new JiraError('no_site', 'No Jira site is accessible. Set the Jira site in Settings.');
      if (list.length > 1) throw new JiraError('ambiguous_site', 'Several Jira sites are accessible. Set the Jira site in Settings.');
      cloud = list[0];
      return cloud.cloudId;
    }
    async function search(jql, token) {
      const id = await cloudId();
      const input = { cloudId: id, jql, view: 'evidence', maxResults: 100 };
      if (token) input.nextPageToken = token;
      const res = await mcp.callTool('Atlassian MCP', 'searchJiraIssuesUsingJql', input);
      return parseSearch(res, getSite() || (cloud && cloud.url) || id);
    }
    async function searchAll(jql) {
      let all = [], token = null;
      let truncated = false;
      for (let page = 0; page < 5; page++) {
        const r = await search(jql, token);
        all = all.concat(r.issues);
        truncated = !!r.next;
        if (!r.next) break;
        token = r.next;
      }
      return Object.assign(all, { truncated });
    }
    return {
      loadIssues: (prefs, query) => searchAll(buildSprintJql(prefs, query)),
      loadSubtasks: (key) => searchAll('parent = ' + jqlQuote(key) + ' ORDER BY created ASC'),
      async loadIssue(key) {
        const id = await cloudId();
        const res = await mcp.callTool('Atlassian MCP', 'getJiraIssue', { cloudId: id, issueIdOrKey: key, view: 'evidence' });
        return parseIssue(unwrap(res), getSite() || (cloud && cloud.url) || id);
      },
    };
  }

  const api = { JiraError, unwrap, parseIssue, parseSearch, parseResources, parseImport, toLocalSubtask, buildSprintJql, classify, createClient, siteUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Jira = api;
})(typeof window !== 'undefined' ? window : globalThis);
