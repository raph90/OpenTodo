# Design

## Context

`GoalInput` and the op schema already support nullable `goal.icon`. `GoalForm` does not expose it. The goal list, sidebar, page and trackers each render titles separately.

## Goals / Non-Goals

**Goals:** Use one catalogue and preserve existing goal data and layout.

**Non-Goals:** No new storage, colour editor, navigation or changes to goal calculations.

## Decisions

- Reuse `IconPicker` beside the title, as in the habit form, rather than adding the full stat colour controls. Keep the selection in the form until save. Pass the name or `null` through existing goal actions. Omit unchanged icons from edit patches to avoid overwriting a concurrent choice.
- Use `CatalogueIcon` as decoration rather than text or a separate action. Keep the existing title alone when no icon is set. Keep title truncation, progress and tree controls intact.
- Reuse the current form and row patterns without a new screen or layout. No new chrome rows, task properties, sidebar destinations, scroll regions or shortcuts count against the interface budget.

## Risks / Trade-offs

- Long titles may crowd the icon → keep the icon fixed and truncate the title on narrow screens.
- Fork PR #96 touches the same components → keep changes next to goal titles and independent of tab order or routing.
