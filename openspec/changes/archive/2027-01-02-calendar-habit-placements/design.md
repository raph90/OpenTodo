## Context

An untimed habit's placement today is one `habit_instance` record, key `(series, today, "")`, with `moved_to` the time (today-habit-deck D3). The calendar's `useCalendarProjections` turns the habit's task into a block at that time (`placedHabit`), so the row leaves today's top row. `placeHabit` moves that one record again when the block is dragged.

## Decisions

### D1 How many placements
An amount habit (a daily goal, no set times, not an avoidance habit) has `ceil(goal ÷ step)` placements a day, at most 12; any other untimed habit has 1. Drink water, 3 in steps of 1: 3.

### D2 Keys
The k-th placement is the record keyed `""` for the first and `"#k"` after (`"#2"`, `"#3"`). `time` is free text in the op schema; nothing reads `#k` as a clock time, since a habit with no set times has no instances. The first stays `""`, so today's data and older clients keep working.

### D3 The row and the blocks
While an n-placement habit (n ≥ 2) has placements left today and is not kept, its task stays in today's top row unplaced. Each placement is a block of its own, a `CalendarTask` copy at its time with `placement` naming its record; its block and selection id is the record's id, so three blocks of one habit never share an id. A habit with n = 1 is drawn as before.

### D4 Dropping
A drop of the row (no `placement`) places the next free key. A drop of a placed block moves its own record. Both are one change with Undo, offline too, through `placeHabit(seriesId, to, { key })`.

### D5 The card
`placeCount` of an n-placement habit is the placements left, so Today's card lifts while one is left and its drop places the next.

## Risks

- A block id that is not the task id: the calendar's task map gets an entry per placement id, pointing at the copy, and the drop handler reads the real id from the copy.
