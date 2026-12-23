# User guide

All screenshots use synthetic demo data (`DEMO-` keys, generic names). For the rules behind the numbers see [estimation-framework.md](estimation-framework.md).

## Estimation tab

![Estimation tab with demo data](images/estimation-overview.png)

1. **Pick a ticket.** Filter by sprint, assignee and issue type, or search by key or title, then choose a Story or Work in the ticket selector. If the selected ticket is hidden by a filter it stays in the selector.
2. **Load tickets.** Without a Jira connection the page opens with demo data (a banner says so). With a Jira project key set in Settings, the page loads sprint tickets read-only on start; the **Refresh** button in the top bar reloads, and the Jira chip beside it shows live, demo data, loading or error. In live mode, typing a full issue key and pressing Enter looks it up in Jira if it is not already loaded.
3. **Assess subtasks.** Subtasks imported from Jira are read-only (key, title, assignee). **Import Jira subtasks** merges new ones in. **Add subtask** creates a local proposal that is never written to Jira; local subtasks can be edited and removed and take an assignee from a list.
4. **Choose a reference task and Coins.** Pick a reference task from the framework. A task with one allowed value fixes the Coins; one with several shows a selector; **Custom assessment** takes any positive number. A subtask with no value is *unassessed* and is not counted as zero. The notes button opens a field for reasoning, assumptions and risks.
5. **Add an estimation note (optional).** The *Estimation note* card under the subtask table takes up to 500 characters on why this ticket got its estimate, which helps when there is no subtask breakdown. It saves with the ticket and appears in the exports, the Explain estimation view and the Printable report. It never affects the calculation.
6. **Read the summary cards.** Total Coins, the proposed Story Points and capacity utilization update as you type.

## Calculation panel

![Calculation panel](images/calculation-panel.png)

Shows the reference baseline (default 15 Coins = 3 SP), the raw calculation, the suggested SP (ties go to the higher value), a selector for **your** proposed SP, capacity utilization and an optional **available capacity** override for this ticket (blank uses the baseline). When the total exceeds capacity, a suggested split appears. The proposal is for Planning Poker; it is not the agreed estimate.

## Split

![Split editor](images/split-editor.png)

**Open split editor** (or **Review in split editor**) groups assessed subtasks into independent deliverables. **Suggest groups from capacity** gives a starting point; you can add, rename and remove groups, move subtasks between groups, record acceptance criteria and dependencies per group, and override a group's SP. The editor warns when group totals do not reconcile. Group SPs are independent and are not added to the parent. Nothing is created in Jira.

## Explain and Export

![Explain estimation](images/explain-estimation.png)

- **View sizing framework** opens the reference table.
- **Explain estimation** shows the full reasoning: Jira context, framework, capacity baseline, subtask table, calculation, split and recommendation. Footer buttons copy the Markdown explanation, the Planning Poker text or the full report, or open the printable view.
- **Export report** offers: full estimation report (Markdown), Markdown explanation, concise Planning Poker explanation, framework (Markdown) and a printable report. Export is copy to clipboard. Printing, downloads and image export are blocked in the Artifact sandbox.

## Settings

![Framework table in Settings](images/settings-framework.png)

![Capacity baseline and Story Point calibration](images/settings-capacity-calibration.png)

- **Technical Sizing Framework:** rename the framework, measurement and unit label (the default label is **Coin**), edit reference tasks and allowed values, add rows or reset to the original. Renaming never changes numbers.
- **Capacity baseline:** historical completed subtasks per sprint and average Coins per subtask, with a free-text note on where the baseline comes from.
- **Story Point calibration:** reference Coins and Story Points, the SP scale, the status (assumed or calibrated) and team reference stories. "Calibrated" needs at least one reference story.
- **Jira preferences:** optional Jira site, default project key, sprint, assignee and issue types. No credentials are entered here.
- **Saved data:** where your data is stored, and **Reset my saved data** (asks for confirmation).

## Left rail

![Collapsed navigation rail](images/collapsed-rail.png)

The panel button at the top of the rail collapses it to icons. The choice is saved per user when storage is available. The installed app version is shown at the bottom of the rail.

## Install as an app

Inside the Claude desktop app, when installing the page is available, a small **Install as an app** button appears at the bottom of the expanded left rail. If the page is already installed, the same spot shows a muted "Running as installed app" line instead. If the request fails, the line "Install failed. Try again from the Claude desktop app." appears and the button stays available. Nothing shows in other browsers or on the collapsed rail, and the app works the same without it. Verified only against a local fake runtime, not in the real Claude desktop app or every setup.

## Without Jira (demo mode)

![Import ticket dialog](images/import-ticket.png)

If Jira is not connected, the page shows demo data and an explanatory message. **Import ticket** takes either pasted Jira JSON (single issue or search result; a button copies a prompt you can use in Claude chat to produce it) or manual entry of key, title, type, assignee, official SP, description, acceptance criteria and subtasks. Nothing is sent to Jira. Demo tickets are labelled illustrative.

To try the app locally with a fake Jira, see [development.md](development.md#run-locally).
