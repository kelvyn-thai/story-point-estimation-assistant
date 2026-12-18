# Architecture

A plain-JavaScript page with no dependencies and no build step. `index.html` loads the scripts in order; each file attaches one global (`Core`, `Jira`, `UI`, `Store`, `Demo`) and `src/app.js` wires them together.

## File map

| Path | Role |
|---|---|
| `index.html`, `styles.css` | Page shell and styling |
| `src/core.js` | Pure calculation, splitting and export text. Also loads under Node, which is how it is unit tested |
| `src/jira.js` | Read-only Jira parsing and client |
| `src/store.js` | Per-user persistence and settings/draft normalization |
| `src/ui.js` | DOM helpers (elements, modals, popovers, toast, the Coin icon) |
| `src/app.js` | The two-tab UI, collapsible left rail, ticket loading, modals |
| `src/demo.js` | Synthetic demo tickets (`DEMO-` keys, generic names) |
| `release/capabilities.json` | Capability declaration: `db`, `user`, `desktop`, `mcp` |
| `demo/stub.js`, `scripts/serve.mjs` | Local server with a fake runtime, for browser checks |
| `scripts/check-capabilities.mjs` | Capability gate |
| `tests/` | `node --test` suites for `core`, `jira` and `store` |

Only `index.html`, `styles.css` and `src/*.js` are runtime files. Tests, `demo/`, `scripts/` and `docs/` are not part of the page.

## Storage

`Store.init()` (`src/store.js`) picks the first working option:

1. **Artifact storage**: when `window.claude.use('user')` returns an id and `window.claude.use('db')` returns a store, documents are written under `data/users/<user id>/` (`settings`, `draft-<ticket key>`, `ui`).
2. **`localStorage`**, keys prefixed `sea:`: when Artifact storage is unavailable. Data stays in that browser.
3. **None**: nothing is saved; the page says so.

Writes are debounced (700 ms). Reads use a 10 s timeout. Loaded data passes through `normalizeSettings` and `normalizeDraft`, which fall back to defaults on junk and migrate the old `TS` unit label to `Coin` once. "Reset my saved data" in Settings deletes the settings and draft documents (or the `sea:` keys).

## Jira client

`createClient` in `src/jira.js` wraps the Artifact `mcp` capability. It is read-only by construction: the only calls in the code are:

- `getAccessibleAtlassianResources` (find the site when none is set in Settings; fails if none or several)
- `searchJiraIssuesUsingJql` (ticket list and subtasks; up to 5 pages of 100, flagged "truncated" beyond that)
- `getJiraIssue`

Behaviour worth knowing:

- **Server discovery pre-flight.** Before the first call it asks `listTools()` (when present) which connected servers offer `searchJiraIssuesUsingJql`. None means `not_connected`. A server not named `Atlassian MCP` means `server_renamed`, because a published page may only call servers named in its declaration. Calls always use the declared name.
- **`isError` guard.** A tool result flagged `isError` becomes a fixed error that never echoes the result text.
- **Defensive parsing.** Results are unwrapped from several shapes (`payload`, `structuredContent`, `result`, `data`, text content, `issues[]` or `issues.nodes[]`). Anything else fails closed with a values-free shape hint (key names and types only).
- **Failure fallback.** If Jira is unavailable the page shows demo data, and the Import ticket dialog accepts pasted Jira JSON or manual entry.

## Capability declaration and gate

`release/capabilities.json` declares what the page may use: `db`, `user`, `desktop` and `mcp` for server `Atlassian MCP` with the three tools above. `scripts/check-capabilities.mjs` scans the code and compares it with the declaration. See [development.md](development.md#capability-gate) for exit codes. `desktop` is used only by `offerInstall` in `src/app.js` to show the optional install button; nothing else from it is called. It is a heuristic scan and does not prove every use was found.

```mermaid
flowchart LR
  A[index.html] --> B[src/app.js]
  B --> C[core.js<br/>calculation]
  B --> D[jira.js<br/>read-only client]
  B --> E[store.js<br/>per-user storage]
  D -->|3 read tools| F[(Atlassian MCP)]
  E --> G[(Artifact db / localStorage)]
```
