# Design

## Context

The space switch and Goals tab both use `/goals`. Only Stats and Measures have explicit tab paths. The desktop sidebar and phone drawer share the same navigation.

## Goals / Non-Goals

**Goals:** Keep one source of tab selection across the screen and sidebar. Preserve existing device choices, including an explicit Goals selection.

**Non-Goals:** No new screen, layout, pattern, dependency, data model, op field or migration.

## Decisions

- D1. Resolve the explicit route before the stored tab. Fall back to Stats for missing or invalid values. Keep `ot.goals.tab` and its three values. Resetting it would discard prior choices.
- D2. Use the same selection action for a tab and its sidebar link. Save the choice only once navigation succeeds, including Goals when already on `/goals`. Keep the choice in memory if storage refuses it. Each `/goals` history entry keeps its own tab so Back and direct links do not change the choice for a new visit.
- D3. The maintainer chose the existing `SegmentedControl` and sidebar destinations (see “Where an item goes in the sidebar” in `docs/design-patterns.md`). Three primary links fit the limit of six. Keep the existing two header rows, task properties and scroll regions (at most seven properties and three regions). Add no shortcuts. Keep the separate Statistics page intact.

## Risks / Trade-offs

The longer space label may crowd the switch. Check both widths and the collapsed rail. Only rename labels for the space, not the Goals tab or trackers. This supersedes the older name in the pending goals proposal for this fork.
