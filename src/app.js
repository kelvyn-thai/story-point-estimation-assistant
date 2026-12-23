(function () {
  'use strict';
  const { h, clear, toast, copyText, openModal, openPopover, coin, icon } = UI;
  const C = Core;

  const S = {
    tab: 'estimation',
    navCollapsed: false,
    settings: C.defaultSettings(),
    drafts: {},
    tickets: [],
    ticketKey: null,
    mode: 'demo',
    jira: { status: 'idle', message: '' },
    filter: { sprint: '', assignee: '', type: '', query: '' },
    storage: { kind: 'none', state: '' },
    subtasksLoading: false,
    settingsLoaded: false,
  };
  let jiraClient = null;
  let refs = {};
  let activePopover = null;

  const store = Store.create((kind, state) => {
    S.storage = { kind, state: state || '' };
    const el = document.getElementById('storage-chip');
    if (el) paintStorageChip(el);
  });

  const ab = () => S.settings.framework.abbr || 'Coin';
  const U = (n) => C.unitLabel(ab(), Number(n));
  const val = (n, big, text) => h('span', { class: 'coin-val' }, coin(big), text || C.fmt(n) + ' ' + U(n));
  const lab = (text) => h('span', { class: 'coin-val' }, coin(), text);
  const ticket = () => S.tickets.find((t) => t.key === S.ticketKey) || null;
  const draftId = (key) => 'draft-' + String(key).replace(/[^A-Za-z0-9_-]/g, '_');
  const uid = () => 'l-' + Math.random().toString(36).slice(2, 9);

  function D() {
    const t = ticket();
    return t ? S.drafts[t.key] : null;
  }

  function saveSettings() {
    store.save('settings', () => ({ v: 1, settings: S.settings }));
  }

  function saveDraft(key) {
    if (!key) { const t = ticket(); key = t && t.key; }
    const d = key && S.drafts[key];
    if (!d) return;
    store.save(draftId(key), () => ({ v: 1, draft: d }));
  }

  function reconcileLoadedDrafts() {
    for (const key of Object.keys(S.drafts)) if (C.reconcileDraft(S.settings.framework, S.drafts[key])) saveDraft(key);
  }

  function paintStorageChip(el) {
    const { kind, state } = S.storage;
    const label = kind === 'artifact' ? 'Private Artifact storage' : kind === 'browser' ? 'This browser only' : 'Not saved';
    const suffix = state === 'saving' ? ' · saving…' : state === 'saved' ? ' · saved' : state === 'error' ? ' · save failed' : '';
    el.textContent = label + suffix;
    el.className = 'chip ' + (kind === 'none' || state === 'error' ? 'warn' : kind === 'artifact' ? 'live' : 'draft');
    el.title = kind === 'artifact' ? 'Settings and drafts are saved per user in Artifact storage (read-only Jira, no credentials stored).'
      : kind === 'browser' ? 'Artifact storage is unavailable in this view. Drafts stay in this browser only and are not shared across devices.'
      : 'No storage is available. Your edits are lost when you close the page.';
  }

  function newDraft() {
    return Store.normalizeDraft(null);
  }

  function seedDemoDraft(t) {
    const d = newDraft();
    d.subtasks = (t.subtasks || []).map((s) => {
      const sample = Demo.sampleTS[s.id];
      const copy = Object.assign({}, s);
      if (sample) {
        const ref = C.defaultFramework().refs;
        const refId = sample[1] === 'custom' ? C.CUSTOM_REF : (ref.find((r) => r.task === sample[1]) || {}).id || '';
        copy.ts = sample[0];
        copy.refId = refId === '' ? C.CUSTOM_REF : refId;
        if (copy.refId === C.CUSTOM_REF) copy.notes = 'Illustrative demo assessment.';
      }
      return copy;
    });
    return d;
  }

  async function ensureDraft(t) {
    if (S.drafts[t.key]) return;
    let d = null;
    try {
      const saved = await store.read(draftId(t.key));
      if (saved && saved.draft) d = Store.normalizeDraft(saved.draft);
    } catch (e) { d = null; }
    if (!d) d = t.source === 'demo' ? seedDemoDraft(t) : newDraft();
    C.reconcileDraft(S.settings.framework, d);
    S.drafts[t.key] = d;
  }

  function mergeSubtasks(t, list) {
    const d = S.drafts[t.key];
    const have = new Map(d.subtasks.filter((s) => s.key).map((s) => [s.key, s]));
    let added = 0;
    for (const s of list) {
      const existing = have.get(s.key);
      if (existing) {
        existing.title = s.title;
        existing.assignee = s.assignee;
        continue;
      }
      const copy = Object.assign({}, s);
      d.subtasks.push(copy);
      if (copy.key) have.set(copy.key, copy);
      added++;
    }
    return added;
  }

  function sprintOptions() {
    const map = new Map();
    for (const t of S.tickets) for (const sp of t.sprints && t.sprints.length ? t.sprints : t.sprint ? [t.sprint] : []) map.set(sp.name, sp);
    const rank = { active: 0, future: 1 };
    return [...map.values()].sort((a, b) => (rank[a.state] ?? 2) - (rank[b.state] ?? 2) || a.name.localeCompare(b.name));
  }

  function inSprint(t, name) { return !name || (t.sprints || []).some((s) => s.name === name) || (t.sprint && t.sprint.name === name); }

  function visibleTickets() {
    const f = S.filter, q = f.query.trim().toLowerCase();
    return S.tickets.filter((t) => inSprint(t, f.sprint)
      && (!f.assignee || (f.assignee === '__none__' ? !t.assignee : t.assignee === f.assignee))
      && (!f.type || t.type === f.type)
      && (!q || t.key.toLowerCase().includes(q) || t.title.toLowerCase().includes(q)));
  }

  async function selectTicket(key) {
    S.ticketKey = key;
    const t = ticket();
    if (t) await ensureDraft(t);
    renderMain();
    if (t && S.mode === 'live' && !t.subtasksLoaded) loadLiveSubtasks(t);
  }

  async function loadLiveSubtasks(t) {
    if (!jiraClient) return;
    S.subtasksLoading = true;
    renderMain();
    try {
      t.subtasks = (await jiraClient.loadSubtasks(t.key)).map(Jira.toLocalSubtask);
      t.subtasksLoaded = true;
      t.subtasksError = '';
      await ensureDraft(t);
      if (mergeSubtasks(t, t.subtasks)) saveDraft();
    } catch (e) {
      t.subtasksError = Jira.classify(e).message;
    }
    S.subtasksLoading = false;
    if (ticket() === t) renderMain();
  }

  async function connectJira(opts) {
    const query = (opts && opts.query) || '';
    if (!S.settings.jira.project && !query) {
      S.jira = { status: 'error', code: 'no_project', message: 'Set a default Jira project key in Settings, or search by issue key, then refresh.' };
      renderMain();
      return;
    }
    S.jira = { status: 'loading', message: '' };
    renderMain();
    try {
      if (!window.claude || !window.claude.use) throw new Jira.JiraError('no_runtime', 'Artifact runtime is not available.');
      const mcp = await window.claude.use('mcp');
      if (!mcp) throw new Jira.JiraError('no_mcp', 'Jira connector is not available in this view.');
      jiraClient = Jira.createClient(mcp, () => S.settings.jira.site);
      const list = await jiraClient.loadIssues(S.settings.jira, query);
      const keep = S.tickets.filter((t) => t.source !== 'live' && t.source !== 'demo');
      if (S.mode !== 'live' || !query) S.tickets = keep;
      for (const it of list) {
        it.source = 'live';
        const i = S.tickets.findIndex((t) => t.key === it.key);
        if (i >= 0) S.tickets[i] = it; else S.tickets.push(it);
      }
      S.mode = 'live';
      S.jira = { status: 'ready', message: list.truncated ? 'Showing the first 500 matching issues. Narrow the project, sprint or issue types, or search by key.' : list.length ? '' : 'No matching issues. Check the project and issue types in Settings, or search by key.' };
      if (!ticket()) S.ticketKey = null;
      if (S.ticketKey && !S.tickets.some((t) => t.key === S.ticketKey)) S.ticketKey = null;
      if (!S.filter.sprint && S.settings.jira.sprint) S.filter.sprint = S.settings.jira.sprint;
      if (!S.filter.assignee && S.settings.jira.assignee) S.filter.assignee = S.settings.jira.assignee;
      const first = visibleTickets()[0];
      if (!S.ticketKey && first) { await selectTicket(first.key); return; }
      if (S.ticketKey && ticket() && !query) { renderMain(); loadLiveSubtasks(ticket()); return; }
    } catch (e) {
      const err = Jira.classify(e);
      const unavailable = ['no_runtime', 'no_mcp', 'not_connected', 'server_not_connected', 'server_renamed', 'site_not_found'].includes(err.code);
      S.jira = { status: 'error', message: unavailable ? 'Jira is not connected in this view. Showing demo data. Use “Import ticket” for a manual or pasted-JSON workflow.' : 'Jira request failed: ' + err.message };
      if (!S.tickets.length) loadDemo();
    }
    renderMain();
  }

  function loadDemo() {
    S.mode = 'demo';
    S.tickets = Demo.tickets.map((t) => Object.assign({}, t, { subtasks: t.subtasks.map((s) => Object.assign({}, s)) }));
  }

  function chipSource(src) {
    const label = { live: 'Live Jira data', imported: 'Imported Jira data', demo: 'Demo data', manual: 'Manual entry' }[src] || src;
    return h('span', { class: 'chip ' + (src === 'manual' ? 'draft' : src) }, label);
  }

  function field(label, control, id) { return h('div', { class: 'field' }, h('label', { for: id }, label), control); }

  function optionList(opts, value) {
    return opts.map((o) => h('option', { value: o.value, selected: String(o.value) === String(value) }, o.label));
  }

  const installBtn = h('button', { class: 'btn small', type: 'button', id: 'install', title: 'Install as an app', hidden: true }, 'Install as an app');
  const installNote = h('p', { class: 'muted install-note', id: 'install-note', hidden: true });
  const installRow = h('div', { class: 'install-row', hidden: true }, installBtn, installNote);

  async function offerInstall() {
    try {
      const desktop = await window.claude?.use?.('desktop');
      if (!desktop?.install || desktop.fs) return;
      const state = await desktop.install.state();
      if (state === 'installed') {
        installNote.textContent = 'Running as installed app';
        installNote.hidden = false;
        installRow.hidden = false;
      } else if (state === 'available') {
        installBtn.onclick = async () => {
          installBtn.disabled = true;
          installNote.hidden = true;
          try { await desktop.install.request(); } catch (e) {
            installNote.textContent = 'Install failed. Try again from the Claude desktop app.';
            installNote.hidden = false;
          }
          installBtn.disabled = false;
        };
        installBtn.hidden = false;
        installRow.hidden = false;
      }
    } catch (e) { installRow.hidden = true; }
  }

  // Below 800px the rail is a horizontal bar (see styles.css); the tablist says so.
  const narrow = window.matchMedia('(max-width: 800px)');
  narrow.addEventListener('change', () => document.getElementById('tablist')?.setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical'));

  function renderShell() {
    const app = document.getElementById('app');
    clear(app);
    const ids = ['estimation', 'settings'];
    const select = (id, focus) => { if (S.tab === id) return; S.tab = id; history.replaceState(null, '', '#' + id); renderShell(); if (focus) document.getElementById('tab-' + id).focus(); };
    const onKey = (e) => {
      const i = ids.indexOf(S.tab);
      const to = { ArrowDown: ids[(i + 1) % ids.length], ArrowRight: ids[(i + 1) % ids.length], ArrowUp: ids[(i + ids.length - 1) % ids.length], ArrowLeft: ids[(i + ids.length - 1) % ids.length], Home: ids[0], End: ids[ids.length - 1] }[e.key];
      if (!to) return;
      e.preventDefault();
      if (to === S.tab) document.getElementById('tab-' + to).focus(); else select(to, true);
    };
    const tab = (id, label, ico) => h('button', { role: 'tab', type: 'button', id: 'tab-' + id, title: label, 'aria-label': label, 'aria-selected': S.tab === id ? 'true' : 'false', tabindex: S.tab === id ? '0' : '-1', 'aria-controls': 'panel', onclick: () => select(id), onkeydown: onKey }, icon(ico), h('span', { class: 'nav-label' }, label));
    const toggle = h('button', { class: 'nav-toggle icon-btn', type: 'button', id: 'nav-toggle', 'aria-controls': 'side-nav', 'aria-expanded': String(!S.navCollapsed), 'aria-label': 'Collapse navigation', title: 'Collapse navigation',
      onclick: () => { S.navCollapsed = !S.navCollapsed; paintNav(); store.save('ui', () => ({ v: 1, navCollapsed: S.navCollapsed })); } }, icon('panel'));
    app.append(h('div', { class: 'shell' + (S.navCollapsed ? ' collapsed' : '') },
      h('aside', { class: 'sidebar', id: 'side-nav', 'aria-label': 'Estimation Assistant' },
        h('div', { class: 'side-top' }, icon('coins', 'ico logo'), h('div', { class: 'brand' }, 'Estimation Assistant'), toggle),
        h('nav', { class: 'nav', role: 'tablist', 'aria-label': 'Main', id: 'tablist', 'aria-orientation': narrow.matches ? 'horizontal' : 'vertical' }, tab('estimation', 'Estimation', 'calculator'), tab('settings', 'Settings', 'settings')),
        h('div', { class: 'rail-foot' }, installRow,
          h('footer', { class: 'ver' }, h('span', { class: 'ver-label' }, 'Version '), h('span', { id: 'app-version' }, 'v' + (window.APP_VERSION || 'unknown'))))),
      h('main', { class: 'main', id: 'panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + S.tab })));
    paintNav();
    renderMain();
  }

  function paintNav() {
    const shell = document.querySelector('.shell'), t = document.getElementById('nav-toggle');
    if (!shell || !t) return;
    shell.classList.toggle('collapsed', S.navCollapsed);
    t.setAttribute('aria-expanded', String(!S.navCollapsed));
    t.setAttribute('aria-label', S.navCollapsed ? 'Expand navigation' : 'Collapse navigation');
    t.title = t.getAttribute('aria-label');
  }

  function renderMain() {
    const main = document.getElementById('panel');
    if (!main) return;
    const keepScroll = window.scrollY;
    const focusId = main.contains(document.activeElement) && document.activeElement.id;
    clear(main);
    if (S.tab === 'settings') main.append(renderSettings());
    else main.append(renderEstimation());
    window.scrollTo(0, keepScroll);
    if (focusId) document.getElementById(focusId)?.focus();
  }

  // Jira status is read from existing state only; no extra connector call.
  function jiraChip() {
    const st = S.jira.status;
    // A missing project key is a setup hint, not a failed request: keep showing what the data is.
    const [cls, label] = st === 'loading' ? ['', 'Jira · loading…'] : st === 'error' && S.jira.code !== 'no_project' ? ['warn', 'Jira · error']
      : S.mode === 'live' ? ['live', 'Jira · live'] : S.mode === 'imported' ? ['imported', 'Jira · imported data'] : ['demo', 'Jira · demo data'];
    return h('span', { class: 'chip ' + cls, id: 'jira-chip' }, label);
  }

  function renderTopbar(title, lead, extraChip) {
    const storageChip = h('span', { id: 'storage-chip' });
    paintStorageChip(storageChip);
    const loading = S.jira.status === 'loading';
    // aria-disabled, not disabled, so keyboard focus stays on the button across the reload.
    return [h('div', { class: 'topbar' }, h('h1', null, title),
      h('div', { class: 'status', role: 'status' }, jiraChip(), extraChip, storageChip),
      h('button', { class: 'icon-btn', type: 'button', id: 'refresh', 'aria-label': 'Refresh', title: loading ? 'Loading from Jira…' : 'Refresh Jira data', 'aria-disabled': String(loading), onclick: () => { if (S.jira.status !== 'loading') connectJira(); } }, icon('refresh'))),
    h('p', { class: 'lead' }, lead),
    S.jira.status === 'error' || (S.jira.message && !loading)
      ? h('div', { class: 'banner ' + (S.jira.status === 'error' ? 'warn' : ''), role: 'status' }, h('span', null, S.jira.message),
        h('button', { class: 'btn small', type: 'button', onclick: () => { S.jira = { status: 'idle', message: '' }; renderMain(); } }, 'Dismiss'))
      : null].filter(Boolean);
  }

  function renderEstimation() {
    const t = ticket();
    const root = h('div');
    const src = t && t.source;
    root.append(...renderTopbar('Story estimation', 'Assess technical size before Planning Poker. Story Points here are a proposal; the team decides.',
      src === 'manual' || (src === 'imported' && S.mode !== 'imported') ? chipSource(src) : null));

    if (S.mode === 'demo' && S.jira.status !== 'error') {
      root.append(h('div', { class: 'banner' }, h('span', null, 'Showing illustrative demo data. Set a Jira project in Settings and press Refresh to load live tickets (read-only), or import a ticket.')));
    }

    root.append(renderSelectors());

    if (S.jira.status === 'loading') {
      root.append(h('div', { class: 'card' }, h('div', { class: 'skeleton' }), h('div', { class: 'skeleton', style: 'width:70%' }), h('p', { class: 'muted small' }, 'Loading from Jira…')));
      return root;
    }
    if (!t) {
      root.append(h('div', { class: 'card empty' }, h('h3', null, S.tickets.length ? 'No ticket matches these filters' : 'No tickets loaded'),
        h('p', { style: 'margin:6px 0 12px' }, S.tickets.length ? 'Change the sprint, assignee, type or search.' : 'Refresh from Jira, import a ticket, or load the demo data.'),
        h('div', { class: 'row-actions', style: 'justify-content:center' },
          h('button', { class: 'btn', type: 'button', onclick: () => connectJira() }, 'Refresh from Jira'),
          h('button', { class: 'btn', type: 'button', onclick: openImport }, 'Import ticket'),
          h('button', { class: 'btn', type: 'button', onclick: () => { loadDemo(); S.ticketKey = null; S.filter = { sprint: '', assignee: '', type: '', query: '' }; const f = visibleTickets()[0]; f ? selectTicket(f.key) : renderMain(); } }, 'Load demo data'))));
      return root;
    }

    refs.metrics = h('section', { class: 'metrics', 'aria-label': 'Summary' });
    refs.calc = h('aside', { class: 'card calc', 'aria-label': 'Estimate calculation' });
    refs.foot = h('tfoot');
    root.append(refs.metrics);
    root.append(h('div', { class: 'work' }, h('div', { class: 'stack' }, renderSubtaskCard(t), renderNoteCard(S.drafts[t.key])), refs.calc));
    root.append(h('div', { class: 'actions' },
      h('button', { class: 'btn', type: 'button', onclick: openFramework }, 'View sizing framework'),
      h('button', { class: 'btn', type: 'button', onclick: openExplain }, 'Explain estimation'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => openExport() }, 'Export report')));
    updateDerived();
    return root;
  }

  function renderSelectors() {
    const sprints = sprintOptions();
    const inS = S.tickets.filter((t) => inSprint(t, S.filter.sprint));
    const assignees = [...new Set(inS.map((t) => t.assignee).filter(Boolean))].sort();
    const hasUnassigned = inS.some((t) => !t.assignee);
    const types = [...new Set(S.tickets.map((t) => t.type).filter(Boolean))].sort();
    const rerender = () => renderMain();

    const sprintSel = h('select', { id: 'f-sprint', onchange: (e) => { S.filter.sprint = e.target.value; S.filter.assignee = ''; keepTicketOrFirst(); } },
      optionList([{ value: '', label: 'All sprints' }, ...sprints.map((s) => ({ value: s.name, label: s.name + (s.state === 'active' ? ' (current)' : s.state === 'future' ? ' (upcoming)' : '') }))], S.filter.sprint));
    const asgSel = h('select', { id: 'f-assignee', onchange: (e) => { S.filter.assignee = e.target.value; keepTicketOrFirst(); } },
      optionList([{ value: '', label: 'All assignees' }, ...assignees.map((a) => ({ value: a, label: a })), ...(hasUnassigned ? [{ value: '__none__', label: 'Unassigned' }] : [])], S.filter.assignee));
    const tkSel = h('select', { id: 'f-ticket', onchange: (e) => selectTicket(e.target.value) });
    fillTicketSelect();

    const search = h('input', { type: 'search', id: 'f-q', value: S.filter.query, placeholder: 'Search key or title', 'aria-label': 'Search by issue key or title',
      onkeydown: (e) => { if (e.key === 'Enter') searchCommit(e.target.value); },
      oninput: (e) => { S.filter.query = e.target.value; fillTicketSelect(); } });
    const typeSel = h('select', { id: 'f-type', 'aria-label': 'Filter by issue type', onchange: (e) => { S.filter.type = e.target.value; keepTicketOrFirst(); } },
      optionList([{ value: '', label: 'All issue types' }, ...types.map((x) => ({ value: x, label: x }))], S.filter.type));

    function fillTicketSelect() {
      const v = visibleTickets(), active = ticket();
      const list = active && !v.includes(active) ? v.concat(active) : v;
      clear(tkSel);
      tkSel.disabled = !list.length;
      if (!list.length) { tkSel.append(h('option', { value: '' }, 'No tickets')); return; }
      if (!active) tkSel.append(h('option', { value: '', selected: true }, 'Select a ticket'));
      list.forEach((t) => tkSel.append(h('option', { value: t.key, selected: t.key === S.ticketKey }, t.key + ' · ' + t.title)));
    }
    async function searchCommit(q) {
      S.filter.query = q;
      if (S.mode === 'live' && /^[A-Za-z][A-Za-z0-9]+-\d+$/.test(q.trim()) && !S.tickets.some((t) => t.key.toLowerCase() === q.trim().toLowerCase())) { await connectJira({ query: q.trim() }); const hit = S.tickets.find((t) => t.key.toLowerCase() === q.trim().toLowerCase()); if (hit) { S.filter.sprint = ''; S.filter.assignee = ''; await selectTicket(hit.key); } return; }
      keepTicketOrFirst();
    }
    function keepTicketOrFirst() {
      const v = visibleTickets();
      if (!ticket() && v.length) selectTicket(v[0].key);
      else rerender();
    }

    return h('div', null,
      h('div', { class: 'selectors' }, field('Sprint', sprintSel, 'f-sprint'), field('Assignee', asgSel, 'f-assignee'), field('Ticket (Story / Work)', tkSel, 'f-ticket')),
      h('div', { class: 'filters' },
        h('div', { style: 'flex:1 1 220px;min-width:180px' }, search), h('div', { style: 'flex:0 1 180px' }, typeSel),
        h('button', { class: 'btn', type: 'button', onclick: openImport }, 'Import ticket')));
  }

  function renderSubtaskCard(t) {
    const d = S.drafts[t.key];
    const table = h('table', { class: 'subtasks' },
      h('thead', null, h('tr', null, h('th', { class: 'col-title' }, 'Subtask'), h('th', { class: 'col-assignee' }, 'Assignee'), h('th', { class: 'col-ref' }, 'Reference task'), h('th', { class: 'col-ts' }, lab(C.unitLabel(ab(), 2))), h('th', { class: 'col-act' }, 'Actions'))),
      refs.foot);
    const list = h('datalist', { id: 'assignee-options' });
    const renderRows = () => {
      table.querySelectorAll('tbody').forEach((x) => x.remove());
      if (!d.subtasks.length) refs.foot.before(h('tbody', null, h('tr', null, h('td', { colspan: '5', class: 'empty' }, 'No subtasks yet. Import the existing Jira subtasks or add a proposed one.'))));
      d.subtasks.forEach((st) => refs.foot.before(rowEl(st, d, renderRows)));
      list.replaceChildren(...['Unassigned', ...assigneeOptions(t, d)].map((v) => h('option', { value: v })));
    };
    renderRows();
    const importable = (t.subtasks || []).filter((s) => !d.subtasks.some((x) => x.key === s.key)).length;
    return h('section', { class: 'card', 'aria-label': 'Subtask assessment' },
      h('div', { class: 'card-head' }, h('h2', null, 'Subtask assessment'),
        h('div', { class: 'row-actions', style: 'margin:0' },
          h('button', { class: 'btn small', type: 'button', disabled: !importable, title: importable ? '' : 'No new Jira subtasks to import', onclick: () => { const n = mergeSubtasks(t, t.subtasks || []); saveDraft(); toast(n + ' Jira subtask(s) imported as unassessed'); renderMain(); } }, 'Import Jira subtasks' + (importable ? ' (' + importable + ')' : '')),
          h('button', { class: 'btn small', type: 'button', onclick: () => { const st = { id: uid(), source: 'local', key: '', title: '', assignee: t.assignee || '', refId: '', ts: null, notes: '', override: '' }; d.subtasks.push(st); saveDraft(); renderRows(); updateDerived(); const inp = table.querySelector('tbody:last-of-type input[data-f=title]'); if (inp) inp.focus(); } }, '+ Add subtask'))),
      h('div', { class: 'table-wrap' }, table), list,
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'Unassessed subtasks are not counted as zero. Nothing here is written back to Jira.'),
      t.subtasksError ? h('p', { class: 'err small' }, 'Jira subtasks could not be loaded: ' + t.subtasksError) : S.subtasksLoading ? h('p', { class: 'muted small' }, 'Loading Jira subtasks…') : null);
  }

  function renderNoteCard(d) {
    const max = Store.NOTE_MAX;
    const count = h('span', { class: 'muted small', id: 'est-note-count' }, d.estimationNote.length + '/' + max);
    const ta = h('textarea', { id: 'est-note', 'aria-describedby': 'est-note-count', maxlength: String(max), rows: '3', placeholder: 'Why this estimate? (optional) e.g. mostly UI work reusing the existing form; backend change is small.',
      oninput: (e) => { d.estimationNote = e.target.value.slice(0, max); count.textContent = d.estimationNote.length + '/' + max; saveDraft(); } }, d.estimationNote);
    return h('section', { class: 'card', 'aria-label': 'Estimation note' },
      h('div', { class: 'card-head' }, h('h2', null, h('label', { for: 'est-note' }, 'Estimation note')), count), ta);
  }

  const openNotes = new Set();

  function assigneeOptions(t, d) {
    const all = [t.assignee, ...S.tickets.map((x) => x.assignee), ...(t.subtasks || []).map((x) => x.assignee), ...d.subtasks.map((x) => x.assignee)];
    return [...new Set(all.filter(Boolean))].sort((x, y) => x.localeCompare(y));
  }

  function rowEl(st, d, rerenderAll) {
    const fw = S.settings.framework;
    const ro = st.source === 'jira';
    const tb = h('tbody', { 'data-id': st.id });
    const tr = h('tr');

    const rebuild = (focusSel) => { const n = rowEl(st, d, rerenderAll); tb.replaceWith(n); if (focusSel) { const f = n.querySelector(focusSel); if (f) f.focus(); } };
    const changed = () => { saveDraft(); updateDerived(); };

    const origin = ro ? h('span', { class: 'chip imported', title: 'Imported from Jira (read-only)' }, st.key) : h('span', { class: 'chip draft', title: 'Proposed here, not in Jira' }, 'Local');
    const title = ro ? h('div', { class: 'ro' }, st.title) : h('input', { type: 'text', value: st.title, placeholder: 'Subtask title', 'aria-label': 'Subtask title', 'data-f': 'title', oninput: (e) => { st.title = e.target.value; changed(); } });

    const options = assigneeOptions(ticket(), d);
    const assignee = ro ? h('div', { class: 'ro' }, st.assignee || 'Unassigned') : h('input', { type: 'text', list: 'assignee-options', value: st.assignee || 'Unassigned', 'aria-label': 'Subtask assignee', placeholder: 'Search assignee',
      onfocus: (e) => e.target.select(),
      onchange: (e) => {
        const v = e.target.value.trim();
        const hit = v === '' || /^unassigned$/i.test(v) ? '' : options.find((o) => o.toLowerCase() === v.toLowerCase());
        if (hit === undefined) { toast('Pick an assignee from the list, or Unassigned.', 'warn'); e.target.value = st.assignee || 'Unassigned'; return; }
        st.assignee = hit; e.target.value = hit || 'Unassigned'; changed();
      } });

    const refSel = h('select', { 'aria-label': 'Reference task', 'data-f': 'ref', onchange: (e) => { st.refId = e.target.value; st.ts = C.reconcileTS(fw, st.refId, st.ts); changed(); rebuild('[data-f=ref]'); } },
      h('option', { value: '' }, 'Choose reference…'),
      ...fw.refs.map((r) => h('option', { value: r.id, selected: r.id === st.refId }, r.task + ' (' + r.values.join('/') + ')')),
      h('option', { value: C.CUSTOM_REF, selected: st.refId === C.CUSTOM_REF }, 'Custom assessment'));

    const allowed = C.allowedValues(fw, st.refId);
    const ts = C.toTS(st.ts);
    let tsCell;
    if (!st.refId) tsCell = h('span', { class: 'muted small' }, 'Pick a reference');
    else if (st.refId === C.CUSTOM_REF) tsCell = h('input', { type: 'number', min: '1', step: '1', value: ts === null ? '' : ts, 'aria-label': 'Technical Size', 'data-f': 'ts', placeholder: 'e.g. 5', oninput: (e) => { st.ts = C.toTS(e.target.value); changed(); } });
    else if (allowed.length === 1) tsCell = h('span', { class: 'ts-fixed mono coin-val', 'data-f': 'ts', title: 'Fixed by the reference task' }, coin(), allowed[0] + ' ' + U(allowed[0]));
    else tsCell = h('select', { 'aria-label': 'Technical Size', 'data-f': 'ts', onchange: (e) => { st.ts = C.toTS(e.target.value); changed(); } },
      h('option', { value: '' }, 'Unassessed'), ...allowed.map((v) => h('option', { value: v, selected: ts === v }, v + ' ' + U(v))));

    const notesRow = h('tr', { class: 'notes-row', hidden: !openNotes.has(st.id) }, h('td', { colspan: '5' },
      h('textarea', { 'aria-label': 'Assessment notes: reasoning, assumptions, risks', placeholder: 'Reasoning, assumptions, risks, dependencies', oninput: (e) => { st.notes = e.target.value; dot.hidden = !st.notes.trim(); saveDraft(); } }, st.notes)));
    notesRow.querySelector('textarea').value = st.notes;
    const dot = h('span', { class: 'dot', title: 'Has notes', hidden: !st.notes.trim() });
    const notesBtn = h('button', { class: 'btn small notes-btn', type: 'button', 'aria-label': 'Notes for ' + (st.title || 'subtask'), 'aria-expanded': String(openNotes.has(st.id)),
      title: 'Notes: reasoning, assumptions, risks', onclick: () => { const open = !openNotes.has(st.id); open ? openNotes.add(st.id) : openNotes.delete(st.id); notesRow.hidden = !open; notesBtn.setAttribute('aria-expanded', String(open)); if (open) notesRow.querySelector('textarea').focus(); } }, '📝', dot);

    const del = ro ? null
      : h('button', { class: 'btn small danger', type: 'button', title: 'Remove subtask', 'aria-label': 'Remove subtask ' + (st.title || ''), onclick: () => { d.subtasks = d.subtasks.filter((x) => x.id !== st.id); d.groups = d.groups.map((g) => Object.assign({}, g, { subtaskIds: g.subtaskIds.filter((i) => i !== st.id) })); openNotes.delete(st.id); saveDraft(); rerenderAll(); updateDerived(); } }, '✕');

    tr.append(h('td', null, h('div', { class: 'title-cell' }, origin, title)), h('td', null, assignee), h('td', null, refSel), h('td', null, tsCell.classList.contains('coin-val') ? tsCell : h('div', { class: 'coin-val' }, coin(), tsCell)), h('td', null, h('div', { class: 'act-cell' }, notesBtn, del)));
    tb.append(tr, notesRow);
    return tb;
  }

  function baselineCards(icons) {
    const cap = S.settings.capacity, n = Math.max(0, Math.min(20, Math.round(Number(cap.historicalSubtasks)) || 0));
    const wrap = h('div', { class: 'ts-cards' });
    for (let i = 0; i < n; i++) wrap.append(h('div', { class: 'ts-card' }, icons ? val(cap.avgTS, false, String(cap.avgTS)) : cap.avgTS + ' ' + U(cap.avgTS), h('small', null, String.fromCharCode(65 + (i % 26)))));
    if (Math.round(Number(cap.historicalSubtasks)) > 20) wrap.append(h('div', { class: 'ts-card' }, '+' + (Math.round(Number(cap.historicalSubtasks)) - 20)));
    return wrap;
  }

  function baselinePopoverBody() {
    const s = S.settings, r = C.compute(s, D() || { subtasks: [] });
    return h('div', null,
      h('p', { class: 'muted' }, '1 developer · 1 sprint'),
      s.capacity.historicalSubtasks > 0 && s.capacity.avgTS > 0 ? baselineCards(true) : h('p', { class: 'err' }, 'Set historical subtasks and average ' + ab() + ' per subtask in Settings.'),
      h('div', { class: 'formula-line' }, s.capacity.historicalSubtasks + ' subtasks × ' + s.capacity.avgTS + ' ' + U(s.capacity.avgTS) + ' = ' + C.fmt(r.baseline) + ' ' + U(r.baseline)),
      h('p', { class: 'muted small', style: 'margin:8px 0' }, 'Historical capacity reference, not a fixed delivery target.'),
      h('hr', { class: 'hr' }),
      h('h4', null, 'Story Point calibration'),
      h('p', { style: 'font-weight:700;margin-top:4px' }, s.calibration.refTS + ' ' + U(s.calibration.refTS) + ' ≈ ' + s.calibration.refSP + ' SP'),
      h('p', { class: 'muted small' }, (r.calibrationStatus === 'calibrated' ? 'Calibrated against team reference stories' : 'Initial assumption') + ' · editable in Settings'));
  }

  function updateDerived() {
    const t = ticket(), d = D();
    if (!t || !d || !refs.metrics) return;
    const r = C.compute(S.settings, d);
    const a = ab();
    clear(refs.metrics);
    refs.metrics.append(
      h('div', { class: 'card metric' }, h('div', { class: 'k' }, 'Total Technical Size'), h('div', { class: 'v mono' }, val(r.ts.total, true)),
        h('div', { class: 'sub' }, r.ts.assessed + ' assessed' + (r.ts.unassessed ? ' · ' + r.ts.unassessed + ' unassessed (not counted)' : ''))),
      h('div', { class: 'card metric' }, h('div', { class: 'k' }, 'Proposed Story Points'), h('div', { class: 'v mono' }, r.sp.value == null ? '—' : r.sp.value + ' SP'),
        r.partial ? h('div', { class: 'warn-pill' }, 'Partial estimation') : null,
        h('div', { class: 'sub' }, 'Proposal for Planning Poker, not the agreed estimate' + (r.sp.overridden ? ' · your override' : ''))),
      h('div', { class: 'card metric ' + (r.exceeds ? 'exceeds' : '') }, h('div', { class: 'k' }, 'Capacity utilization'),
        h('div', { class: 'v mono' }, r.util ? r.util.percent + '%' : 'n/a'),
        r.util ? (r.exceeds ? h('div', { class: 'warn-pill' }, '⚠ Exceeds sprint capacity' + (r.partial ? ' (partial)' : '')) : r.partial ? h('div', { class: 'warn-pill' }, 'Partial estimation: fit not confirmed') : h('div', { class: 'sub' }, 'Within available capacity'))
          : h('div', { class: 'sub' }, 'Available capacity is zero or not set'),
        h('div', { class: 'sub' }, 'vs ', val(r.capacity.available), ' available')));
    renderCalc(r, t, d);
    refs.foot && clear(refs.foot);
    refs.foot && refs.foot.append(h('tr', null, h('td', { colspan: '3' }, 'Total technical size'), h('td', { colspan: '2' }, val(r.ts.total), (r.ts.unassessed ? ' (+' + r.ts.unassessed + ' unassessed)' : ''))));
  }

  function renderCalc(r, t, d) {
    const cal = S.settings.calibration, a = ab();
    if (activePopover) activePopover.close(true);
    clear(refs.calc);
    const infoBtn = h('button', { class: 'info-btn', type: 'button', 'aria-label': 'About the reference baseline', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: () => {
      if (activePopover) { activePopover.close(); return; }
      activePopover = openPopover({ trigger: infoBtn, title: 'Capacity baseline', body: baselinePopoverBody(), onClose: () => { activePopover = null; } });
    } }, 'i');
    const ov = d.spOverride || { value: '' };
    const scale = C.cleanScale(cal.scale);
    const ovSel = h('select', { id: 'sp-override', 'aria-label': 'Proposed Story Points', class: r.sp.overridden ? 'chosen' : '', onchange: (e) => { d.spOverride = e.target.value ? { value: Number(e.target.value), reason: '' } : null; saveDraft(); updateDerived(); const f = document.getElementById('sp-override'); if (f) f.focus(); } },
      h('option', { value: '' }, 'Use suggestion' + (r.suggested == null ? '' : ' (' + r.suggested + ' SP)')), ...scale.map((v) => h('option', { value: v, selected: Number(ov.value) === v }, v + ' SP')));
    const capInput = h('input', { type: 'number', min: '0', step: '1', id: 'cap-override', 'aria-label': 'Available capacity override (' + a + ')', placeholder: C.fmt(r.baseline), value: d.capacityOverride === null || d.capacityOverride === undefined ? '' : d.capacityOverride,
      oninput: (e) => { d.capacityOverride = e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0); saveDraft(); updateDerived(); const f = document.getElementById('cap-override'); if (f) f.focus(); } });

    refs.calc.append(
      h('h2', null, 'Estimate calculation'),
      h('div', { class: 'row' }, h('span', { class: 'label-row' }, 'Reference baseline', infoBtn), h('strong', { class: 'mono coin-val' }, coin(), cal.refTS + ' ' + U(cal.refTS) + ' / ' + cal.refSP + ' SP')),
      ...(r.partial ? [h('div', { class: 'warn-pill', role: 'status' }, 'Partial estimation: ' + r.ts.assessed + ' of ' + (r.ts.assessed + r.ts.unassessed) + ' subtasks assessed')] : []),
      h('div', { class: 'formula mono', 'aria-label': 'Raw Story Point calculation' }, r.raw === null ? 'No calculation yet' : C.fmt(r.ts.total) + ' × (' + cal.refSP + ' / ' + cal.refTS + ') = ' + C.fmt(r.raw)),
      h('div', { class: 'row' }, h('div', null, h('div', { style: 'font-weight:600' }, 'Suggested Story Points'), h('div', { class: 'muted small' }, 'Nearest value on scale. Ties go to the higher value.')), h('span', { class: 'big-sp' }, r.suggested == null ? '—' : r.suggested + ' SP')),
      h('div', { class: 'stack', style: 'margin-top:6px' }, field('Proposed Story Points (your choice)', ovSel, 'sp-override')),
      h('hr', { class: 'hr' }),
      h('div', { class: 'row' }, h('span', null, 'Capacity utilization'), h('strong', { class: 'mono' }, r.util ? C.fmt(r.ts.total) + ' / ' + C.fmt(r.capacity.available) + ' = ' + r.util.percent + '%' : 'unavailable')),
      field(lab('Available capacity (' + C.unitLabel(a, 2) + ', blank = baseline)'), capInput, 'cap-override'),
      h('hr', { class: 'hr' }), splitSummary(r, d));
  }

  function splitSummary(r, d) {
    const a = ab();
    if (!r.split && !r.exceeds) return h('div', null, h('button', { class: 'btn small', type: 'button', onclick: openSplitEditor }, 'Split'));
    let rows, note;
    if (r.split) {
      rows = r.split.groups;
      note = r.split.check.ok ? h('p', { class: 'status-ok small' }, '✓ Reconciles with ' + C.fmt(r.split.check.original) + ' ' + U(r.split.check.original)) : h('p', { class: 'status-bad small' }, '⚠ Does not reconcile. Open the split editor.');
    } else {
      const ids = C.suggestSplit(d.subtasks, r.capacity.available);
      const groups = ids.map((x, i) => ({ id: 'tmp' + i, title: 'Work ' + (i + 1), subtaskIds: x }));
      rows = groups.length ? C.groupEstimates(d.subtasks, groups, S.settings.calibration) : [];
      note = h('p', { class: 'muted small' }, rows.length ? 'Starting point only. Review for independent delivery scope before using.' : 'No automatic grouping fits. Review the scope manually.');
    }
    return h('div', null, h('h3', null, 'Suggested split'),
      rows.length ? h('table', { class: 'split-table', 'aria-label': 'Suggested split' }, h('tbody', null, rows.map((g) => h('tr', null, h('td', null, h('strong', null, g.title)), h('td', { class: 'mono' }, val(g.ts)), h('td', { class: 'mono' }, spLabel(g)))))) : null,
      note,
      h('button', { class: 'btn small', type: 'button', style: 'margin-top:8px', onclick: openSplitEditor }, r.split ? 'Open split editor' : 'Review in split editor'));
  }

  function spLabel(g) {
    if (g.sp.overridden) return g.sp.value + ' SP (override)';
    if (g.suggested == null) return 'n/a';
    if (g.band && g.band.low !== g.band.high && g.raw !== g.band.low) return g.band.low + '–' + g.band.high + ' SP';
    return g.suggested + ' SP';
  }

  function openFramework() {
    const fw = S.settings.framework;
    const q = h('input', { type: 'search', placeholder: 'Filter reference tasks', 'aria-label': 'Filter reference tasks' });
    const tbody = h('tbody');
    const paint = () => {
      clear(tbody);
      const f = q.value.trim().toLowerCase();
      fw.refs.filter((r) => !f || (r.task + r.complexity + r.work).toLowerCase().includes(f)).forEach((r) => tbody.append(h('tr', null, h('td', null, r.task), h('td', null, r.complexity), h('td', null, r.work), h('td', { class: 'mono' }, r.values.join(' or ')))));
    };
    q.addEventListener('input', paint);
    paint();
    openModal({
      title: fw.name, wide: true, focus: 'input',
      body: h('div', null, h('p', { class: 'muted', style: 'margin-bottom:10px' }, fw.measurement + ' (' + fw.abbr + ') is an internal sizing metric. Story Points stay the team-agreed estimate.'), q,
        h('div', { class: 'table-wrap', style: 'margin-top:10px' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Task'), h('th', null, 'Complexity'), h('th', null, 'Amount of work'), h('th', null, fw.abbr))), tbody))),
      footer: [h('button', { class: 'btn', type: 'button', onclick: () => openExport('framework') }, 'Export framework'), h('span', { class: 'muted small', style: 'margin-right:auto' }, 'Edit the framework in Settings.')],
    });
  }

  function explainNode() {
    const t = ticket(), d = D(), s = S.settings, r = C.compute(s, d), a = ab();
    const sec = (n, title, ...kids) => h('section', { class: 'section' }, h('h3', null, h('span', { class: 'n' }, n + '.'), title), ...kids);
    const cal = s.calibration;
    const wrap = h('div');
    if (t.source === 'demo') wrap.append(h('div', { class: 'banner' }, 'Illustrative data, not verified through Jira.'));
    wrap.append(
      sec(1, 'Jira context', h('p', null, h('strong', null, t.key), ' · ', t.title), h('p', { class: 'muted' }, 'Type ' + (t.type || 'n/a') + ' · ' + (t.assignee || 'Unassigned') + ' · Official Jira SP: ' + (t.officialSP != null ? t.officialSP : 'not set')), chipSource(t.source)),
      sec(2, 'Original sizing framework', h('p', null, s.framework.name + ': ' + s.framework.measurement + ' (' + a + '), ' + s.framework.refs.length + ' reference tasks. ' + s.framework.refs.slice(0, 4).map((x) => x.task + ' = ' + x.values.join('/')).join('; ') + '…'), h('p', { class: 'muted small' }, 'Full list: “View sizing framework”.')),
      sec(3, 'Historical capacity baseline', baselineCards(false), h('div', { class: 'formula-line' }, s.capacity.historicalSubtasks + ' subtasks × ' + s.capacity.avgTS + ' ' + U(s.capacity.avgTS) + ' = ' + C.fmt(r.baseline) + ' ' + U(r.baseline) + ' / sprint'), h('p', { class: 'muted small', style: 'margin-top:6px' }, 'Historical reference, not a fixed delivery target.' + (s.capacity.evidence ? ' Evidence: ' + s.capacity.evidence : ''))),
      sec(4, 'Subtask assessment and reasoning', h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Subtask'), h('th', null, 'Origin'), h('th', null, 'Reference'), h('th', null, a), h('th', null, 'Notes'))),
        h('tbody', null, d.subtasks.map((st) => h('tr', null, h('td', null, st.title || '(untitled)'), h('td', null, st.source === 'jira' ? 'Jira ' + st.key : 'Proposed'), h('td', null, st.refId === C.CUSTOM_REF ? 'Custom assessment' : ((s.framework.refs.find((x) => x.id === st.refId) || {}).task || '—')), h('td', { class: 'mono' }, C.toTS(st.ts) === null ? 'Unassessed' : st.ts), h('td', null, st.notes || ''))))))),
      sec(5, 'Total ' + s.framework.measurement, h('p', { class: 'mono' }, d.subtasks.filter((x) => C.toTS(x.ts) !== null).map((x) => x.ts).join(' + ') + ' = ' + C.fmt(r.ts.total) + ' ' + U(r.ts.total)), r.ts.unassessed ? h('p', { class: 'muted small' }, r.ts.unassessed + ' unassessed subtask(s) are not counted.') : null),
      sec(6, 'Story Point calibration', h('p', null, cal.refTS + ' ' + U(cal.refTS) + ' ≈ ' + cal.refSP + ' SP · ' + (r.calibrationStatus === 'calibrated' ? 'calibrated against team reference stories' : 'initial assumption, not yet calibrated'))),
      sec(7, 'Raw and normalized Story Points', h('p', { class: 'mono' }, r.raw === null ? 'n/a' : C.fmt(r.ts.total) + ' × (' + cal.refSP + ' / ' + cal.refTS + ') = ' + C.fmt(r.raw)), h('p', null, 'Nearest on scale ' + C.cleanScale(cal.scale).join(', ') + ': ', h('strong', null, r.suggested == null ? 'n/a' : r.suggested + ' SP'), r.sp.overridden ? ' · your choice: ' + r.sp.value + ' SP' : '')),
      sec(8, 'Available sprint capacity', h('p', { class: 'mono' }, r.capacity.minus > 0 ? C.fmt(r.capacity.base) + ' − ' + C.fmt(r.capacity.minus) + ' = ' + C.fmt(r.capacity.available) + ' ' + U(r.capacity.available) : C.fmt(r.capacity.available) + ' ' + U(r.capacity.available)), h('p', null, r.util ? C.fmt(r.ts.total) + ' / ' + C.fmt(r.capacity.available) + ' = ' + r.util.percent + '% (not a delivery date)' : 'Utilization unavailable: no available capacity.')),
      sec(9, 'Suggested Story / Work splitting', r.split ? h('div', null, r.split.groups.map((g) => h('p', null, h('strong', null, g.title), ': ' + C.fmt(g.ts) + ' ' + U(g.ts) + ' → ' + spLabel(g))), h('p', { class: 'muted small' }, r.split.check.ok ? 'Reconciles with the original total. Group SPs are independent re-estimates and need not add up to the parent proposal. Deployability is not asserted unless stated in the split editor.' : 'Split does not reconcile yet.')) : h('p', null, r.exceeds ? 'Capacity is exceeded: review the scope for splitting. No split is defined.' : r.partial ? 'Partial estimation: capacity fit cannot be confirmed until every subtask is assessed. No split is defined.' : 'No split needed or defined.')),
      sec(10, 'Official versus proposed Story Points', h('p', null, 'Official (Jira): ' + (t.officialSP != null ? t.officialSP : 'not set') + ' · Calculated suggestion: ' + (r.suggested ?? 'n/a') + ' · Proposed: ' + (r.sp.value ?? 'n/a') + '. Only the team-agreed value from Planning Poker is official.'), d.estimationNote.trim() ? h('p', null, h('strong', null, 'Estimation note: '), d.estimationNote.trim()) : null),
      sec(11, 'Team reference Stories', cal.refStories.length ? h('ul', { class: 'plain' }, cal.refStories.map((x) => h('li', null, x.key + ': ' + x.ts + ' ' + U(x.ts) + ' → ' + x.sp + ' SP' + (x.note ? ' · ' + x.note : '')))) : h('p', { class: 'muted' }, 'None recorded: the baseline is an assumption.')));
    return wrap;
  }

  function openExplain() {
    const t = ticket(), d = D();
    const s = S.settings;
    const copyBtn = (label, fn) => h('button', { class: 'btn', type: 'button', onclick: () => copyText(fn(), null) }, label);
    openModal({
      title: 'Explain estimation', wide: true, body: explainNode(),
      footer: [
        copyBtn('Copy Markdown explanation', () => C.explainMarkdown(s, d, t)),
        copyBtn('Copy Planning Poker text', () => C.planningPoker(s, d, t)),
        copyBtn('Copy full report', () => C.reportMarkdown(s, d, t)),
        h('button', { class: 'btn', type: 'button', onclick: () => openExport('printable') }, 'Printable view'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => openExport('full') }, 'Export…'),
      ],
    });
  }

  const FORMATS = [
    ['full', 'Full estimation report (Markdown)'], ['explain', 'Markdown explanation'], ['poker', 'Concise Planning Poker explanation'],
    ['framework', 'Technical Sizing Framework (Markdown)'], ['printable', 'Printable report'],
  ];

  function exportText(fmt) {
    const t = ticket(), d = D() || { subtasks: [] }, s = S.settings;
    if (fmt === 'framework') return C.frameworkMarkdown(s.framework);
    if (!t) return 'Select a ticket first.';
    if (fmt === 'poker') return C.planningPoker(s, d, t);
    if (fmt === 'explain') return C.explainMarkdown(s, d, t);
    return C.reportMarkdown(s, d, t);
  }

  function openExport(initial) {
    let fmt = initial || 'full';
    const holder = h('div');
    const sel = h('select', { id: 'x-fmt', 'aria-label': 'Export format', onchange: (e) => { fmt = e.target.value; paint(); } }, optionList(FORMATS.map((f) => ({ value: f[0], label: f[1] })), fmt));
    let ta = null;
    function paint() {
      clear(holder);
      if (fmt === 'printable' && ticket()) {
        holder.append(h('p', { class: 'muted small', style: 'margin-bottom:8px' }, 'Printing and downloads are blocked inside Artifacts. Press Ctrl/Cmd+P while this dialog is open: print styles show only this report. Image export is not supported; use Copy.'), explainNode());
        ta = null;
      } else {
        ta = h('textarea', { class: 'preview', readOnly: true, 'aria-label': 'Export preview' });
        ta.value = exportText(fmt);
        holder.append(ta);
      }
      copyBtn.disabled = !ta && fmt !== 'printable';
    }
    const copyBtn = h('button', { class: 'btn primary', type: 'button', onclick: () => copyText(ta ? ta.value : C.reportMarkdown(S.settings, D(), ticket()), ta) }, 'Copy');
    paint();
    openModal({ title: 'Export report', wide: true, focus: '#x-fmt', body: h('div', { class: 'stack' }, field('Format', sel, 'x-fmt'), holder), footer: [copyBtn] });
  }

  function openImport() {
    const body = h('div', { class: 'stack' });
    const mk = { key: h('input', { type: 'text', id: 'm-key', placeholder: 'e.g. ABC-123' }), title: h('input', { type: 'text', id: 'm-title' }), type: h('input', { type: 'text', id: 'm-type', value: 'Story' }), assignee: h('input', { type: 'text', id: 'm-asg' }),
      sp: h('input', { type: 'number', min: '0', id: 'm-sp' }), desc: h('textarea', { id: 'm-desc' }), ac: h('textarea', { id: 'm-ac' }), subs: h('textarea', { id: 'm-subs', placeholder: 'One subtask per line' }) };
    const paste = h('textarea', { id: 'm-json', placeholder: 'Paste Jira JSON (a single issue or a search result)', 'aria-label': 'Pasted Jira JSON' });
    const err = h('p', { class: 'err', role: 'alert' });
    const prompt = 'Use the Jira MCP (read-only) to fetch issue <KEY> with its description, acceptance criteria, subtasks, links and Story Points field. Return the raw JSON only.';
    let dlg;

    async function addTickets(list, source) {
      for (const it of list) {
        it.source = source;
        const i = S.tickets.findIndex((x) => x.key === it.key);
        if (i >= 0) S.tickets[i] = it; else S.tickets.push(it);
      }
      if (S.mode === 'demo' && source !== 'demo') S.tickets = S.tickets.filter((t) => t.source !== 'demo');
      if (S.mode === 'demo') S.mode = 'imported';
      S.filter = { sprint: '', assignee: '', type: '', query: '' };
      dlg.close();
      await selectTicket(list[0].key);
      toast('Imported ' + list.length + ' ticket(s). Nothing was written to Jira.', 'ok');
    }
    body.append(
      h('p', { class: 'muted' }, 'Use this when the Jira connector is unavailable. Nothing is sent to or written to Jira.'),
      h('h3', null, 'Option 1: paste Jira JSON'),
      h('div', { class: 'row-actions' }, h('button', { class: 'btn small', type: 'button', onclick: () => copyText(prompt, null) }, 'Copy prompt for Claude chat')),
      paste, h('button', { class: 'btn', type: 'button', onclick: () => { err.textContent = ''; try { const list = Jira.parseImport(paste.value, S.settings.jira.site); addTickets(list, 'imported'); } catch (e) { err.textContent = e.message; } } }, 'Import pasted JSON'),
      h('hr', { class: 'hr' }), h('h3', null, 'Option 2: enter manually'),
      h('div', { class: 'grid2' }, field('Issue key', mk.key, 'm-key'), field('Title', mk.title, 'm-title'), field('Issue type', mk.type, 'm-type'), field('Assignee', mk.assignee, 'm-asg'), field('Official Story Points (optional)', mk.sp, 'm-sp')),
      field('Description', mk.desc, 'm-desc'), field('Acceptance criteria', mk.ac, 'm-ac'), field('Existing subtasks', mk.subs, 'm-subs'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const key = mk.key.value.trim().toUpperCase();
        if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key) || !mk.title.value.trim()) { err.textContent = 'Enter a valid issue key and a title.'; return; }
        const subs = mk.subs.value.split('\n').map((x) => x.trim()).filter(Boolean).map((title, i) => ({ id: 'jira-' + key + '-' + i, source: 'jira', key: key + '-S' + (i + 1), title, assignee: '', refId: '', ts: null, notes: '', override: '' }));
        const sp = C.toTS(mk.sp.value);
        addTickets([{ key, title: mk.title.value.trim(), type: mk.type.value.trim(), status: '', assignee: mk.assignee.value.trim(), description: mk.desc.value, acceptance: mk.ac.value, officialSP: sp, spFieldFound: sp !== null, sprint: null, sprints: [], links: [], subtasks: subs, url: '' }], 'manual');
      } }, 'Add ticket'), err);
    dlg = openModal({ title: 'Import ticket', wide: true, body, focus: '#m-json' });
  }

  function openSplitEditor() {
    const t = ticket(), d = D();
    const body = h('div');
    let confirmReplace = false;
    function paint() {
      clear(body);
      const r = C.compute(S.settings, d), a = ab();
      const check = C.checkSplit(d.subtasks, d.groups);
      const assessed = d.subtasks.filter((s) => C.toTS(s.ts) !== null);
      const byId = new Map(d.subtasks.map((s) => [s.id, s]));
      const move = (id, to) => { d.groups = C.moveSubtask(d.groups, id, to || null); saveDraft(); updateDerived(); paint(); };
      const chip = (st) => h('div', { class: 'sub-chip' }, h('span', null, st.title || '(untitled)', ' · ', h('strong', { class: 'mono' }, st.ts + ' ' + U(st.ts))),
        h('select', { 'aria-label': 'Move ' + (st.title || 'subtask') + ' to', onchange: (e) => move(st.id, e.target.value) },
          h('option', { value: '', selected: !d.groups.some((g) => g.subtaskIds.includes(st.id)) }, 'Unassigned'), ...d.groups.map((g) => h('option', { value: g.id, selected: g.subtaskIds.includes(st.id) }, g.title || 'Untitled group'))));
      body.append(
        h('p', { class: 'muted', style: 'margin-bottom:10px' }, 'Split by independently verifiable deliverables, not by arithmetic. Group story points are independent re-estimates; they are not added to the parent proposal. Nothing is created in Jira.'),
        h('div', { class: 'banner ' + (check.ok ? '' : 'warn'), role: 'status' }, h('span', null, d.groups.length ? (check.ok ? '✓ Group totals reconcile: ' + C.fmt(check.groupSum) + ' of ' + C.fmt(check.original) + ' ' + U(check.original)
          : '⚠ ' + C.fmt(check.groupSum) + ' of ' + C.fmt(check.original) + ' ' + U(check.original) + ' assigned.' + (check.unassigned.length ? ' Unassigned: ' + check.unassigned.map((i) => (byId.get(i) || {}).title || i).join(', ') + '.' : '') + (check.duplicates.length ? ' Duplicate subtasks found.' : '')) : 'No groups yet.')),
        h('div', { class: 'row-actions', style: 'margin:0 0 12px' },
          h('button', { class: 'btn small', type: 'button', disabled: !assessed.length, onclick: () => {
            if (d.groups.length && !confirmReplace) { confirmReplace = true; toast('Press again to replace the current groups.', 'warn'); setTimeout(() => { confirmReplace = false; }, 4000); return; }
            confirmReplace = false;
            const ids = C.suggestSplit(d.subtasks, r.capacity.available);
            d.groups = (ids.length ? ids : [assessed.map((s) => s.id)]).map((x, i) => ({ id: uid(), title: 'Work ' + (i + 1), subtaskIds: x, acceptance: '', dependencies: '', deployable: 'unknown', spOverride: null }));
            saveDraft(); updateDerived(); paint(); } }, 'Suggest groups from capacity'),
          h('button', { class: 'btn small', type: 'button', onclick: () => { d.groups.push({ id: uid(), title: 'Work ' + (d.groups.length + 1), subtaskIds: [], acceptance: '', dependencies: '', deployable: 'unknown', spOverride: null }); saveDraft(); updateDerived(); paint(); } }, '+ Add group'),
          d.groups.length ? h('button', { class: 'btn small danger', type: 'button', onclick: () => { d.groups = []; saveDraft(); updateDerived(); paint(); } }, 'Clear split') : null));

      const est = r.split ? r.split.groups : [];
      d.groups.forEach((g, i) => {
        const e = est[i], gt = C.groupTotals(d.subtasks, g);
        const ov = g.spOverride || { value: '' };
        body.append(h('div', { class: 'group-card' },
          h('div', { class: 'card-head' }, h('input', { type: 'text', value: g.title, 'aria-label': 'Group title', style: 'max-width:320px', oninput: (ev) => { g.title = ev.target.value; saveDraft(); updateDerived(); } }),
            h('div', null, h('span', { class: 'chip' }, val(gt.total)), ' ', h('span', { class: 'chip live' }, e ? spLabel(e) : 'n/a'), ' ',
              h('button', { class: 'btn small danger', type: 'button', onclick: () => { d.groups = d.groups.filter((x) => x.id !== g.id); saveDraft(); updateDerived(); paint(); } }, 'Remove group'))),
          h('div', { class: 'two' },
            field('Acceptance criteria for this group', h('textarea', { id: 'ga-' + g.id, oninput: (ev) => { g.acceptance = ev.target.value; saveDraft(); } }, g.acceptance), 'ga-' + g.id),
            field('Dependencies', h('textarea', { id: 'gd-' + g.id, oninput: (ev) => { g.dependencies = ev.target.value; saveDraft(); } }, g.dependencies), 'gd-' + g.id)),
          h('div', { class: 'grid3' },
            field('Deployability', h('select', { id: 'gp-' + g.id, onchange: (ev) => { g.deployable = ev.target.value; saveDraft(); paint(); } }, optionList([{ value: 'unknown', label: 'Not assessed' }, { value: 'yes', label: 'Independently deployable' }, { value: 'no', label: 'Not independently deployable' }], g.deployable)), 'gp-' + g.id),
            field('Override group SP', h('select', { id: 'go-' + g.id, onchange: (ev) => { g.spOverride = ev.target.value ? { value: Number(ev.target.value), reason: ov.reason || '' } : null; saveDraft(); updateDerived(); paint(); } },
              h('option', { value: '' }, 'Use suggestion'), ...C.cleanScale(S.settings.calibration.scale).map((v) => h('option', { value: v, selected: Number(ov.value) === v }, v + ' SP'))), 'go-' + g.id)),
          g.deployable === 'no' ? h('p', { class: 'muted small' }, 'Ships only together with its dependencies. Do not plan a standalone production release.') : g.deployable === 'unknown' ? h('p', { class: 'muted small' }, 'Deployability is not asserted. Confirm dependencies before claiming a production release.') : null,
          h('div', { class: 'lbl', style: 'margin-top:6px' }, 'Subtasks'), g.subtaskIds.length ? g.subtaskIds.map((id) => byId.get(id)).filter(Boolean).map(chip) : h('p', { class: 'muted small' }, 'No subtasks in this group.')));
      });

      const free = assessed.filter((s) => !d.groups.some((g) => g.subtaskIds.includes(s.id)));
      if (d.groups.length) body.append(h('div', { class: 'group-card' }, h('h3', null, 'Unassigned (' + free.length + ')'), free.length ? free.map(chip) : h('p', { class: 'muted small' }, 'Every assessed subtask belongs to a group.')));
      const unassessed = d.subtasks.filter((s) => C.toTS(s.ts) === null);
      if (unassessed.length) body.append(h('p', { class: 'muted small' }, unassessed.length + ' unassessed subtask(s) are outside the split until they get a Technical Size.'));
    }
    paint();
    openModal({ title: 'Split editor · ' + t.key, wide: true, body, onClose: () => updateDerived() });
  }

  function labeledInput(label, props) { const id = 's-' + Math.random().toString(36).slice(2, 7); return field(label, h('input', Object.assign({ id }, props)), id); }

  function renderSettings() {
    const s = S.settings, fw = s.framework;
    const save = () => { saveSettings(); };
    const root = h('div', { class: 'settings' });
    root.append(...renderTopbar('Settings', 'Framework, capacity baseline, Story Point calibration and Jira preferences. Changes apply to estimates immediately.'));

    const fwCard = h('section', { class: 'card', 'aria-labelledby': 'sec-fw' }, h('h2', { id: 'sec-fw' }, 'Technical Sizing Framework'),
      h('p', { class: 'muted' }, 'Renaming terminology never changes numeric values.'),
      h('div', { class: 'grid3' },
        labeledInput('Framework name', { type: 'text', value: fw.name, oninput: (e) => { fw.name = e.target.value; save(); } }),
        labeledInput('Measurement name', { type: 'text', value: fw.measurement, oninput: (e) => { fw.measurement = e.target.value; save(); } }),
        labeledInput('Abbreviation', { type: 'text', value: fw.abbr, maxlength: '6', oninput: (e) => { fw.abbr = e.target.value.trim() || 'Coin'; save(); } })));
    const tbody = h('tbody');
    const paintRefs = () => {
      clear(tbody);
      fw.refs.forEach((r) => {
        const vals = h('input', { type: 'text', value: r.values.join(', '), 'aria-label': 'Allowed values for ' + r.task, oninput: (e) => { const p = C.parseTSValues(e.target.value); if (p.length) { r.values = p; e.target.className = ''; err.textContent = ''; save(); reconcileLoadedDrafts(); } else { e.target.className = 'invalid'; err.textContent = 'Enter allowed values like “2 or 3”, “1–3” or “5, 8, 13”. The previous values are kept.'; } } });
        tbody.append(h('tr', null,
          h('td', null, h('input', { type: 'text', value: r.task, 'aria-label': 'Reference task', oninput: (e) => { r.task = e.target.value; save(); } })),
          h('td', null, h('input', { type: 'text', value: r.complexity, 'aria-label': 'Complexity', oninput: (e) => { r.complexity = e.target.value; save(); } })),
          h('td', null, h('input', { type: 'text', value: r.work, 'aria-label': 'Amount of work', oninput: (e) => { r.work = e.target.value; save(); } })),
          h('td', null, vals),
          h('td', null, h('button', { class: 'btn small danger', type: 'button', 'aria-label': 'Remove ' + r.task, onclick: () => { fw.refs = fw.refs.filter((x) => x.id !== r.id); save(); reconcileLoadedDrafts(); paintRefs(); } }, 'Remove'))));
      });
    };
    const err = h('p', { class: 'err', role: 'alert' });
    paintRefs();
    let confirmReset = false;
    const resetBtn = h('button', { class: 'btn danger', type: 'button', onclick: () => {
      if (!confirmReset) { confirmReset = true; resetBtn.textContent = 'Confirm reset to original framework'; setTimeout(() => { confirmReset = false; resetBtn.textContent = 'Reset to original framework'; }, 4000); return; }
      s.framework = C.defaultFramework(); save(); reconcileLoadedDrafts(); renderMain(); toast('Framework reset to the original reference tasks', 'ok'); } }, 'Reset to original framework');
    fwCard.append(h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Reference task'), h('th', null, 'Complexity'), h('th', null, 'Amount of work'), h('th', null, lab('Allowed ' + C.unitLabel(fw.abbr, 2))), h('th', null, ''))), tbody)), err,
      h('div', { class: 'row-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => { fw.refs.push({ id: 'ref-' + uid(), task: 'New reference task', complexity: '', work: '', values: [1] }); save(); paintRefs(); } }, '+ Add reference'), resetBtn));

    const cap = s.capacity;
    const derived = h('strong', { class: 'mono' });
    const paintDerived = () => { derived.textContent = cap.historicalSubtasks + ' × ' + cap.avgTS + ' = ' + C.fmt(C.baselineCapacity(cap)) + ' ' + C.unitLabel(fw.abbr, C.baselineCapacity(cap)) + ' per developer per sprint'; };
    paintDerived();
    const capCard = h('section', { class: 'card', 'aria-labelledby': 'sec-cap' }, h('h2', { id: 'sec-cap' }, 'Capacity baseline'),
      h('p', { class: 'muted' }, "Example baseline, not an individual productivity target. Replace it with your own team's delivery history."),
      h('div', { class: 'grid3' },
        labeledInput('Historical completed subtasks per sprint', { type: 'number', min: '0', step: '1', value: cap.historicalSubtasks, oninput: (e) => { cap.historicalSubtasks = Number(e.target.value) || 0; paintDerived(); save(); } }),
        labeledInput(lab('Average ' + fw.abbr + ' per subtask'), { type: 'number', min: '0', step: '0.5', value: cap.avgTS, oninput: (e) => { cap.avgTS = Number(e.target.value) || 0; paintDerived(); save(); } })),
      h('p', null, 'Derived historical baseline: ', derived),
      field('Baseline evidence / explanation', h('textarea', { id: 'cap-ev', placeholder: 'Where does this baseline come from?', oninput: (e) => { cap.evidence = e.target.value; save(); } }), 'cap-ev'));
    capCard.querySelector('#cap-ev').value = cap.evidence;

    const cal = s.calibration;
    const refBody = h('tbody');
    const paintStories = () => {
      clear(refBody);
      cal.refStories.forEach((x, i) => {
        const implied = h('td', { class: 'mono' });
        const pi = () => { const raw = C.rawSP(Number(x.ts), cal.refTS, cal.refSP); implied.textContent = raw === null ? 'n/a' : C.nearestScale(raw, cal.scale) + ' SP'; };
        pi();
        refBody.append(h('tr', null,
          h('td', null, h('input', { type: 'text', value: x.key, 'aria-label': 'Reference story key', oninput: (e) => { x.key = e.target.value; save(); } })),
          h('td', null, h('input', { type: 'number', min: '0', value: x.ts, 'aria-label': 'Technical Size', oninput: (e) => { x.ts = Number(e.target.value) || ''; pi(); save(); } })),
          h('td', null, h('input', { type: 'number', min: '0', value: x.sp, 'aria-label': 'Team-agreed Story Points', oninput: (e) => { x.sp = Number(e.target.value) || ''; save(); } })), implied,
          h('td', null, h('input', { type: 'text', value: x.note, 'aria-label': 'Calibration note', oninput: (e) => { x.note = e.target.value; save(); } })),
          h('td', null, h('button', { class: 'btn small danger', type: 'button', onclick: () => { cal.refStories.splice(i, 1); save(); paintStories(); } }, 'Remove'))));
      });
      if (!cal.refStories.length) refBody.append(h('tr', null, h('td', { colspan: '6', class: 'muted' }, 'No reference stories yet. The baseline stays “assumed”.')));
    };
    paintStories();
    const scaleErr = h('p', { class: 'err', role: 'alert' });
    const calCard = h('section', { class: 'card', 'aria-labelledby': 'sec-cal' }, h('h2', { id: 'sec-cal' }, 'Story Point calibration'),
      h('p', { class: 'muted' }, 'Independent from historical capacity. The default ' + cal.refTS + ' ' + C.unitLabel(fw.abbr, cal.refTS) + ' ≈ ' + cal.refSP + ' SP is an assumption until validated against team reference Stories.'),
      h('div', { class: 'grid3' },
        labeledInput(lab('Reference ' + C.unitLabel(fw.abbr, 2)), { type: 'number', min: '1', step: '1', value: cal.refTS, oninput: (e) => { cal.refTS = Number(e.target.value) || 0; save(); } }),
        labeledInput('Reference Story Points', { type: 'number', min: '1', step: '1', value: cal.refSP, oninput: (e) => { cal.refSP = Number(e.target.value) || 0; save(); } }),
        field('Calibration status', h('select', { id: 'cal-status', onchange: (e) => { cal.status = e.target.value; save(); } }, optionList([{ value: 'assumed', label: 'Assumed' }, { value: 'calibrated', label: 'Calibrated against team references' }], cal.status)), 'cal-status')),
      labeledInput('Story Point scale (comma separated)', { type: 'text', value: cal.scale.join(', '), oninput: (e) => { const p = e.target.value.split(/[ ,]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0); if (p.length) { cal.scale = C.cleanScale(p); e.target.className = ''; scaleErr.textContent = ''; save(); } else { e.target.className = 'invalid'; scaleErr.textContent = 'Enter at least one positive number. The previous scale is kept.'; } } }), scaleErr,
      h('p', { class: 'muted small' }, 'Calibrated status needs at least one reference story below. Marking it calibrated without any keeps it shown as assumed.'),
      h('h3', { style: 'margin-top:10px' }, 'Team reference Stories'),
      h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Jira key'), h('th', null, lab(C.unitLabel(fw.abbr, 2))), h('th', null, 'Agreed SP'), h('th', null, 'Calc. suggests'), h('th', null, 'Calibration notes'), h('th', null, ''))), refBody)),
      h('div', { class: 'row-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => { cal.refStories.push({ key: '', ts: '', sp: '', note: '' }); save(); paintStories(); } }, '+ Add reference story')));

    const j = s.jira;
    const jiraCard = h('section', { class: 'card', 'aria-labelledby': 'sec-jira' }, h('h2', { id: 'sec-jira' }, 'Jira preferences'),
      h('p', { class: 'muted' }, 'Jira is read-only here and uses your connected Jira connector. No credentials or tokens are stored. Project is empty by default: set yours to load live tickets.'),
      h('div', { class: 'grid2' },
        labeledInput('Jira site (hostname or cloud id, optional)', { type: 'text', value: j.site, placeholder: 'your-team.atlassian.net', oninput: (e) => { j.site = e.target.value.trim(); save(); } }),
        labeledInput('Default project key', { type: 'text', value: j.project, placeholder: 'e.g. ABC', oninput: (e) => { j.project = e.target.value.trim().toUpperCase(); save(); } }),
        labeledInput('Default sprint (name)', { type: 'text', value: j.sprint, oninput: (e) => { j.sprint = e.target.value.trim(); save(); } }),
        labeledInput('Default assignee (display name)', { type: 'text', value: j.assignee, oninput: (e) => { j.assignee = e.target.value.trim(); save(); } })),
      labeledInput('Included issue types (comma separated)', { type: 'text', value: j.issueTypes.join(', '), oninput: (e) => { j.issueTypes = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); save(); } }));

    let confirmWipe = false;
    const wipe = h('button', { class: 'btn danger', type: 'button', onclick: async () => {
      if (!confirmWipe) { confirmWipe = true; wipe.textContent = 'Confirm: delete my saved data'; setTimeout(() => { confirmWipe = false; wipe.textContent = 'Reset my saved data'; }, 4000); return; }
      try { await store.resetAll(); S.settings = C.defaultSettings(); S.drafts = {}; toast('Saved settings and drafts deleted', 'ok'); renderShell(); } catch (e) { toast('Could not delete saved data: ' + e.message, 'warn'); } } }, 'Reset my saved data');
    const dataCard = h('section', { class: 'card', 'aria-labelledby': 'sec-data' }, h('h2', { id: 'sec-data' }, 'Saved data'),
      h('p', null, S.storage.kind === 'artifact' ? 'Settings and draft estimations are saved per user in Artifact storage (a private area for you).' : S.storage.kind === 'browser' ? 'Artifact storage is not available in this view. Settings and drafts stay in this browser only.' : 'No storage is available in this view. Settings and drafts are lost when you close the page.'),
      h('p', { class: 'muted small' }, 'Per-user privacy between different people is documented by the platform but not verified by this app. Drafts hold only your estimation text, never Jira credentials.'),
      h('div', { class: 'row-actions' }, wipe));

    root.append(fwCard, capCard, calCard, jiraCard, dataCard);
    return root;
  }

  async function start() {
    if (location.hash === '#settings') S.tab = 'settings';
    renderShell();
    const kind = await store.init();
    if (kind !== 'none') {
      try {
        const saved = await store.read('settings');
        if (saved && saved.settings) S.settings = Store.normalizeSettings(saved.settings);
      } catch (e) { toast('Saved settings could not be loaded. Using defaults.', 'warn'); }
    }
    if (kind !== 'none') {
      try { const ui = await store.read('ui'); S.navCollapsed = !!(ui && ui.navCollapsed === true); paintNav(); } catch (e) { S.navCollapsed = false; }
    }
    S.settingsLoaded = true;
    loadDemo();
    const first = visibleTickets()[0];
    if (first) await selectTicket(first.key); else renderMain();
    if (S.settings.jira.project) connectJira();
  }

  const datalist = h('datalist', { id: 'ts-scale' }, [1, 2, 3, 5, 8, 13].map((n) => h('option', { value: n })));
  document.body.append(datalist);
  start();
  offerInstall();
})();
