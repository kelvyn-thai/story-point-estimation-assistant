# Estimation framework

Reference for the sizing table and the calculation rules. The source of truth is [`src/core.js`](../src/core.js) and [`tests/core.test.js`](../tests/core.test.js). For a worked example see the [README](../README.md#estimation-example).

Terms: a **Coin** is the technical sizing unit (the label is editable in Settings; stored field names stay `ts`, `avgTS`, `refTS`, `abbr`). A **Story Point (SP)** is the team-agreed estimate. Coins never replace Story Points; they feed a proposal that Planning Poker decides.

## Frontend Technical Sizing Framework

Default table (`REF_ROWS` in `src/core.js`). Each subtask picks one reference task. If the task allows one value, the Coin value is fixed. If it allows several, the assessor picks one. "Custom assessment" accepts any positive number.

| Reference task | Complexity | Amount of work | Allowed Coins |
|---|---|---|---|
| Update UI copywriting | Small | Low | 1 |
| Add field to existing form without API changes | Small | Low | 1 |
| Update component display logic | Small | Low | 1 |
| Add new React component | Moderate | Medium | 2 |
| Add new shared UI component | Moderate | Medium | 2 |
| Create simple UI form | Moderate | Low | 2 |
| Create table/listing UI | Moderate | Medium | 2 |
| Integrate API for UI form | Moderate | Low | 2 |
| Update existing API integration | Moderate | Low | 2 |
| Integrate GET API for listing | Depends on filtering | Medium | 2 or 3 |
| Capture analytics event | Depends on integration and testing | Medium | 1, 2 or 3 |
| Apply new token to shared UI component | Not specified | Medium | 1, 2 or 3 |
| Integrate multiple APIs for one form | Complex | High | 3 |
| Create complex UI form | Complex | High | 3 or 5 |
| Apply/replace component styles | Depends on affected scope | Medium | 3 or 5 |
| Create UI component with complex animation | Depends on animation complexity | High | 3 or 5 |
| Implement module/page | Requires further breakdown | High | 5 or 8 |
| Install and use new library | Requires further breakdown | Medium | 5 or 8 |
| Refactor large frontend code | Large and complex | High | 8 or 13 |
| Upgrade library version | Requires further breakdown | High | 5, 8 or 13 |

The table is editable in Settings (add, rename, change allowed values, remove, reset to the original). Allowed values accept `2, 3`, `2 or 3` or a range such as `1-3` (`parseTSValues`).

## Calculation rules

| Rule | Behaviour | Code |
|---|---|---|
| Total Coins | Sum of assessed subtasks. Blank, zero, negative or non-numeric values are *unassessed*, never zero effort. | `toTS`, `totalTS` |
| Raw SP | Total Coins × (Reference SP ÷ Reference Coins). Not rounded before normalization. Default reference: 15 Coins = 3 SP. Returns n/a if the total or either reference value is not positive. | `rawSP` |
| Suggested SP | The nearest value on the configured scale (default 1, 2, 3, 5, 8, 13, 21). **A tie goes to the higher value.** Below the smallest value clamps to it, above the largest clamps to it. | `nearestScale` |
| Suggested range | The scale values at or just below and above the raw SP, shown as "review a–b" when they differ. | `spBand` |
| Proposed SP | The user may pick a value other than the suggestion. It applies at once; no reason is asked. | `effectiveSP` |
| Baseline capacity | Historical subtasks per sprint × average Coins per subtask. Default 5 × 3 = 15 Coins per developer per sprint. A historical reference, not a delivery target. | `baselineCapacity` |
| Available capacity | The per-draft override if set (blank means baseline, `0` means zero), else the baseline. Older saved drafts may carry leave, other, meetings or incidents adjustments; those are still subtracted, there is no UI to set them, and the result is never below 0. | `availableCapacity` |
| Capacity utilization | Total Coins ÷ available Coins, rounded to a whole percent. If available capacity is zero or negative the result is `n/a` (never Infinity). "Exceeds" means total > available. | `utilization` |
| Partial estimation | While any subtask is unassessed, totals cover only the assessed ones. The page and exports say so and do not claim the Work fits capacity. | `compute`, `calcLines` |
| Calibration status | Shown as "calibrated" only when marked so **and** at least one team reference story has Coins and SP. Otherwise "assumed". | `calibrationStatus` |

Utilization above 100% is a prompt to review scope, not a verdict. It is "not a delivery date".

## Splitting a Story

The split editor groups assessed subtasks into independent deliverables.

- **Suggest groups from capacity** (`suggestSplit`) packs assessed subtasks into groups that each fit the available capacity, filling each group as close to capacity as possible. A subtask larger than capacity gets a group of its own. It returns no split if only one group results.
- A split reconciles (`checkSplit`) only if no subtask is duplicated, unknown or unassigned, and the group totals equal the total of assessed subtasks.
- Each group gets its own raw SP, suggested SP and suggested range with the same rules as above. A group SP can be overridden.
- Group SPs are independent re-estimates and are **not added** to the parent proposal; they may not sum to it.
- Deployability of each group defaults to "Not assessed". The app does not assert it.
- Unassessed subtasks are outside the reconciliation.
