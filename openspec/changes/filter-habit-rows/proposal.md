# Proposal

## Why

A filter can show a habit and its moved entries as separate tasks. Project and label lists already let people check in from one habit row. This follows up on #48 in the fork, not a ROADMAP.md item.

## What Changes

- Use the project habit row in list results on “New view” and in saved filters while Habits is on.
- Hide records only when their open series also matches. Keep records that match alone, including results for a specific date.
- Leave query evaluation, boards, dashboards, search, Upcoming, Anytime, labels and projects unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: make filter lists an exception to the ordinary task row rule in “Habits in lists and the detail panel”.

## Impact

The web client changes how it presents matching tasks. No new dependencies, API changes, op changes or environment variables.
