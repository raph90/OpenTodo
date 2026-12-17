# Design

## Context

`Sidebar` measures the available space and renders its navigation either above the scroll region or inside it. The sidebar rail and phone drawer share this component.

## Goals / Non-Goals

Use the existing short-window scroll behavior at all heights. Keep the workspace header, optional Schedule and footer outside the scroll region. Do not change the drawer's destination filtering, keyboard shortcuts or primary destination budget.

## Decisions

Remove the pinning branch and its measurement hook. Render the space switch, primary navigation and More at the start of the existing scroller. Changing only the threshold would leave two layout paths and resize logic for a distinction users no longer need. There is still one sidebar scroll region; this introduces no new visual pattern, control, shortcut, data field or dependency.

## Risks / Trade-offs

On a tall desktop the top destinations go out of sight when the user reaches later projects. That is the requested behavior; scrolling back restores them. Test both a tall desktop and the existing short-window layout, and retain the phone drawer's current tabs and More behavior.
