(function (root) {
  'use strict';

  function asJson(v) {
    if (typeof v !== 'string') return v;
    try { return JSON.parse(v); } catch (e) { return undefined; }
  }

  function candidates(v, out, depth) {
    v = asJson(v);
    if (!v || typeof v !== 'object' || depth > 4) return out;
    if (Array.isArray(v)) { out.push(v); return out; }
    for (const k of ['payload', 'structuredContent', 'result', 'data']) candidates(v[k], out, depth + 1);
    if (Array.isArray(v.content)) v.content.forEach((c) => { if (c && typeof c.text === 'string') candidates(c.text, out, depth + 1); });
    out.push(v);
    return out;
  }

  function skeleton(v, depth) {
    const j = asJson(v);
    if (typeof v === 'string') return j !== undefined && j !== null && typeof j === 'object' ? 'json:' + JSON.stringify(skeleton(j, depth)) : 'string';
    if (v === null) return 'null';
    if (Array.isArray(v)) return v.length && depth > 0 ? ['array(' + v.length + ')', skeleton(v[0], depth - 1)] : 'array(' + v.length + ')';
    if (typeof v !== 'object') return typeof v;
    if (depth <= 0) return 'object';
    const o = {};
    Object.keys(v).slice(0, 20).forEach((k) => { o[k] = skeleton(v[k], depth - 1); });
    return o;
  }

  function shapeOf(result) {
    const s = JSON.stringify(skeleton(result, 5));
    return s.length > 700 ? s.slice(0, 700) + '...' : s;
  }

  function unwrap(result, accept, what) {
    const ok = accept || ((c) => c && typeof c === 'object' && !Array.isArray(c));
    const hit = candidates(result, [], 0).find(ok);
    if (hit === undefined) throw new JiraError('unexpected_shape', (what || 'Jira returned an empty or unknown response.') + ' Shape: ' + shapeOf(result));
    return hit;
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

  function hostOf(v) {
    return str(v).trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').toLowerCase();
  }

  function isHostLike(v) {
    return v.includes('.') || /^https?:/i.test(v);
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
    const v = unwrap(result, (c) => c && nodesOf(c), 'Search response has no issues list (expected issues[] or issues.nodes[]).');
    const list = nodesOf(v);
    const info = v.issues && !Array.isArray(v.issues) ? v.issues.pageInfo : null;
    let next = null;
    if (info && info.hasNextPage === true) {
      if (typeof info.endCursor !== 'string' || !info.endCursor) throw new JiraError('unexpected_shape', 'Search says more pages exist but gave no cursor.');
      next = info.endCursor;
    } else if (v.isLast === false && v.nextPageToken) next = v.nextPageToken;
    return { issues: list.map((i) => parseIssue(i, site)), next };
  }

  function nodesOf(v) {
    return v && Array.isArray(v.issues) ? v.issues : v.issues && Array.isArray(v.issues.nodes) ? v.issues.nodes : null;
  }

  function parseSingle(result, site) {
    const v = unwrap(result, (c) => c && !Array.isArray(c) && (c.key || nodesOf(c)), 'Issue response has no issue (expected key or issues.nodes[1]).');
    if (v.key) return parseIssue(v, site);
    const list = nodesOf(v);
    if (list.length !== 1) throw new JiraError('unexpected_shape', 'Issue response must contain exactly one issue (key or issues.nodes[1]).');
    return parseIssue(list[0], site);
  }

  function parseResources(result) {
    const v = unwrap(result, (c) => Array.isArray(c) || (c && Array.isArray(c.resources)), 'Resources response has no resources list.');
    const list = Array.isArray(v) ? v : v.resources;
    return list.filter((r) => r && (r.cloudId || r.id)).map((r) => ({ cloudId: str(r.cloudId || r.id), url: str(r.url) }));
  }

  function toLocalSubtask(issue) {
    return { id: 'jira-' + issue.key, source: 'jira', key: issue.key, title: issue.title, assignee: issue.assignee, refId: '', ts: null, notes: '', override: '' };
  }

  function parseImport(text, site) {
    let v;
    try { v = JSON.parse(text); } catch (e) { throw new JiraError('unexpected_shape', 'Pasted text is not valid JSON.'); }
    if (v && v.data && typeof v.data === 'object') v = v.data;
    const arr = Array.isArray(v) ? v : v && v.key ? [v] : v && typeof v === 'object' ? nodesOf(v) : null;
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
    let resolved = null;
    let serverChecked = false;
    async function ensureServer() {
      if (serverChecked) return;
      let hosts = null;
      if (typeof mcp.listTools === 'function') {
        try {
          const r = await mcp.listTools();
          const servers = r && Array.isArray(r.servers) ? r.servers : [];
          hosts = servers.filter((x) => x && x.kind !== 'artifact' && Array.isArray(x.tools) && x.tools.some((t) => t && t.name === 'searchJiraIssuesUsingJql')).map((x) => x.server);
        } catch (e) { hosts = null; }
      }
      if (hosts && hosts.length === 0) throw new JiraError('not_connected', 'No connected server offers the Jira read tools. Connect the Jira connector and reload.');
      if (hosts && !hosts.includes('Atlassian MCP')) throw new JiraError('server_renamed', 'Jira tools are offered by a server named differently from the one this page declares. The page declaration needs updating.');
      serverChecked = true;
    }
    function okResult(res, tool) {
      if (res && res.isError) throw new JiraError('tool_error', 'Jira tool ' + tool + ' returned an error.');
      return res;
    }
    async function accessibleSites() {
      const res = okResult(await mcp.callTool('Atlassian MCP', 'getAccessibleAtlassianResources', {}), 'getAccessibleAtlassianResources');
      return parseResources(res);
    }
    async function cloudId() {
      await ensureServer();
      const site = str(getSite()).trim();
      if (isHostLike(site)) {
        if (resolved && resolved.site === site) return resolved.cloudId;
        const host = hostOf(site);
        const hit = (await accessibleSites()).find((r) => hostOf(r.url) === host);
        if (!hit) throw new JiraError('site_not_found', 'The Jira site was not found among the accessible Jira sites. Check the Jira site in Settings.');
        resolved = { site, cloudId: hit.cloudId };
        return hit.cloudId;
      }
      if (site) return site;
      if (cloud) return cloud.cloudId;
      const list = await accessibleSites();
      if (list.length === 0) throw new JiraError('no_site', 'No Jira site is accessible. Set the Jira site in Settings.');
      if (list.length > 1) throw new JiraError('ambiguous_site', 'Several Jira sites are accessible. Set the Jira site in Settings.');
      cloud = list[0];
      return cloud.cloudId;
    }
    async function search(jql, token) {
      const id = await cloudId();
      const input = { cloudId: id, jql, view: 'evidence', maxResults: 100 };
      if (token) input.nextPageToken = token;
      const res = okResult(await mcp.callTool('Atlassian MCP', 'searchJiraIssuesUsingJql', input), 'searchJiraIssuesUsingJql');
      return parseSearch(res, getSite() || (cloud && cloud.url) || id);
    }
    async function searchAll(jql) {
      let all = [], token = null;
      const seen = new Set();
      let truncated = false;
      for (let page = 0; page < 5; page++) {
        const r = await search(jql, token);
        all = all.concat(r.issues.filter((i) => !seen.has(i.key) && seen.add(i.key)));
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
        const res = okResult(await mcp.callTool('Atlassian MCP', 'getJiraIssue', { cloudId: id, issueIdOrKey: key, view: 'evidence' }), 'getJiraIssue');
        return parseSingle(res, getSite() || (cloud && cloud.url) || id);
      },
    };
  }

  const api = { JiraError, unwrap, parseIssue, parseSearch, parseSingle, parseResources, parseImport, toLocalSubtask, buildSprintJql, classify, createClient, siteUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Jira = api;
})(typeof window !== 'undefined' ? window : globalThis);
