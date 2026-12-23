## Why

Story Point Estimation Assistant (v1.0.1) still uses its own slate-and-indigo, light-only look, while the Assistant Family baseline (Code Review Assistant v1.8.1) uses a teal-green token set, a logo-and-title rail head, and a compact version footer. The two apps do not read as one product family, and this app has no dark theme.

## What Changes

- Replace the app's private color, radius, spacing and shadow variables with the Assistant Family tokens used by Code Review Assistant (same names, same light values).
- Add a dark theme that follows the system color scheme. Code Review Assistant has no dark theme today, so the dark values are new and defined here.
- Rework the shell: application icon and name in the rail head, Estimation / Settings navigation with icons, and the version in a compact rail footer visible on every tab (today it is only at the bottom of Settings).
- Add a compact top bar in the main pane with the Jira connection status, the storage status chip and an icon-only Refresh action.
- Restyle buttons, inputs, cards, chips, banners, tables, modals, popovers and toasts on the shared tokens, and remove hardcoded colors so both themes work.
- Tighten the responsive layout for narrow Claude Desktop windows.
- Update the `claude:search` description and `theme-color` in `index.html`, which still say "slate-and-indigo".
- Release as 1.1.0 with a changelog entry and refreshed documentation screenshots.

Not changing: estimation calculations, Jira import and queries, storage keys and formats, declared capabilities, exports, privacy and storage disclosure text.

Out of scope, from the original brief: Slack connection status, Slack channel selector, report date picker, Yesterday / Today / Blocker report workspace, Jira evidence panel, scheduled draft and Submit to Thread. This app has none of those features (they belong to Daily Report Assistant); the owner confirmed they are dropped for this change.

## Capabilities

### New Capabilities
- `app-shell`: the application frame: rail head with icon and name, navigation, top bar with Jira and storage status and Refresh, version footer, responsive behavior.
- `visual-theme`: Assistant Family design tokens, light and dark themes, and shared component styling.

### Modified Capabilities

None. `openspec/specs/` is empty; no existing requirement changes.

## Impact

- `styles.css`: tokens, dark theme, component and layout rules (most of the change).
- `src/app.js`: shell markup in the render functions around lines 221 to 310 and the Settings footer; no logic changes.
- `src/ui.js`: small inline SVG icon helper next to the existing `coin()`.
- `index.html`: `claude:search`, `theme-color`.
- `docs/images/*`, `README.md`, `docs/user-guide.md`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md` (more Lucide icons), `package.json` and `src/version.js` (1.1.0).
- No new dependencies. `release/capabilities.json` unchanged. Stored `settings`, drafts and `ui.navCollapsed` are read and written exactly as before.
