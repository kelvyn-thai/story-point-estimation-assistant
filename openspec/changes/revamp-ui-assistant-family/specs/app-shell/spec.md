## ADDED Requirements

### Requirement: Rail head shows the application identity
The rail SHALL show the application icon and the name "Estimation Assistant" at its top. When the rail is collapsed, the icon SHALL stay visible and the name SHALL remain in the accessible name.

#### Scenario: Expanded rail
- **WHEN** the app loads in a window wider than 800px with the rail expanded
- **THEN** the icon and the name are visible at the top of the rail

#### Scenario: Collapsed rail
- **WHEN** the user collapses the rail
- **THEN** only icons are shown, and each navigation button keeps its label as its accessible name

### Requirement: Navigation between Estimation and Settings
The app SHALL provide navigation between the Estimation and Settings tabs with an icon and a label per tab, and SHALL keep the existing tab roles, keyboard behavior and selected state.

#### Scenario: Switch tab
- **WHEN** the user activates the Settings tab
- **THEN** the Settings panel is shown and the Settings tab is marked selected

#### Scenario: Collapse state is remembered
- **WHEN** a user with a stored `ui.navCollapsed` value from version 1.0.1 opens the app
- **THEN** the rail opens in the stored state without any migration

### Requirement: Top bar shows connection and storage status
The main pane SHALL show a top bar with the Jira connection status, the storage status chip and a compact Refresh action. The status text SHALL come from the existing Jira and storage state; no new connection checks are added.

#### Scenario: Demo data
- **WHEN** no Jira project is set and demo data is shown
- **THEN** the Jira status reads as demo data, not as connected

#### Scenario: Jira error
- **WHEN** the last Jira load failed
- **THEN** the Jira status shows a warning state and the existing error message stays visible

#### Scenario: Refresh
- **WHEN** the user activates the Refresh action
- **THEN** the same refresh as in version 1.0.1 runs, and the action is disabled while loading

#### Scenario: Refresh has an accessible name
- **WHEN** the Refresh action is rendered as an icon-only button
- **THEN** it has the accessible name "Refresh"

### Requirement: Version is visible on every tab
The app SHALL show the version as `vX.Y.Z` from `src/version.js` in a compact footer, in an element with `id="app-version"`, on both tabs.

#### Scenario: Estimation tab
- **WHEN** the Estimation tab is open
- **THEN** the version footer is visible

### Requirement: Privacy and storage disclosures are preserved
The app SHALL keep the existing Jira read-only, no-credentials and per-user storage disclosure texts unchanged in wording.

#### Scenario: Settings disclosures
- **WHEN** the user opens Settings
- **THEN** the Jira and storage disclosure paragraphs from version 1.0.1 are present with the same wording

### Requirement: Layout adapts to window width
The shell SHALL remain usable from 360px to wide desktop widths without horizontal page scrolling. Below 800px the rail SHALL become a horizontal bar that still shows the icon, navigation and version.

#### Scenario: Narrow window
- **WHEN** the window is 360px wide
- **THEN** the page does not scroll horizontally and both tabs are reachable

#### Scenario: Wide table
- **WHEN** the subtask table is wider than its card
- **THEN** only the table scrolls horizontally
