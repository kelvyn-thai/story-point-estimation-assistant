(function () {
  const mode = new URLSearchParams(document.currentScript.src.split('?')[1]).get('mode') || 'ok';
  const calls = [];
  window.__calls = calls;
  const mem = {};
  const issue = (key, summary, type, assignee, sprint, sp) => ({
    id: key, key,
    fields: {
      summary, description: 'Synthetic ticket.\n\n### Acceptance criteria\n\n* Works\n* Tested\n', status: { name: 'To Do' }, assignee: assignee ? { displayName: assignee } : null,
      issuetype: { name: type },
      customFields: Object.assign({ Sprint: { value: [{ id: 1, name: sprint, state: sprint === 'SP1' ? 'active' : 'future' }] } }, sp === undefined ? {} : { 'Story Points': { value: sp } }),
      issuelinks: [{ type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' }, outwardIssue: { key: 'SYN-99', fields: { summary: 'Other work' } } }],
    },
  });
  const sub = (key, summary, parent) => issue(key, summary, 'Sub-task', key === 'SYN-12' ? '' : key === 'SYN-13' ? 'Dev Two' : 'Dev One', 'SP1', undefined);
  const data = {
    searchJiraIssuesUsingJql(input) {
      if (mode === 'fail') throw Object.assign(new Error('Jira is down'), { code: 'tool_error' });
      if (input.jql.startsWith('parent =')) return { issues: [sub('SYN-11', 'Sub one'), sub('SYN-12', 'Sub two'), sub('SYN-13', 'Sub three')], isLast: true };
      if (mode === 'empty') return { issues: [], isLast: true };
      return { issues: [issue('SYN-10', 'Synthetic migration', 'Work', 'Dev One', 'SP1', null), issue('SYN-20', 'Synthetic form', 'Story', 'Dev Two', 'SP2', 3), issue('SYN-30', 'Unassigned thing', 'Story', '', 'SP2')], isLast: true };
    },
    getAccessibleAtlassianResources() { return { resources: [{ cloudId: 'syn', url: 'https://syn.example.com' }] }; },
    getJiraIssue(input) { return issue(input.issueIdOrKey, 'Synthetic', 'Story', 'Dev One', 'SP1', 2); },
  };
  const ns = {
    mcp: mode === 'none' ? null : { async listTools() { return { servers: [{ server: 'Atlassian MCP', kind: 'mcp', tools: Object.keys(data).map((name) => ({ name })) }, { server: 'page-data', kind: 'artifact', tools: [{ name: 'searchJiraIssuesUsingJql' }] }] }; }, async callTool(server, tool, input) { calls.push({ server, tool }); const r = data[tool](input); return { payload: JSON.stringify({ data: r }) }; } },
    user: { async id() { return 'u_stub'; } },
    db: mode === 'nodb' ? null : {
      collection(p) { return { doc(id) { return { async get() { const v = mem[p + '/' + id]; return { exists: !!v, id, data: () => v }; }, async set(d) { mem[p + '/' + id] = JSON.parse(JSON.stringify(d)); }, async delete() { delete mem[p + '/' + id]; } }; }, async get() { return { docs: Object.keys(mem).filter((k) => k.startsWith(p + '/')).map((k) => ({ id: k.split('/').pop() })) }; } }; },
    },
  };
  const desktopMode = new URLSearchParams(location.search).get('desktop') || 'none';
  window.__installRequests = 0;
  if (desktopMode !== 'none') ns.desktop = { install: { async state() { return desktopMode === 'fail' ? 'available' : desktopMode; }, async request() { window.__installRequests += 1; console.log('desktop.install.request'); if (desktopMode === 'fail') throw new Error('install failed'); } } };
  window.__db = mem;
  window.claude = { use: async (name) => (name in ns ? ns[name] : null) };
})();
