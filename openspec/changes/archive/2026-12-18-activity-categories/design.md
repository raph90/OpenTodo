# Design

## Context

Activities are tasks. Both lists already order by position then title. Activities can appear under several stats, and Measures appends numbers derived from habits.

## Goals / Non-Goals

**Goals:** Share category choices and keep list preferences independent.

**Non-Goals:** No second label catalogue or changes to logs, readings, effects or task queries.

## Decisions

1. Reuse `task.labels`. Add `measure.labels` as a string list of IDs defaulting to `[]`, like `note.labels`. Names remain encrypted on `label.name` for encrypted accounts. Copying names would leak content and break renames. Save assignments through existing form ops only when changed.
2. Reuse the multi-select Combobox and removable label chips from the note editor. Both tabs suggest live labels and support creating a label. Only resolve labels visible in the current workspace. Keep distinct IDs separate. Preserve hidden, unknown and deleted IDs on edit, but omit them from groups.
3. Use shared pure functions to sort a copy and build nonempty groups by label ID in alphabetical order. Break equal titles by existing order. Keep stat groups in stat order. Do not flatten groups to calculate totals.
4. Use existing header menus and list group headers, not extra toolbars or a new layout. Follow “The control for a setting” and “One feature, one place” in the design patterns. Keep at most two header rows and one scroller, with no new visible task properties, shortcuts or sidebar entries.
5. Store choices per tab in `createStoredValue`. Read the existing `ot.activities.byStat` value `1` as stat grouping. Sorting changes neither synced positions nor other surfaces.

## Risks / Trade-offs

- Concurrent edits to one label list → follow the existing whole-list conflict rule, not a union that resurrects removed labels.
- Older data without the new field → read as empty, no backfill. Older clients can ignore it.
