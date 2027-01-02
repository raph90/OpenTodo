# Proposal

## Why

One goal can serve several purposes. "Run twice a week" should contribute to both "Fitness" and "Train for a 10K" without copying check-ins or letting a race deadline change the fitness plan.

## What Changes

- Choose "Goal" in "Breakdown" to add an existing goal with a weight specific to this parent.
- Show the same goal under every open parent in the sidebar and Goals list. Manage parents from the child too.
- Keep shared dates independent. Score each relationship for its parent's period. Preserve existing single-parent behavior.
- Prevent loops and duplicate links. Removing a link never deletes a goal.
- Show each descendant's planned items once in every parent plan and its score. Show a subproject's own dates in its parent project row.

Out of scope: sharing between users, copying plans, new metrics and changing unrelated trackers. No matching ROADMAP.md item; this is a fork improvement.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `goals`: multiple parents, independent weights and periods, navigation and offline conflict handling.
- `goal-plans`: inherit existing items without copying assignments.
- `project-organization`: show subproject dates beside the name.

## Impact

Update goal editing, scoring, charts, navigation, plans and subproject rows. Reuse personal links and existing sync and export paths. No new routes, dependencies or environment variables.
