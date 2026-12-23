# Development

No dependencies, no build. Node 24 is what CI uses.

## Run locally

```bash
npm run demo
```

Serves `http://127.0.0.1:4173` (set `PORT` to change it). Without a Jira connection the page shows synthetic demo data. Add `?stub=` to fake the Artifact runtime:

| URL | Fake runtime |
|---|---|
| `/?stub=ok` | `db`, `user` and a Jira connector that returns synthetic issues |
| `/?stub=fail` | Jira search throws an error |
| `/?stub=empty` | Jira search returns no issues |
| `/?stub=none` | No `mcp` capability |
| `/?stub=nodb` | No `db` capability (falls back to `localStorage`) |
| `/?stub=ok&desktop=available` | Adds the `desktop` capability with install available (shows the button; a click is counted in `window.__installRequests`) |
| `/?stub=ok&desktop=installed` | `desktop` reports already installed (shows the muted line "Running as installed app", no button) |
| `/?stub=ok&desktop=fail` | Install is available but `request()` rejects (shows the failure line, button stays usable). Default is no `desktop` capability. |

The stub keeps data in memory only; a reload clears it. Jira is only queried when a default project key is set in Settings or you press refresh.

## Tests

```bash
npm test
```

Runs `node --test tests/*.test.js`: `core` (calculation, split, exports), `jira` (parsing, client, discovery, `isError`), `store` (normalization, migration), `version` (version consistency) and `page` (every runtime script parses, `styles.css` has no color outside the token blocks).

## Capability gate

```bash
node scripts/check-capabilities.mjs .
```

Compares the capabilities the code uses with `release/capabilities.json`. It never writes and never calls the network. Exit codes: `0` pass (warnings allowed), `1` any FAIL, `2` usage error, `3` unresolved or revalidation needed with no FAIL.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`: `npm test`, `node scripts/sync-version.mjs --check`, then the capability gate.

## Releasing

`package.json` holds the only hand-edited version. `src/version.js` (what the page shows at the bottom of the rail) is generated from it.

1. Move the notes in `CHANGELOG.md` under a new `## [x.y.z] - date` heading.
2. Run `npm version <x.y.z>`. It bumps `package.json`, regenerates and stages `src/version.js` (the `version` script runs `scripts/sync-version.mjs`), commits and creates the `vx.y.z` tag.
3. Push the commit and tag. If `package.json` already holds the new version (for example it was edited by hand), run `node scripts/sync-version.mjs` and create the tag yourself with `git tag vx.y.z`; no check compares git tags with the version.

`tests/version.test.js` and CI (`sync-version.mjs --check`) fail if `package.json`, `src/version.js` and the top `CHANGELOG.md` heading disagree. Release tags are created by `npm version`, so they match by construction.

## Contributing

- Branch from `main` and open a pull request.
- Run `npm test` and the capability gate before pushing.
- Add no dependencies.
- Use synthetic data only in code, tests, docs and screenshots. Never commit real ticket keys or titles, people's names or credentials.
- Keep Jira access read-only. A new tool call needs a matching entry in `release/capabilities.json`.
- Calculation rules live in `src/core.js` and are covered by `tests/core.test.js`; change both together and update [estimation-framework.md](estimation-framework.md).

## Known limits

- Printing, downloads and image export are blocked inside the Artifact sandbox. Export is copy to clipboard, plus a print-styled in-page report (the dialog says to use Ctrl/Cmd+P, which the sandbox may block).
- Jira description and acceptance criteria are parsed but not shown anywhere in the app. The key, title, official SP and linked issues appear in exports.
- Nothing is ever written to Jira.
- At most 500 issues load per search; beyond that the page says to narrow the search.
- Artifact behaviour (permissions, per-user storage) has been observed on one setup only; see the [README](../README.md#privacy-and-security).
