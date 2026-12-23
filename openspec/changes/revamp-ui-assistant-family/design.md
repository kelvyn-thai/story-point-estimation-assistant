## Context

- App: `story-point-estimation-assistant` v1.0.1. Rollout path U (update), audience public (MIT, `SECURITY.md`), effort Standard.
- Stack: plain HTML, one `styles.css` (221 lines), vanilla JS with a small `h()` DOM helper in `src/ui.js`. No React, no build step, no dependencies. The brief names a React composition skill; it does not apply here.
- Current look: private variables (`--bg`, `--accent: #3b3fc4`, ...), light only, about 20 hardcoded colors in component rules. Shell is already a collapsible sidebar (`.shell`, `.sidebar`, `S.navCollapsed` persisted as `ui.navCollapsed`). Version is shown only at the bottom of Settings.
- Reference: Code Review Assistant v1.8.1, `src/app/index.template.html`. OBSERVED there: token block (`--brand-600: #0F766E`, neutrals, semantic success / warning / danger / info pairs, `--ring: #0EA5E9`, `--r-xs: 4px`, `--r-sm: 8px`, `--sp-*`, `--nav-w: 256px`, `--nav-w-mini: 48px`), a `.pane-head.top` with logo and `h1`, `.nav` buttons at 36px, `.icon-btn` at 36px, `.rail-foot` with `.ver`, font stack `"Nunito Sans Variable","Nunito Sans",system-ui,...`. OBSERVED: no dark theme in the reference (no `dark` or `prefers-color-scheme` in the template).
- Approval: the owner asked for autonomous execution with one review of the final result before release. Checkpoints 1 and 2 are folded into that review; commit, push, tag and publish still need their own approval.

## Goals / Non-Goals

**Goals:**
- Same tokens, shell pattern and component look as Code Review Assistant.
- Light and dark themes.
- Jira and storage status plus Refresh in one compact top bar; version visible everywhere.
- Zero behavior change; all existing tests and the capability gate pass.

**Non-Goals:**
- Slack, report, schedule and submission UI (not part of this app).
- A shared CSS package across apps, a build step, a framework migration.
- A manual theme switch or any new stored setting.
- Restructuring the estimation or settings screens beyond restyling and spacing.

## Decisions

1. **Copy the reference token block into `:root` and rename usages in `styles.css`.** Alternative: keep the old variable names and only change their values. Rejected: the family apps would keep two vocabularies and the next shared component could not be pasted across. The rename is a search and replace inside one file.

2. **Dark theme through `@media (prefers-color-scheme: dark)` overriding the same tokens, with `color-scheme: light dark`.** Alternative: a toggle stored in `ui`. Rejected for now: it adds a setting and a storage write for something the system already knows. Dark values are derived from the same teal and neutral ramps and checked for AA contrast; they are new, so they should be carried back to Code Review Assistant later (separate change).

3. **Keep the rail, restyle it to the reference.** The brief says "application header"; the reference puts the icon and name in the rail head, and this app already has the rail with a persisted collapse state. Rail head: icon + name + collapse button. Rail foot: install row, then `#app-version`. Widths move to `--nav-w` / `--nav-w-mini`. The 800px breakpoint behavior (rail becomes a top bar) stays.

4. **Top bar in the main pane replaces the status parts of `.page-head`.** It holds the page title, a Jira chip, the existing storage chip (`paintStorageChip`, unchanged logic) and an icon-only Refresh that calls the existing refresh handler. The Jira chip is a pure function of `S.jira.status` and ticket source: `Jira · live`, `Jira · demo data`, `Jira · loading…`, `Jira · error`. No new connector call. Existing banners with the full message stay.

5. **Icons are inline SVG from Lucide through one `icon(name)` helper beside `coin()`.** Needed: app logo, estimation, settings, refresh, collapse / expand. Alternative: text glyphs as today (`«`, `E`, `S`). Rejected: the reference uses SVG icons. No dependency is added; paths are inlined and listed in `THIRD_PARTY_NOTICES.md` (ISC, same as the coin).

6. **Font: use the reference font stack as written, without bundling a font file.** The stack falls back to the system font when Nunito Sans is not installed, which is also what the reference does when its font is absent. Checked: the reference names the font only in its stack and ships no font file, so neither does this app.

7. **Version footer moves from Settings to the rail foot and keeps `id="app-version"`**, so `tests/version.test.js` and the rollout skill's version check keep working.

8. **Version 1.1.0** (visible feature, no breaking change).

## Risks / Trade-offs

- [Claude Artifact window may not pass the system color scheme to the page: UNVERIFIED] → Check in the real artifact window during QA. If it does not, the app stays light there; record it as a known limitation and reopen the toggle decision.
- [Standalone browser QA is not the Artifact runtime] → Report the two separately; do not claim runtime readiness from the local demo.
- [Hardcoded color missed, unreadable in dark] → Grep for hex / rgb outside the token blocks as a test; screenshot every screen, modal and popover in both themes.
- [Print report inherits dark colors] → Force light tokens inside `@media print`.
- [Public audience needs the Codex review for the release candidate; availability in this session UNVERIFIED] → Verify routing before delegating; if unavailable, report as a blocker for release, not for the review of the result.
- [Docs screenshots go stale] → Recapture all eight `docs/images/*` with synthetic demo data.

## Migration Plan

No data migration. Stored `settings`, drafts and `ui` are untouched. Rollback: revert the commit and republish the previous version in place.

## Open Questions

- Does the Artifact window honor `prefers-color-scheme`? (QA, real window.)
- Should the dark tokens be back-ported to Code Review Assistant and Daily Report Assistant? (Separate changes.)
