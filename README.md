# Estimation Assistant (Claude Artifact)

Prepares Story/Work estimates before Planning Poker. Technical Size, counted in Coins (the unit label is editable in Settings), is an internal sizing metric from the Frontend Technical Sizing Framework; Story Points stay the team-agreed estimate.

## Files

| Path | Role |
|---|---|
| `index.html`, `styles.css` | Page shell and styling (plain scripts, no build) |
| `src/core.js` | Pure calculation, splitting and export text (unit tested) |
| `src/jira.js` | Read-only Jira parsing and client (only `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql`, `getJiraIssue`) |
| `src/store.js` | Per-user persistence: Artifact `db` under `data/users/<id>/`, else `localStorage`, else none |
| `src/ui.js`, `src/app.js`, `src/demo.js` | DOM helpers (including the coin icon), the two-tab UI with a collapsible left rail (choice saved per user), synthetic demo data |
| `release/capabilities.json` | Declaration: `db`, `user`, `mcp` (Jira read tools only) |
| `demo/stub.js`, `scripts/serve.mjs` | Local server with a fake runtime (`?stub=ok|fail|empty|none|nodb`) for browser checks |

## Rules

- Total Coins = sum of assessed subtasks. Blank, zero, negative or non-numeric values are unassessed, never zero effort.
- Raw SP = Total Coins × (Reference SP / Reference Coins), not rounded before normalization.
- Normalization picks the nearest configured scale value. **Tie rule: a tie goes to the higher value.** Below the smallest or above the largest value clamps to the end value.
- Capacity utilization = Total Coins / available Coins. Zero or negative availability shows "n/a", never Infinity.
- Available Coins = the optional per-draft override (single input under Capacity utilization; blank = baseline), else historical subtasks × average Coins. Old saved drafts with non-zero leave, other-ticket, meeting or incident adjustments still subtract them (there is no UI for these any more); never below 0.
- Partial estimation: while any subtask is unassessed, totals cover only the assessed ones and the page and exports say so instead of claiming the Work fits capacity.
- A proposed Story Point chosen differently from the suggestion applies immediately; no reason is asked. Group SPs in a split are independent re-estimates and are not added to the parent.
- Calibration shows "calibrated" only when marked so and at least one reference story exists.

## Commands

```bash
npm test          # node --test, core and Jira tests
npm run demo      # http://127.0.0.1:4173  (add ?stub=ok for a fake Jira runtime)
node scripts/check-capabilities.mjs .
```

## Limits

- Printing, downloads and image export are blocked in the Artifact sandbox: export is copy-to-clipboard plus a print-styled in-page report.
- The ticket details card is gone: Jira description and acceptance criteria are not shown anywhere (key, title, official SP and linked issues appear in the exports).
- The connector name `Atlassian MCP` worked in a real run. The Jira client lists tools first (`listTools`, when present) and shows a clear not-connected message if no server offers the read tools; calls always use the declared name, because a published page may only call servers named in its declaration. Payload shapes are parsed defensively and a failure shows a values-free shape hint. Tool results flagged `isError` become a fixed error that never echoes the result text. Failures fall back to demo, manual entry or pasted JSON.
- Not published, not shared; nothing writes to Jira.
