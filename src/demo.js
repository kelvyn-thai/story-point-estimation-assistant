(function (root) {
  'use strict';

  const sub = (n, title, assignee) => ({ id: 'jira-DEMO-1' + n, source: 'jira', key: 'DEMO-1' + n, title, assignee, refId: '', ts: null, notes: '', override: '' });

  const tickets = [
    {
      key: 'DEMO-101', title: 'Next.js 15 to 16 migration', type: 'Work', status: 'To Do', assignee: 'Demo Developer A',
      description: 'Illustrative demo data, not from Jira.\n\nUpgrade the sample store from Next.js 15 to 16 before the framework version reaches end of life.',
      acceptance: 'Production build passes in CI.\nStaging smoke test signed off.\nNo regression in login and checkout flows.',
      officialSP: null, spFieldFound: true, sprint: { id: 1, name: 'Sprint 1', state: 'active' }, sprints: [{ id: 1, name: 'Sprint 1', state: 'active' }],
      links: [{ key: 'DEMO-77', title: 'Security audit follow-ups', relation: 'relates to' }], url: '', source: 'demo',
      subtasks: [
        sub(1, 'Discovery & baseline', 'Demo Developer A'), sub(2, 'Dependency upgrade', 'Demo Developer A'), sub(3, 'Pages Router migration', 'Demo Developer A'),
        sub(4, 'Build compatibility', 'Demo Developer A'), sub(5, 'Regression testing', 'Demo Developer A'), sub(6, 'Rollout verification', 'Demo Developer A'),
      ],
    },
    {
      key: 'DEMO-102', title: 'Add filters to the orders listing', type: 'Story', status: 'To Do', assignee: 'Demo Developer A',
      description: 'Illustrative demo data. Add status and date filters to the orders table.', acceptance: 'Filters persist in the URL.',
      officialSP: 3, spFieldFound: true, sprint: { id: 1, name: 'Sprint 1', state: 'active' }, sprints: [{ id: 1, name: 'Sprint 1', state: 'active' }], links: [], url: '', source: 'demo', subtasks: [],
    },
    {
      key: 'DEMO-103', title: 'Refresh onboarding copy', type: 'Story', status: 'To Do', assignee: '',
      description: 'Illustrative demo data. Unassigned ticket.', acceptance: '', officialSP: null, spFieldFound: false,
      sprint: { id: 2, name: 'Sprint 2', state: 'future' }, sprints: [{ id: 2, name: 'Sprint 2', state: 'future' }], links: [], url: '', source: 'demo', subtasks: [],
    },
  ];

  const sampleTS = { 'jira-DEMO-11': [3, 'custom'], 'jira-DEMO-12': [5, 'Upgrade library version'], 'jira-DEMO-13': [8, 'Refactor large frontend code'], 'jira-DEMO-14': [5, 'Upgrade library version'], 'jira-DEMO-15': [5, 'custom'], 'jira-DEMO-16': [2, 'custom'] };

  root.Demo = { tickets, sampleTS };
})(window);
