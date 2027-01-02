## Context

Moving one occurrence writes an occurrence record: a task with `series_id`, `occurrence_date` (the series date it replaces) and its own `due`. Rows already say "occurrence" in the repeat mark's name, but the visible mark is the same repeat icon as the series.

## Goals / Non-Goals

**Goals:** tell a moved occurrence from the series at a glance, everywhere two can meet on one day.

**Non-Goals:** merging them, a prompt when both fall on one day, a mark on the series.

## Decisions

- D1. Moved means `series_id && occurrence_date && due?.date && due.date !== occurrence_date` (`movedFrom(task)` in `lib/recurring.ts`, returning the occurrence date or null). A time change alone is not a move.
- D2. The mark is a soft `Badge` in the accent hue, because the owner asked for a coloured pill and a date says more than "one-off". Text `t('from {date}', formatDate(date, 'long'))`; accessible name `t('moved from {date}', formatDate(date, 'full'))`. One component, `MovedFrom`, used by every surface.
- D3. On a list row it replaces the repeat icon: the pill already says it belongs to a series. The interface guide names it beside label chips as a row's pills.
- D4. On a timed block it follows the title on the first line and shrinks last (the title truncates first); it is in the block's spoken name.

## Risks / Trade-offs

- A short block has little room: the title truncates before the pill. Accepted: the date is the part that tells the two apart.
