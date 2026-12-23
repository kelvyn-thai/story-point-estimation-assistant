## ADDED Requirements

### Requirement: Assistant Family tokens
The stylesheet SHALL define colors, radii, spacing and shadow through the Assistant Family semantic tokens (`--background`, `--foreground`, `--card`, `--border`, `--primary`, `--primary-hovered`, `--primary-foreground`, `--accent-2`, `--neutral-*`, `--success-*`, `--warning-*`, `--danger-*`, `--info-*`, `--ring`, `--r-*`, `--sp-*`), with light values equal to those in Code Review Assistant v1.8.1. Component rules SHALL NOT contain hardcoded color values, except the coin icon stroke.

#### Scenario: Primary color
- **WHEN** the app renders in light theme
- **THEN** primary buttons and the selected tab use `#0F766E`

#### Scenario: No stray colors
- **WHEN** `styles.css` is searched for hex or rgb colors outside the token blocks
- **THEN** the only match is the coin icon stroke

### Requirement: Light and dark themes
The app SHALL render a light theme and a dark theme and SHALL follow the system color scheme. No theme setting is stored.

#### Scenario: System dark
- **WHEN** the system color scheme is dark
- **THEN** backgrounds, text, borders, chips, banners, tables, modals, popovers and toasts use the dark token values

#### Scenario: Contrast
- **WHEN** either theme is rendered
- **THEN** body text and control labels meet WCAG AA contrast (4.5:1) against their background

#### Scenario: Print
- **WHEN** the printable report is printed while the system is in dark mode
- **THEN** the report prints with light colors

### Requirement: Shared component styling
Buttons, icon buttons, inputs, selects, textareas, cards, chips, banners, tables, modals, popovers and toasts SHALL use the shared tokens and SHALL keep visible hover, focus-visible, disabled and invalid states in both themes.

#### Scenario: Focus ring
- **WHEN** a control receives keyboard focus
- **THEN** a focus ring in `--ring` is visible in both themes

#### Scenario: Invalid field
- **WHEN** a field is marked invalid
- **THEN** it shows the danger border and background in both themes

### Requirement: Behavior is unchanged
The restyle SHALL NOT change estimation results, Jira requests, stored data or declared capabilities.

#### Scenario: Existing tests
- **WHEN** `npm test` runs
- **THEN** all tests that passed on v1.0.1 pass

#### Scenario: Capability gate
- **WHEN** `node scripts/check-capabilities.mjs` runs
- **THEN** it passes with `release/capabilities.json` unchanged
