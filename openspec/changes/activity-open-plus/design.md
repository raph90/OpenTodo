# Design

## Context

The list has a separate chevron to open the page. The chip shows a plus, but its entire surface logs. Both use the same press gestures.

## Goals / Non-Goals

Keep quick logging in one action without making readers undo unwanted entries. Leave daily totals, history and the explicit Log dialog alone.

## Decisions

Use sibling native buttons in both places rather than nesting a second target inside a clickable row. Move the existing route to the name and the existing serving action to “+”. Keep the amount gestures on both targets so a familiar long press still works. Use the existing op and Undo path with no data model or dependency changes.

The controls fit in the existing list and scrolling chip strip. No new screen, layout, chrome, task properties, sidebar destinations, vertical scroll regions or shortcuts.

## Risks / Trade-offs

- Adjacent phone controls could overlap → give each its own touch area.
- A long press could trigger a second action on release → suppress the follow-up click and test that the dialog alone opens.
