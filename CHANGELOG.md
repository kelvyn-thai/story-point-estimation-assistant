# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/). `package.json` is the single source of the version; see [docs/development.md](docs/development.md#releasing).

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
