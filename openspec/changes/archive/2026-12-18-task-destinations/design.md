# Design

## Context

`TaskPageView` has a project breadcrumb. `PhoneTaskPage` reserves the bar for Back, optional stepping and the menu. Both use `TaskActionsMenu` and `useTaskDetail`.

## Goals / Non-Goals

Use the same destinations on both pages. Keep navigation separate from changing a task. No new routes, writes, data fields or dependencies.

## Decisions

- Resolve the project from the existing local projects and show its name as a menu description. Use the existing project route, returning via the trail when the task came from its own project. Keep `onOpen` for the parent so browser Back works.
- Use the existing menu rather than adding buttons to the phone bar or changing what the project row does. Keep the phone stepping controls first. No layout changes, additional chrome, properties, sidebar destinations, scroll regions or shortcuts.

## Risks / Trade-offs

- The panel shares the menu → scope the new project action and destination descriptions to pages.
- A related record may disappear during sync → show only resolved destinations that are not deleted.
