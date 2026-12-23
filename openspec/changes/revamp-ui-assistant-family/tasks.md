## 1. Baseline

- [x] 1.1 Create a feature branch from `main` (no work on `main`)
- [x] 1.2 Run `npm test` and `node scripts/check-capabilities.mjs`; record the results as the v1.0.1 baseline
- [x] 1.3 Run `npm run demo` and capture "before" screenshots with synthetic data: Estimation, Settings, collapsed rail, import modal, explain modal, baseline popover, at 1280px and 360px
- [x] 1.4 Check whether Code Review Assistant ships a Nunito Sans font file and under which license; note the answer in design.md decision 6

## 2. Tokens and themes

- [x] 2.1 Replace the `:root` block in `styles.css` with the Assistant Family tokens (light values from Code Review Assistant v1.8.1) and rename every old variable usage
- [x] 2.2 Replace all hardcoded colors in component rules with tokens (coin stroke excepted)
- [x] 2.3 Add the dark token block under `@media (prefers-color-scheme: dark)` and set `color-scheme: light dark`
- [x] 2.4 Keep print light: dark tokens are scoped to `@media screen`
- [x] 2.5 Add a test that fails when `styles.css` has a hex or rgb color outside the token blocks

## 3. Shell

- [x] 3.1 Add `icon(name)` to `src/ui.js` beside `coin()` with the Lucide paths for logo, estimation, settings, refresh, collapse and expand; update `THIRD_PARTY_NOTICES.md`
- [x] 3.2 Rail head in `src/app.js`: icon, name, collapse button; navigation buttons with icon and label; widths from `--nav-w` and `--nav-w-mini`
- [x] 3.3 Rail foot: install row, then `#app-version`; remove the version line from Settings
- [x] 3.4 Top bar in the main pane: page title, Jira chip from `S.jira.status` and ticket source, existing storage chip, icon-only Refresh wired to the existing handler and disabled while loading
- [x] 3.5 Keep tab roles, keyboard handling, `ui.navCollapsed` read and write, and all disclosure texts unchanged

## 4. Components and layout

- [x] 4.1 Restyle buttons, icon buttons, inputs, selects, textareas, cards, chips, banners, tables, modals, popovers and toasts on the tokens, with hover, focus-visible, disabled and invalid states
- [x] 4.2 Adjust breakpoints so 360px has no horizontal page scroll and the rail turns into a top bar below 800px with icon, navigation and version
- [x] 4.3 Update `claude:search` and `theme-color` in `index.html`

## 5. Verification

- [x] 5.1 Run `npm test` and `node scripts/check-capabilities.mjs`; both pass and `release/capabilities.json` is unchanged
- [x] 5.2 Browser QA on the local demo in light and dark at 1280px, 800px and 360px: load demo, pick ticket, edit subtasks, split editor, explain and printable report, copy exports, import modal, Settings edits, collapse rail, reload and confirm persisted state
- [x] 5.3 Check AA contrast for text and controls in both themes; check keyboard navigation and focus rings
- [x] 5.4 Capture "after" screenshots matching 1.3, plus the dark theme
- [x] 5.5 Independent review in a separate session: `review-codes-feature-qa`, `review-codes-code-quality` and a UI/UX review against the Code Review Assistant reference; fix confirmed findings
- [ ] 5.6 Verify the routing for the Codex review required for a public release; run it or report it as a release blocker

## 6. Release preparation

- [x] 6.1 Bump to 1.1.0 by editing `package.json` and running `node scripts/sync-version.mjs` (not `npm version`, which commits and tags; those need approval); add the `CHANGELOG.md` entry
- [x] 6.2 Replace `docs/images/*` with the new screenshots and update `README.md` and `docs/user-guide.md` where the UI is described
- [x] 6.3 Present before / after screenshots, test results, review findings, known limitations and what did not run in the real Artifact window
- [ ] 6.4 Stop for the owner's review; commit, push, merge, tag and artifact update each wait for explicit approval
