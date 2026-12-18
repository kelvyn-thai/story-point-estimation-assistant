const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('../src/jira.js');

const issue = (over) => Object.assign({
  key: 'DEMO-1',
  fields: {
    summary: 'Demo migration',
    description: 'Intro\n\n### Why\n\nbecause\n\n### Acceptance criteria\n\n* builds pass\n* smoke test\n\n### References\n\nlinks',
    status: { name: 'TODO' },
    assignee: { accountId: 'x', displayName: 'Demo User' },
    issuetype: { name: 'Work' },
    customFields: {
      'Story Points': { id: 'customfield_1', value: 5 },
      Sprint: { id: 'customfield_2', value: [{ id: 1, name: 'Demo SP1', state: 'future' }, { id: 2, name: 'Demo SP0', state: 'active' }] },
    },
    issuelinks: [{ type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' }, outwardIssue: { key: 'DEMO-9', fields: { summary: 'Other' } } }],
  },
}, over || {});

const wrap = (data) => ({ payload: JSON.stringify({ data }) });

test('parseIssue maps key fields, sprint, SP, acceptance criteria, links, url', () => {
  const t = J.parseIssue(issue(), 'demo.example.com');
  assert.equal(t.key, 'DEMO-1');
  assert.equal(t.type, 'Work');
  assert.equal(t.assignee, 'Demo User');
  assert.equal(t.officialSP, 5);
  assert.equal(t.spFieldFound, true);
  assert.equal(t.sprint.name, 'Demo SP0');
  assert.match(t.acceptance, /builds pass/);
  assert.doesNotMatch(t.acceptance, /links/);
  assert.deepEqual(t.links, [{ key: 'DEMO-9', title: 'Other', relation: 'blocks' }]);
  assert.equal(t.url, 'https://demo.example.com/browse/DEMO-1');
});

test('missing Story Points field is reported as not found, not zero', () => {
  const i = issue();
  delete i.fields.customFields['Story Points'];
  const t = J.parseIssue(i, '');
  assert.equal(t.officialSP, null);
  assert.equal(t.spFieldFound, false);
  assert.equal(t.url, '');
});

test('Story Points field present but empty is found with null value', () => {
  const i = issue();
  i.fields.customFields['Story Points'] = { id: 'c', value: null };
  const t = J.parseIssue(i, '');
  assert.equal(t.spFieldFound, true);
  assert.equal(t.officialSP, null);
});

test('differently named point field is still discovered', () => {
  const i = issue();
  delete i.fields.customFields['Story Points'];
  i.fields.customFields['Story point estimate'] = { id: 'c', value: 3 };
  assert.equal(J.parseIssue(i, '').officialSP, 3);
});

test('missing links, subtasks, assignee and description do not throw', () => {
  const t = J.parseIssue({ key: 'D-2', fields: { summary: 's' } }, '');
  assert.deepEqual(t.links, []);
  assert.equal(t.assignee, '');
  assert.equal(t.acceptance, '');
  assert.equal(t.sprint, null);
});

test('malformed issue and responses fail closed', () => {
  assert.throws(() => J.parseIssue({}), { code: 'unexpected_shape' });
  assert.throws(() => J.parseSearch({ payload: 'not json' }), { code: 'unexpected_shape' });
  assert.throws(() => J.parseSearch(wrap({})), { code: 'unexpected_shape' });
  assert.throws(() => J.parseSearch({}), { code: 'unexpected_shape' });
});

test('parseSearch handles payload as string, object and content text; empty sprint', () => {
  assert.equal(J.parseSearch(wrap({ issues: [issue()], isLast: true })).issues.length, 1);
  assert.equal(J.parseSearch({ payload: { issues: [] } }).issues.length, 0);
  assert.equal(J.parseSearch({ content: [{ type: 'text', text: JSON.stringify({ data: { issues: [issue()] } }) }] }).issues.length, 1);
  assert.equal(J.parseSearch(wrap({ issues: [], isLast: false, nextPageToken: 't' })).next, 't');
});

test('parseImport accepts single issue, search response, and rejects junk', () => {
  assert.equal(J.parseImport(JSON.stringify(issue())).length, 1);
  assert.equal(J.parseImport(JSON.stringify({ data: { issues: [issue(), issue({ key: 'DEMO-3' })] } })).length, 2);
  assert.throws(() => J.parseImport('{'), { code: 'unexpected_shape' });
  assert.throws(() => J.parseImport('{"x":1}'), { code: 'unexpected_shape' });
});

test('JQL builder quotes input and scopes to sprints and types', () => {
  const prefs = { project: 'DEMO', issueTypes: ['Story', 'Work'] };
  assert.equal(J.buildSprintJql(prefs, ''), 'project = "DEMO" AND sprint in (openSprints(), futureSprints()) AND issuetype in ("Story", "Work") ORDER BY updated DESC');
  assert.match(J.buildSprintJql(prefs, 'demo-12'), /key = "DEMO-12"/);
  assert.doesNotMatch(J.buildSprintJql(prefs, 'demo-12'), /issuetype/);
  assert.match(J.buildSprintJql(prefs, 'a"b'), /summary ~ "a\\"b"/);
});

test('classify maps auth failures and keeps other codes', () => {
  assert.equal(J.classify({ code: 'server_not_connected', message: 'x' }).code, 'not_connected');
  assert.equal(J.classify({ code: 'tool_error', message: 'boom' }).message, 'boom');
});

function fakeMcp(responses) {
  const calls = [];
  return {
    calls,
    async callTool(server, tool, input) {
      calls.push({ server, tool, input });
      const r = responses[tool];
      if (r instanceof Error) throw r;
      return r;
    },
  };
}

test('client: only read tools are ever called', async () => {
  const mcp = fakeMcp({
    getAccessibleAtlassianResources: wrap({ resources: [{ cloudId: 'cid', url: 'https://demo.example.com' }] }),
    searchJiraIssuesUsingJql: wrap({ issues: [issue()], isLast: true }),
    getJiraIssue: wrap(issue()),
  });
  const c = J.createClient(mcp, () => '');
  await c.loadIssues({ project: 'DEMO', issueTypes: [] }, '');
  await c.loadSubtasks('DEMO-1');
  await c.loadIssue('DEMO-1');
  const tools = new Set(mcp.calls.map((x) => x.tool));
  assert.deepEqual([...tools].sort(), ['getAccessibleAtlassianResources', 'getJiraIssue', 'searchJiraIssuesUsingJql']);
  assert.ok(mcp.calls.every((x) => /^(get|search)/.test(x.tool)));
});

test('client: request failure rejects; ambiguous or missing site fails closed', async () => {
  const boom = Object.assign(new Error('network down'), { code: 'tool_error' });
  await assert.rejects(J.createClient(fakeMcp({ searchJiraIssuesUsingJql: boom }), () => 'demo.example.com').loadIssues({}, ''), /network down/);
  await assert.rejects(J.createClient(fakeMcp({ getAccessibleAtlassianResources: wrap({ resources: [] }) }), () => '').loadIssues({}, ''), { code: 'no_site' });
  const two = wrap({ resources: [{ cloudId: 'a', url: 'u' }, { cloudId: 'b', url: 'v' }] });
  await assert.rejects(J.createClient(fakeMcp({ getAccessibleAtlassianResources: two }), () => '').loadIssues({}, ''), { code: 'ambiguous_site' });
});

test('client: pages through nextPageToken', async () => {
  let n = 0;
  const mcp = { async callTool() { n++; return wrap({ issues: [issue({ key: 'D-' + n })], isLast: n >= 3, nextPageToken: 'tok' }); } };
  const list = await J.createClient(mcp, () => 'demo.example.com').loadIssues({}, '');
  assert.equal(list.length, 3);
});

test('empty sprint returns an empty list', async () => {
  const mcp = fakeMcp({ searchJiraIssuesUsingJql: wrap({ issues: [], isLast: true }) });
  assert.equal((await J.createClient(mcp, () => 'demo.example.com').loadIssues({ project: 'DEMO' }, '')).length, 0);
});

test('object-form (ADF) descriptions become text, not [object Object]', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'World' }] }] };
  const t = J.parseIssue(issue({ fields: { summary: 's', description: adf } }), '');
  assert.match(t.description, /Hello/);
  assert.match(t.description, /World/);
  assert.doesNotMatch(t.description, /object Object/);
});

