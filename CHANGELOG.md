# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/). `package.json` is the single source of the version; see [docs/development.md](docs/development.md#releasing).

## [1.1.1] - 2026-12-23

### Changed
- Project instructions (`CLAUDE.md`) gain a scope control rule and a definition of "ship". No change to the app.

## [1.1.0] - 2026-12-23

### Added
- **Assistant Family look.** The app now uses the same green design tokens, buttons, inputs, chips, banners and rail as Code Review Assistant.
- **Dark theme.** The page follows the system light or dark setting. The printable report always prints light.
- **Top bar.** Jira status (live, imported data, demo data, loading, error), the storage status and a compact Refresh button sit next to the page title on both tabs.
- **Version in the rail.** The version is shown at the bottom of the left rail on every tab (before: only at the bottom of Settings).
- Icons for the app, the tabs, the rail toggle and Refresh.

### Changed
- The "Refresh Jira data" button in the filter row moved to the top bar as an icon button.
- The separate "Demo data" / "Live Jira data" chip is replaced by the Jira status chip. Manual tickets, and imported tickets shown beside live data, keep their own chip.
- Jira messages (missing project key, failed request) now also show on the Settings tab, and keyboard focus stays on Refresh while it loads.

### Fixed
- **1.0.1 did not load.** An unescaped apostrophe in `src/app.js` (Capacity baseline text) was a syntax error, so the page stayed blank. A test now parses every runtime script.

### Notes
- No change to calculations, Jira requests, stored settings and drafts, or declared capabilities.

## [1.0.1] - 2026-12-23

### Added
- `SECURITY.md` with the private vulnerability reporting route.
- `THIRD_PARTY_NOTICES.md`: the coin icon uses paths from Lucide (ISC License).

### Changed
- Demo data uses a neutral sample scenario and sprint names.
- `.claude/` is ignored.

## [1.0.0] - 2026-12-21

### Added
- **Estimation note.** An optional short note (up to 500 characters) per ticket explaining why the Story Point estimate was chosen, useful when there is no subtask breakdown. It saves with the ticket's draft and is included in the full report, the Markdown explanation, the Planning Poker text and the on-screen Explain estimation / Printable report when present.
- **App version display.** The installed version is shown at the bottom of the Settings tab. It is generated from `package.json`.
- **MIT license.** The project is now released under the MIT License (`LICENSE`).

### Notes
- Backward compatible: drafts saved before this version load with an empty note. Estimation calculations are unchanged.

## [0.1.0]

- Initial versioned state of the project (estimation, split editor, Jira import, exports, install as app). No tag was cut for this version.
