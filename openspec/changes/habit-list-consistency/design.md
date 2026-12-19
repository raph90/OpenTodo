# Design

## Context

Filters and Upcoming substitute `ProjectHabitRow` for a task. The list still owns selection, grouping and drag targets. The phone summary draws `DayMark` separately from the deck. Amount check-ins use a separate plan from ordinary check-ins.

## Goals / Non-Goals

Reuse list state and check-in rules. Do not change the op schema, permissions, screen layout or dependencies. Existing controls stay within two header rows, seven default properties, six sidebar destinations and three scroll regions. No new shortcuts.

## Decisions

- Pass the list's display choices, selection and drop state through the habit binding instead of inferring them from children. A first child needs a preview too.
- Remove represented entries from the unfiltered allocation input. Keep the separate check on filtered matches so an entry matching alone stays visible.
- Allow a drag for personal order via `dayOrderIds`, not by making the task writable. Keep shared edits subject to project checks.
- Use today's outcome for each phone mark rather than treating every non-kept day as pending.
- Include `scheduledToday` changes when today's amount plan produces a check-in. Exclude the resulting record. A second write would split Undo.

## Risks / Trade-offs

- A historical edit could clear today's entries → test the date guard and preserve future entries.
- A viewer could trigger shared changes through a drop → test denied targets alongside a successful reorder.
