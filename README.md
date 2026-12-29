# Story Point Estimation Assistant

A single-page Claude Artifact (shown in the app as "Estimation Assistant") that helps engineering teams prepare Story Point estimates before Planning Poker. It reads a Jira Story or Work item, lets you size its subtasks in a technical unit (Coins), and turns the total into a proposed Story Point, a capacity check and a suggested split. It never writes to Jira.

Built for frontend and engineering teams that want a structured starting point for the Planning Poker conversation.

![Estimation tab with demo data](docs/images/estimation-overview.png)

## Why this project

- Story Point estimation is subjective. Two people can read the same ticket and reach different numbers without being able to say why.
- Breaking a ticket into technical subtasks makes the work visible: each subtask gets its own size, assumptions and notes.
- Sizing those subtasks against a shared reference table, before the meeting, gives the team something concrete to discuss instead of starting from a blank card.

This project explains the arithmetic and the assumptions. The team still decides the estimate.

## Core concepts

| Term | Meaning |
|---|---|
| **Coin** | Internal technical sizing unit for one subtask, taken from a reference table. The label is editable in Settings. |
| **Story Point (SP)** | The team-agreed estimate. This app only *proposes* one. |
| **Capacity** | A historical baseline: 5 subtasks × 3 Coins = 15 Coins per developer per sprint. The default calibration is 15 Coins ≈ 3 SP. Both are editable assumptions. |

> **Coins do not replace Story Points.** They are a preparation aid. Planning Poker decides the Story Point.

## How it works

```mermaid
flowchart LR
  A[Jira Story] --> B[Subtask Assessment]
  B --> C[Coins]
  C --> D[Capacity & SP]
  D --> E[Planning Poker]
```

Rules and the reference table are in [docs/estimation-framework.md](docs/estimation-framework.md).

## Key features

- **Jira read-only integration:** loads tickets and subtasks through three read tools; nothing is written back.
- **Technical sizing framework:** a 20-row Frontend Technical Sizing Framework with allowed Coin values per task.
- **Subtask assessment:** size each subtask from a reference task or a custom value, with notes.
- **Estimation note:** an optional short rationale per ticket, saved with the draft and included in exports.
- **SP suggestions:** raw SP from the calibration, the nearest scale value (ties go higher) and your own proposed value.
- **Capacity estimation:** total Coins against a baseline or a per-ticket override, with a clear "n/a" when capacity is zero.
- **Story splitting:** suggest groups that fit capacity and check they reconcile with the total.
- **Personalized settings:** edit the framework, baseline, SP scale, reference stories and Jira defaults; saved per user.
- **Exportable reports:** copy a full report, an explanation or a short Planning Poker text.

## Getting started

Prerequisites: a Claude account that can create Artifacts. A Jira connector is optional.

The repository is not an installable package. The only path verified so far (**observed on one setup**; it may differ for other accounts or workspaces):

1. Create a **private** Artifact from the runtime files: `index.html`, `styles.css` and `src/*.js`. Leave out `tests/`, `demo/`, `scripts/` and `docs/`.
2. Declare the capabilities in [`release/capabilities.json`](release/capabilities.json): `db`, `user`, `desktop` (only for the optional "Install as an app" button) and `mcp` for server `Atlassian MCP` with the three read tools.
3. Open the Artifact and click **Allow** on the permission prompt. Only you can do this.
4. Connect your Jira connector (the name `Atlassian MCP` worked in one real run). In **Settings**, set a default Jira project key, then press **Refresh** in the top bar.
5. No Jira? The page opens with synthetic demo data, and **Import ticket** accepts pasted Jira JSON or manual entry.

### Quick start with Claude

Open a Claude Code session that can publish Artifacts and paste this prompt. **Not yet verified:** the steps above are the observed path; this prompt asks Claude to do them for you and has not been run end to end.

