# Estimation Assistant (Claude Artifact)

Prepares Story/Work estimates before Planning Poker. Technical Size, counted in Coins (the unit label is editable in Settings), is an internal sizing metric from the Frontend Technical Sizing Framework; Story Points stay the team-agreed estimate.

## Files

| Path | Role |
|---|---|
| `index.html`, `styles.css` | Page shell and styling (plain scripts, no build) |
| `src/core.js` | Pure calculation, splitting and export text (unit tested) |
| `src/jira.js` | Read-only Jira parsing and client (only `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql`, `getJiraIssue`) |
| `src/store.js` | Per-user persistence: Artifact `db` under `data/users/<id>/`, else `localStorage`, else none |
| `src/ui.js`, `src/app.js`, `src/demo.js` | DOM helpers, the two-tab UI, synthetic demo data |
| `release/capabilities.json` | Declaration: `db`, `user`, `mcp` (Jira read tools only) |
| `demo/stub.js`, `scripts/serve.mjs` | Local server with a fake runtime (`?stub=ok|fail|empty|none|nodb`) for browser checks |

## Rules

- Total Coins = sum of assessed subtasks. Blank, zero, negative or non-numeric values are unassessed, never zero effort.
- Raw SP = Total Coins × (Reference SP / Reference Coins), not rounded before normalization.
- Normalization picks the nearest configured scale value. **Tie rule: a tie goes to the higher value.** Below the smallest or above the largest value clamps to the end value.
- Capacity utilization = Total Coins / available Coins. Zero or negative availability shows "n/a", never Infinity.
- Available Coins = (override, else historical subtasks × average Coins) − leave, other tickets, meetings, incidents; never below 0.
- A proposed-SP override counts only with a reason. Group SPs in a split are independent re-estimates and are not added to the parent.
- Calibration shows "calibrated" only when marked so and at least one reference story exists.

## Commands

```bash
npm test          # node --test, core and Jira tests
npm run demo      # http://127.0.0.1:4173  (add ?stub=ok for a fake Jira runtime)
node scripts/check-capabilities.mjs .
```

## Limits

- Printing, downloads and image export are blocked in the Artifact sandbox: export is copy-to-clipboard plus a print-styled in-page report.
- Connector name `Atlassian MCP` and the exact payload shape of its tools are unverified inside a published page; failures fall back to demo, manual entry or pasted JSON.
- Not published, not shared; nothing writes to Jira.