test('client uses the discovered cloud id and flags truncated pagination', async () => {
  const seen = [];
  const mcp = { async callTool(s, tool, input) {
    if (tool === 'getAccessibleAtlassianResources') return wrap({ resources: [{ cloudId: 'cid-1', url: 'https://demo.example.com' }] });
    seen.push(input.cloudId);
    return wrap({ issues: [issue()], isLast: false, nextPageToken: 't' });
  } };
  const list = await J.createClient(mcp, () => '').loadIssues({ project: 'DEMO' }, '');
  assert.equal(list.length, 5);
  assert.equal(list.truncated, true);
  assert.ok(seen.every((x) => x === 'cid-1'));
});

test('real-shaped subtask search result parses key, title, assignee, SP and parent', () => {
  const real = { data: { isLast: true, issues: [{ id: '1', key: 'DEMO-5', fields: { summary: 'Sub', status: { name: 'DONE' }, assignee: { accountId: 'x', displayName: 'Dev' }, issuetype: { name: 'Sub-task' }, parent: { key: 'DEMO-1' }, customFields: { 'Story Points': { id: 'customfield_1', value: 1 }, Sprint: { id: 'customfield_2', value: [{ id: 9, name: 'S', state: 'future' }] } } } }, { id: '2', key: 'DEMO-6', fields: { summary: 'Unassigned sub', issuetype: { name: 'Sub-task' }, parent: { key: 'DEMO-1' } } }] } };
  const r = J.parseSearch({ payload: JSON.stringify(real) }, '');
  assert.deepEqual(r.issues.map((i) => [i.key, i.assignee, i.parentKey]), [['DEMO-5', 'Dev', 'DEMO-1'], ['DEMO-6', '', 'DEMO-1']]);
  const locals = r.issues.map(J.toLocalSubtask);
  assert.deepEqual(locals.map((l) => l.id), ['jira-DEMO-5', 'jira-DEMO-6']);
  assert.ok(locals.every((l) => l.ts === null));
});