```text
Create a private Claude Artifact from https://github.com/kelvyn-thai/story-point-estimation-assistant (main branch).

1. Publish only index.html, styles.css and src/*.js. Leave out tests/, demo/, scripts/, docs/ and release/.
2. Declare exactly the capabilities in release/capabilities.json: db, user, desktop and mcp for server "Atlassian MCP" with the tools getAccessibleAtlassianResources, searchJiraIssuesUsingJql and getJiraIssue. Add nothing else. For a NEW Artifact, publish the page first and declare the capabilities afterwards.
3. Keep it private. Return the link.
4. If publishing or declaring capabilities is not available in this session, say so plainly and stop.

I will open the link and click Allow on the permission prompt myself.
```

You still open the link, approve the permission prompt and connect Jira yourself.

![Settings](docs/images/settings-capacity-calibration.png)

Details: [docs/user-guide.md](docs/user-guide.md).

## Estimation example

Computed by running `src/core.js` with the default settings (15 Coins ≈ 3 SP, scale 1, 2, 3, 5, 8, 13, 21). A Story has five assessed subtasks: 3, 5, 5, 5 and 2 Coins.

| Step | Result |
|---|---|
| Total Coins | 3 + 5 + 5 + 5 + 2 = **20 Coins** |
| Raw SP | 20 × (3 / 15) = **4** |
| Suggested SP | 4 is exactly between 3 and 5. Ties go to the higher value: **5 SP** |
| Capacity utilization | 20 / 15 = **133%**, which exceeds the baseline |
| Proposed SP | The team prefers **8 SP** (a user choice, applied without a reason) |
| Suggested split | Group 1: 15 Coins → 3 SP. Group 2: 5 Coins → 1 SP. Totals reconcile with 20 Coins |

Group SPs are independent re-estimates and are not added to the parent. All of this is a proposal for Planning Poker.

## Local development

```bash
git clone https://github.com/kelvyn-thai/story-point-estimation-assistant.git
cd story-point-estimation-assistant
npm run demo                              # http://127.0.0.1:4173 (add ?stub=ok for a fake Jira runtime)
npm test                                  # node --test
node scripts/check-capabilities.mjs .     # capability gate
```

No dependencies, no build. Details: [docs/development.md](docs/development.md) and [docs/architecture.md](docs/architecture.md).

## Privacy and security

| | Statement | Evidence |
|---|---|---|
| Verified | No Jira credentials or tokens are stored or entered in the app. Settings hold a site, project, sprint, assignee and issue types. | `src/store.js`, `src/jira.js`, Settings in `src/app.js` |
| Verified | Jira calls are read-only: exactly `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` and `getJiraIssue`. | `src/jira.js`, `release/capabilities.json`, capability gate, `tests/jira.test.js` |
| Verified | `desktop` is declared only so the page can offer "Install as an app". The code uses no desktop file, process, shortcut or notification APIs. | `src/app.js` (`offerInstall`), search of `src/` |
| Verified | The code contains no `fetch`, XHR or beacon calls; the only outbound path is the declared connector. | search of `src/` |
| Verified | Saved data (settings, drafts, notes, imported subtask keys, titles and assignee names) goes to Artifact storage, else this browser's `localStorage`, else nowhere. | `src/store.js` |
| Verified | A tool result flagged `isError` produces a fixed message that never echoes the result text. | `src/jira.js`, `tests/jira.test.js` |
| Assumption | Each user's Artifact storage is private to them. The platform documents this; **this app does not verify it.** | not verified |
| Assumption | What Jira data the connector can reach is set by the connector and the user's own Jira permissions. | not verified here |
| Assumption | The Artifact sandbox blocks printing and downloads, which is why export is copy-only. | observed, not documented here |

Use synthetic or masked data when sharing screenshots or reports.

## Contributing and license

Contributions are welcome: see [docs/development.md](docs/development.md#contributing) for the branch, test and data rules. Released under the [MIT License](LICENSE).
