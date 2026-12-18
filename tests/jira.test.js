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
  await assert.rejects(J.createClient(fakeMcp({ searchJiraIssuesUsingJql: boom }), () => 'c1').loadIssues({}, ''), /network down/);
  await assert.rejects(J.createClient(fakeMcp({ getAccessibleAtlassianResources: wrap({ resources: [] }) }), () => '').loadIssues({}, ''), { code: 'no_site' });
  const two = wrap({ resources: [{ cloudId: 'a', url: 'u' }, { cloudId: 'b', url: 'v' }] });
  await assert.rejects(J.createClient(fakeMcp({ getAccessibleAtlassianResources: two }), () => '').loadIssues({}, ''), { code: 'ambiguous_site' });
});

test('client: pages through nextPageToken', async () => {
  let n = 0;
  const mcp = { async callTool() { n++; return wrap({ issues: [issue({ key: 'D-' + n })], isLast: n >= 3, nextPageToken: 'tok' }); } };
  const list = await J.createClient(mcp, () => 'c1').loadIssues({}, '');
  assert.equal(list.length, 3);
});

test('empty sprint returns an empty list', async () => {
  const mcp = fakeMcp({ searchJiraIssuesUsingJql: wrap({ issues: [], isLast: true }) });
  assert.equal((await J.createClient(mcp, () => 'c1').loadIssues({ project: 'DEMO' }, '')).length, 0);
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
    return wrap({ issues: [issue({ key: 'DEMO-' + seen.length })], isLast: false, nextPageToken: 't' });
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

// Observed from the live Atlassian MCP (view: evidence): issues is an object, not an array. Values synthetic.
const nodesShape = (nodes, pageInfo) => ({ issues: { nodes, webUrl: 'https://demo.example.com/issues', pageInfo: pageInfo || { hasNextPage: false, endCursor: null } }, searchRefreshInputs: { jql: 'x', maxResults: 100, view: 'evidence' } });

test('live shape: issues.nodes with pageInfo parses, with and without data wrapper', () => {
  const body = nodesShape([issue(), issue({ key: 'DEMO-2' })]);
  for (const payload of [JSON.stringify(body), JSON.stringify({ data: body }), body]) {
    const r = J.parseSearch({ payload }, 'demo.example.com');
    assert.deepEqual(r.issues.map((i) => i.key), ['DEMO-1', 'DEMO-2']);
    assert.equal(r.next, null);
  }
});

test('live shape: empty nodes is an empty list (parent with no subtasks)', () => {
  assert.equal(J.parseSearch({ payload: JSON.stringify(nodesShape([])) }).issues.length, 0);
});

test('live shape: hasNextPage uses endCursor; missing cursor fails closed', () => {
  assert.equal(J.parseSearch({ payload: JSON.stringify(nodesShape([issue()], { hasNextPage: true, endCursor: 'c1' })) }).next, 'c1');
  assert.throws(() => J.parseSearch({ payload: JSON.stringify(nodesShape([issue()], { hasNextPage: true, endCursor: null })) }), { code: 'unexpected_shape' });
});

test('live shape: issues that is neither array nor {nodes[]} is rejected', () => {
  for (const issues of [{}, { nodes: 'x' }, 'x', 5, null]) assert.throws(() => J.parseSearch({ payload: JSON.stringify({ issues }) }), { code: 'unexpected_shape' });
});

test('live shape: node without key/fields is rejected, not skipped', () => {
  assert.throws(() => J.parseSearch({ payload: JSON.stringify(nodesShape([{ id: '1' }])) }), { code: 'unexpected_shape' });
});

// Observed from live getJiraIssue (view: evidence): one node wrapped in issues.nodes, no pageInfo. Values synthetic.
const liveIssue = () => issue({ fields: { summary: 'Live shape', issuetype: { name: 'Work', subtask: false }, status: { name: 'TODO' }, assignee: null, subtasks: [], issuelinks: [], customFields: { Team: { id: 'customfield_1', value: { name: 'T' } }, Rank: { id: 'customfield_2', value: '0|x' }, Sprint: { id: 'customfield_3', value: [{ id: 3319, name: 'S139', state: 'future', boardId: 222 }] } } } });

test('parseSingle: live getJiraIssue wrapper, bare issue, and data wrapper', () => {
  for (const body of [{ issues: { nodes: [liveIssue()] } }, liveIssue(), { data: liveIssue() }]) {
    const t = J.parseSingle({ payload: JSON.stringify(body) }, 'demo.example.com');
    assert.equal(t.key, 'DEMO-1');
    assert.equal(t.sprint.name, 'S139');
    assert.equal(t.sprint.state, 'future');
    assert.equal(t.spFieldFound, false);
    assert.equal(t.officialSP, null);
  }
});

test('parseSingle: zero or several nodes and junk fail closed', () => {
  for (const body of [{ issues: { nodes: [] } }, { issues: { nodes: [liveIssue(), liveIssue()] } }, { issues: {} }, { x: 1 }]) assert.throws(() => J.parseSingle({ payload: JSON.stringify(body) }), { code: 'unexpected_shape' });
});

test('client.loadIssue handles the live getJiraIssue shape', async () => {
  const mcp = fakeMcp({ getJiraIssue: { payload: JSON.stringify({ issues: { nodes: [liveIssue()] } }) } });
  assert.equal((await J.createClient(mcp, () => 'c1').loadIssue('DEMO-1')).key, 'DEMO-1');
});

test('customFields: Story Points {id,value}, Sprint array with boardId, parent {id,key,fields} all parse', () => {
  const sub = { id: '9', key: 'DEMO-7', fields: { summary: 'Sub', issuetype: { name: 'Sub-task', subtask: true }, parent: { id: '1', key: 'DEMO-1', fields: { summary: 'P' } }, customFields: { 'Story Points': { id: 'customfield_11991', value: 1 }, Sprint: { id: 'customfield_10003', value: [{ id: 3287, name: 'S138', state: 'future', boardId: 222 }] } } } };
  const t = J.parseSearch({ payload: JSON.stringify(nodesShape([sub])) }).issues[0];
  assert.equal(t.officialSP, 1);
  assert.equal(t.spFieldFound, true);
  assert.equal(t.parentKey, 'DEMO-1');
  assert.equal(t.sprint.name, 'S138');
});

test('parseImport accepts the live issues.nodes shape', () => {
  assert.equal(J.parseImport(JSON.stringify(nodesShape([issue(), issue({ key: 'DEMO-3' })]))).length, 2);
  assert.throws(() => J.parseImport(JSON.stringify({ issues: { nodes: 'x' } })), { code: 'unexpected_shape' });
});

const keysOf = (r) => J.parseSearch(r, 'demo.example.com').issues.map((i) => i.key);
const body = { issues: [issue()] };

test('tolerant parsing: structuredContent, text content, {result:{data}}, bare body, nested data', () => {
  for (const r of [
    { structuredContent: body },
    { structuredContent: { data: body } },
    { content: [{ type: 'text', text: JSON.stringify(body) }] },
    { content: [{ type: 'image' }, { type: 'text', text: JSON.stringify({ data: body }) }] },
    { result: { data: body } },
    { result: JSON.stringify(body) },
    { data: { data: body } },
    body,
  ]) assert.deepEqual(keysOf(r), ['DEMO-1']);
});

test('skeleton lists key names and types only and never leaks values', () => {
  const secret = 'TOP-SECRET-VALUE';
  const r = { weird: { name: secret, count: 3, list: [{ summary: secret }] }, content: [{ type: 'text', text: JSON.stringify({ note: secret }) }] };
  assert.throws(() => J.parseSearch(r), (e) => {
    assert.equal(e.code, 'unexpected_shape');
    assert.match(e.message, /Shape: /);
    assert.match(e.message, /weird/);
    assert.match(e.message, /number/);
    assert.match(e.message, /note/);
    assert.doesNotMatch(e.message, new RegExp(secret));
    return true;
  });
});

test('parseResources accepts a bare array, resources, id or cloudId', () => {
  assert.deepEqual(J.parseResources({ payload: JSON.stringify([{ id: 'abc', url: 'https://x.example.com' }]) }), [{ cloudId: 'abc', url: 'https://x.example.com' }]);
  assert.deepEqual(J.parseResources({ structuredContent: { resources: [{ cloudId: 'c1', url: '' }] } }), [{ cloudId: 'c1', url: '' }]);
  assert.throws(() => J.parseResources({ x: 1 }), /Shape: /);
});

const withTools = (mcp, servers, fail) => Object.assign(mcp, { async listTools() { if (fail) throw new Error('nope'); return { servers }; } });
const jiraServer = (name, kind) => ({ server: name, kind: kind || 'mcp', tools: [{ name: 'searchJiraIssuesUsingJql' }, { name: 'getJiraIssue' }] });
const okSearch = { payload: JSON.stringify({ issues: [issue()] }) };
const errResult = { isError: true, content: [{ type: 'text', text: 'SECRET-TICKET-TEXT DEMO-1' }] };

test('isError results throw a fixed tool_error without leaking the result text', async () => {
  for (const [tool, run] of [
    ['searchJiraIssuesUsingJql', (c) => c.loadIssues({}, 'x')],
    ['getAccessibleAtlassianResources', (c) => c.loadIssue('DEMO-1')],
    ['getJiraIssue', (c) => c.loadIssue('DEMO-1')],
  ]) {
    const responses = { getAccessibleAtlassianResources: { payload: JSON.stringify([{ id: 'c1', url: 'https://x.example.com' }]) }, searchJiraIssuesUsingJql: okSearch, getJiraIssue: okSearch };
    responses[tool] = errResult;
    const client = J.createClient(fakeMcp(responses), tool === 'getAccessibleAtlassianResources' ? () => '' : () => 'c1');
    await assert.rejects(run(client), (e) => {
      assert.equal(e.code, 'tool_error');
      assert.match(e.message, new RegExp(tool));
      assert.doesNotMatch(e.message, /SECRET|DEMO-1/);
      assert.equal(J.classify(e).code, 'tool_error');
      return true;
    });
  }
  assert.equal((await J.createClient(fakeMcp({ searchJiraIssuesUsingJql: okSearch }), () => 'c1').loadIssues({}, '')).length, 1);
});

test('server discovery: skips artifact servers, falls back when listTools is missing or throws', async () => {
  const ok = { searchJiraIssuesUsingJql: okSearch };
  assert.equal((await J.createClient(withTools(fakeMcp(ok), [jiraServer('Atlassian MCP')]), () => 'c1').loadIssues({}, '')).length, 1);
  assert.equal((await J.createClient(fakeMcp(ok), () => 'c1').loadIssues({}, '')).length, 1);
  assert.equal((await J.createClient(withTools(fakeMcp(ok), [], true), () => 'c1').loadIssues({}, '')).length, 1);
});

test('server discovery: nothing exposing the tool is not_connected, a renamed server is reported, no call is made', async () => {
  for (const [servers, code] of [[[], 'not_connected'], [[jiraServer('Atlassian MCP', 'artifact')], 'not_connected'], [[jiraServer('Other Jira')], 'server_renamed']]) {
    const mcp = withTools(fakeMcp({ searchJiraIssuesUsingJql: okSearch }), servers);
    await assert.rejects(J.createClient(mcp, () => 'c1').loadIssues({}, ''), { code });
    assert.equal(mcp.calls.length, 0);
  }
});

const sites = () => wrap({ resources: [{ cloudId: 'cid-a', url: 'https://alpha.example.com' }, { cloudId: 'cid-b', url: 'https://beta.example.com' }] });
const searchCloudIds = (mcp) => mcp.calls.filter((c) => c.tool === 'searchJiraIssuesUsingJql').map((c) => c.input.cloudId);
const siteMcp = () => fakeMcp({ getAccessibleAtlassianResources: sites(), searchJiraIssuesUsingJql: okSearch });

test('site: hostname is resolved to the matching cloud id and cached', async () => {
  const mcp = siteMcp();
  const c = J.createClient(mcp, () => 'Beta.Example.com');
  const list = await c.loadIssues({}, '');
  await c.loadSubtasks('DEMO-1');
  assert.deepEqual(searchCloudIds(mcp), ['cid-b', 'cid-b']);
  assert.equal(mcp.calls.filter((x) => x.tool === 'getAccessibleAtlassianResources').length, 1);
  assert.match(list[0].url, /^https:\/\/beta\.example\.com\/browse\//i);
});

test('site: scheme and trailing slash are ignored when matching the host', async () => {
  const mcp = siteMcp();
  await J.createClient(mcp, () => 'https://alpha.example.com/').loadIssues({}, '');
  assert.deepEqual(searchCloudIds(mcp), ['cid-a']);
});

test('site: unknown hostname fails with site_not_found and sends no search', async () => {
  const mcp = siteMcp();
  await assert.rejects(J.createClient(mcp, () => 'your-team.atlassian.net').loadIssues({}, ''), { code: 'site_not_found' });
  assert.deepEqual(searchCloudIds(mcp), []);
});

test('site: a plain cloud id is used directly without listing sites', async () => {
  const mcp = siteMcp();
  await J.createClient(mcp, () => '0b7c1a52-1111-4222-8333-444455556666').loadIssues({}, '');
  assert.deepEqual(searchCloudIds(mcp), ['0b7c1a52-1111-4222-8333-444455556666']);
  assert.equal(mcp.calls.some((x) => x.tool === 'getAccessibleAtlassianResources'), false);
});

test('site: blank falls back to the single accessible site', async () => {
  const one = fakeMcp({ getAccessibleAtlassianResources: wrap({ resources: [{ cloudId: 'cid-a', url: 'https://alpha.example.com' }] }), searchJiraIssuesUsingJql: okSearch });
  await J.createClient(one, () => '').loadIssues({}, '');
  assert.deepEqual(searchCloudIds(one), ['cid-a']);
});

test('searchAll drops repeated issue keys across pages and keeps first-seen order', async () => {
  const pages = [
    wrap({ issues: [issue({ key: 'D-1' }), issue({ key: 'D-2' }), issue({ key: 'D-1' })], isLast: false, nextPageToken: 't' }),
    wrap({ issues: [issue({ key: 'D-2' }), issue({ key: 'D-3' })], isLast: true }),
  ];
  let n = 0;
  const mcp = { async callTool() { return pages[n++]; } };
  const list = await J.createClient(mcp, () => 'c1').loadIssues({}, '');
  assert.deepEqual(list.map((i) => i.key), ['D-1', 'D-2', 'D-3']);
});
