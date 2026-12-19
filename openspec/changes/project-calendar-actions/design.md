# Design

## Context

`projectCards` adds active and completed counts and compares wall times. `useCalendarSidePanel` reads the explicit panel choice rather than the tablet default. See the proposal for the user impact.

## Goals / Non-Goals

Use existing local queries and navigation rules. Do not widen edit access, change layout or add a second preference.

## Decisions

- Use the pending count already computed by project health rather than deriving a total from rounded progress. Keep active counts for Areas. Use `compareDue` with the viewer's zone and compare list positions on ties instead of relying on database iteration.
- Resolve the task's accessible project independently from editor choices. Observe the parent locally. Finish menu dismissal before navigating rather than guessing when Back will complete.
- Check numeric priority rather than label presence. A name changes presentation, not the reset value.
- Filter calendar selection by item kind before following tasks, preserving habit series mapping. Reuse the list panel decision instead of adding calendar breakpoints.

## Risks / Trade-offs

- Stale navigation after sync: test an open page while relationships change.
- History races: exercise touch menu dismissal and subsequent Back.
- Tablet overrides: cover explicit page and implicit panel separately.

No data model changes or dependencies. No new rows of chrome, visible properties, sidebar destinations, scroll regions or shortcuts. Existing screens stay within the interface budget.
