# Design

## Context

`GoalForm` writes one `parent_id`. `goals.ts` reads contributing children from that field. Existing `subgoal` links only supply weights and can outlive a former parent. `buildGoalTree` assumes a single path. Treating old weights as membership would silently bring back removed relationships.

## Goals / Non-Goals

Keep a single identity, history and plan. Do not change the generic project tree, duplicate goal data or introduce a migration that creates links on read.

## Decisions

1. Represent new memberships with personal `goal_link` rows using a distinct `target_kind` of `goal`, a deterministic ID per parent and child, and the existing weight. Add an optional boolean for contribution on these links, default true. Preserve all legacy fields, including the old weight lookup. Prefer a live legacy pair over a duplicate and unlink both representations together. Write explicit changes only through `mutateMany`. A list of parent IDs would lose independent offline additions.
2. Build one relationship index for scoring, forms and navigation. Reject self-links and any path back to the parent. On sync, process legacy pairs first, then new pairs in stable ID order; skip edges that close a loop. Keep ignored links removable in the editor. Omit deleted endpoints. Do not create repair ops. Different pairs sync independently; concurrent writes to one field use its existing clock.
3. Only `planSubGoalDateClamps` for an unshared legacy pair can change child dates. Never clamp on link or unlink. Use `subgoalPeriod` for each parent, including the existing ongoing-parent exception. Use the resolved links for latest-value eligibility, history, charts and explanations. Cache by goal and effective window, not by goal alone. Average direct children, not flattened descendants. A shared child can influence two branches but never appears as another implicit input at their common ancestor.
4. The maintainer chose repeated placement over a single home. Use path keys for rendered rows, goal IDs for editing, pinning and local folds. Expand visible branches lazily. Keep existing list order, widths, keyboard controls and temporary ancestor reveal. Add "Goal" to `GoalPage`'s picker. In `GoalForm` compare editable parent rows with a compact picker in `Proposals/multi-parent-goals` before changing layout. Use "The control for a setting" in `docs/design-patterns.md` and record the chosen editor in `docs/design-decisions.md`. No new shortcuts or destinations. Keep at most two chrome rows, seven default task properties, six primary destinations and three scroll regions.

5. Expand direct plan memberships to ancestors using the resolved relationships, including placements without progress contribution. Deduplicate by task ID per goal. Use the same projection for the goal page, list score and Plan tab. Keep global counts unique. Completion acts on the original. Never pass a parent ID to a removal action for an inherited-only item.
6. Use the existing date formatting in `SubProjectRow`. Keep the name, counts, folding and task drops. No new stored dates or controls.

## Risks / Trade-offs

- Different parent windows can produce different scores. Show the period and weight in each calculation; opening the child still shows its own dates.
- Older clients only understand one parent. Upgrade clients before editing shared goals. No new dependencies, network calls, routes or mandatory settings. Memory grows with links and visible paths.

## Migration Plan

Ship the additive schema and readers before enabling writers. Regenerate op and API snapshots. Verify export and restore with legacy and new links together. Roll back by disabling new editing while preserving links, rather than rewriting or deleting them.
