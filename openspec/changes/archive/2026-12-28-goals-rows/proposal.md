## Why

The Goals tab listed goals as bordered cards with the dates on a second line, so a few goals filled the screen and the list looked unlike every other list in the Goals space. The owner asked for rows like the Activities rows.

## What Changes

- Open goals are flat rows of at least 44 px: title and dates on one line, then pace, plan score, percent and the week's trend. No card borders or gaps between rows.
- On a narrow list the secondary figures step aside by the list's own width: the dates below 36rem, pace and plan score below 30rem; the title, percent and trend always show.
- Once any goal has subgoals, every row keeps the fold's slot, so all titles start in one place. Subgoals stay indented under their goal.
- Completed goals use the same row height.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-editing`: the Goals screen's rows (new requirement) and the fold's slot (modified).

## Impact

Web only: `web/src/app/goals/GoalsScreen.tsx` and its test. No server, API, op schema or storage change.
