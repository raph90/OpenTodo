# Design

## Context

rowSwipe.ts resolves a short left swipe as title editing and a full left swipe as Schedule. TaskRow already receives selection callbacks. Native lists dispatch their own intents.

## Goals / Non-Goals

Enter normal multi-select with the first swipe, then use normal taps and bulk actions. Keep edge navigation, vertical scrolling, long presses and completion intact.

## Decisions

- Use final right travel on release across mobile lists. From 48 CSS pixels, show Select and enter multi-select on release. At 96 px switch to Complete or Reopen on tasks and subtasks. Keep Schedule on the left at 96 px. Never select before release. On notes, activities, projects and other selectable rows without completion keep Select through full travel. An accidental short pull springs back. Preserve direction mirroring and ignore velocity when a short pull can select. Use each list’s selection callback and swallow the synthetic click. Disable row actions while selecting.
- Update the icon, word, haptic threshold, first-use hint, accessibility map and menu alternatives together. Reuse existing row and selection bar. No layout or new pattern, shortcut, chrome row, property, destination or scroll region.
- On native lists use the engine's existing selection via a hosted list handoff where needed. Keep task semantics in the web engine. No persistent data, schema, dependency, image or material memory change.

## Risks / Trade-offs

Dragging back from Complete to Select must update the icon and action before release. Preserve horizontal table scrolling in scrollable regions. Keep scheduling and editing available from the menu. Test cancellation, direction reversal and the transition to bulk controls.

## Migration Plan

Update web and native feedback with their handlers. No data migration. Reverting the gesture leaves task data untouched.

## Open Questions

Activities depends on the existing activities-select work in the separate Activities worktree.
