## Context

`StatDetail` shares `StatEffectsEditor` between effort effects and measured holds. The editor already owns a source popover and individual save actions.

## Goals / Non-Goals

Keep one editor and one set of writes. Do not change “Held by”, composite members, the data model or the op schema.

## Decisions

- Use the requested modal instead of an inline form. Keep the section in its current position and use the existing `Dialog` pattern as in `StatForm`. No new layout or pattern needs a proposal story.
- Mount the effort editor only while open. Use the trigger for focus return and the standard Close action (design patterns: “Close or Done”). Do not introduce a second Save step.
- Before dismissal, let the focused Points field on an existing effect validate and save through its usual blur handler. Leave the Add form unsubmitted and let the source picker handle its own Escape.
- Keep one page scroller and one dialog body. Add no chrome rows, task properties, sidebar destinations or shortcuts.

## Risks / Trade-offs

- Nested Escape handling could close both layers. Test the source picker inside the real dialog.
- Long names and rule inputs could crowd a phone. Verify wrapping and access to Remove at 390 px.
