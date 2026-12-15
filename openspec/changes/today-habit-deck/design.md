# Design

## Context

- **The cards.** `TodayStrip` (`web/src/app/habits/TodayStrip.tsx`) draws Today's habit cards on both the phone (`PhoneList.tsx`) and the desktop (`TaskListView.tsx`).
  - Below 30 rem, `stripGrid` switches to the `stacked` layout, with the mark above the title. That is a narrow tile, not a deck.
  - A card has two buttons: the ring (`data-strip-check`) and a title button stretched over the card that opens the habit.
  - The cards have no gestures.
- **Instances.** A habit with two or more `habit_times` and no daily amount has instances.
  - Each instance can get a `habit_instance` record (`series_id`, `date`, `time`, `moved_to`, `outcome`), keyed `series:date:time`.
  - `moveInstance` (`web/src/lib/habitInstanceActions.ts`) moves a pending instance for today only, and its reminder with it.
  - For a habit with one time, it writes the same record keyed at the due time, and shifts that day's reminder.
  - Nothing gives an untimed habit a time for one day.
- **Drag.**
  - `beginDrag` (`web/src/lib/dnd.ts`) lifts a touch after a 350 ms hold and finds drop targets by data attributes.
  - Today's list yields `DayDrop` / `GroupDrop` (`viewOrderMove.ts`).
  - The calendar yields `{type:'slot', date, start}` (`calendarDrag.ts`).
  - Today's timeline rows are drawn by `DayEntryRow`.

## Goals / Non-Goals

**Goals:**
- One deck component for narrow Today lists. Its gestures must not fight the list's vertical scroll.
- Placing reuses the instance move, so its reminders, convergence and Undo are the ones the calendar drag already has.

**Non-Goals:**
- A desktop deck.
- Placing on another day.
- New instances beyond a habit's times.
- Any server, REST, MCP or `ot` change.

## Decisions

**D1. The deck replaces the narrow strip, inside `TodayStrip`.**
- `stripGrid`'s `stacked` branch renders a new `HabitDeck`, which reuses `HabitCard`'s ring and open buttons. The ring keeps its behaviour, names and Undo for free.
- The swipe order is component state, keyed by the logical day. It is never written: it isn't data anyone else needs, and writing it would make swipes sync noise.
- Alternative considered: a separate phone component in `PhoneList`. Rejected, because the width switch already lives in `TodayStrip`, and a tablet's narrow pane should get the deck too.

**D2. Gestures.**
- A horizontal move past 8 px, while the move is more horizontal than vertical, claims the pointer. The deck sets `touch-action: pan-y` so vertical scrolling stays native.
- Release past 35% of the card's width, or a fast flick, sends the card to the back. Anything less settles it.
- A still 350 ms hold lifts the card for placing (`beginDrag`'s hold). A horizontal move before the hold is a swipe, and a still hold is a lift, so the two never clash.
- The swipe logic is shared with `useRowSwipe` (`RowSwipe.tsx`) where its thresholds fit.

**D3. One "place" planner.** A new `planPlace(seriesId, to)` in `habitInstanceActions.ts` picks what to move:
- **A habit with instances:** the first pending instance with no `moved_to` today, in set-time order. Then it calls `moveInstance`.
- **A habit with one time:** `moveInstance` at its due time.
- **A habit with no time:** a `habit_instance` record keyed by the empty set time (`time: ""`) with `moved_to: to`.
  - Readers that build today's rows (`habitEntries`, the calendar projections, `dayInstances` for a habit with no times) read that record as today's time.
  - No reminder is created.
  - This needs no op schema change: `time` is already a free string, and the key stays `series:date:time`.
  - An older client ignores a record whose time is not a set time, as `dayInstances` already does, so it shows the habit untimed.
- Alternative considered: a one-day `due.time` on the series. Rejected, because the series' due time is its every-day time. Changing it for one day would need a revert on rollover, and that write races with other devices.

**D4. "To place" count.**
- Pure: it counts pending instances without `moved_to` today, or 1 or 0 for any other habit, and is 0 once the day is kept or skipped.
- It is computed in `TodayStrip` from the rows it already reads, offline and live.

**D5. Drop targets.**
- The lift uses `beginDrag` with an `onDrop(key)` that understands:
  - The calendar: an untimed habit's drag from today's top row onto a slot of today (`CalendarView` onDrop), and its placed block's drag again. A timed habit's block keeps its own move.
  - Today's timeline time keys.
  - Today's part headings and list area (`GroupDrop` / `DayDrop` for today).
- A time places directly.
- A part, or the list, opens a `When?` sheet. It uses the existing `TimeField` (`web/src/app/datetime/TimeField.tsx`), opens at the part's first hour, and places on Done.
- Any other key settles back.

**D6. Every day at…**
- The placement's toast carries Undo and **Every day at HH:MM**. The action writes `habit_times` through the habit form's existing save path: it replaces the moved set time and re-sorts, or sets the due time for a one-time or untimed habit, and gets its own Undo.
- The instance's `moved_to` is then cleared, because the set time now equals it.

**D7. Skipped / Failed group.**
- `useDoneSplit` returns `done` (kept or tiny) and `settled` (skipped or failed) separately, both with the same "seen open" rule.
- `DoneToday` becomes a small `SettledGroup` that takes a title and its own fold flag. It renders twice: Done today, then Skipped / Failed. The screens get one extra line each.
- Alternative considered: one group with sub-headings. Rejected, because two plain folds match how completed tasks read and keep each count honest.

**Interface budget.**
- The deck takes the strip's place above the list. It adds no chrome row and no task property, and it scrolls with the list, adding no scroll region.
- The deck's count sits in the existing "Habits" link row.
- The Skipped / Failed group is a folded group at the end of the list, like Done today, so it adds no chrome row and no scroll region.
- No new shortcut. The deck's Left and Right arrows act only while the deck itself has focus, as a widget's own arrow keys (like a list's), so the shortcut registry gains no entry.

**Data model.** No new field.
- An untimed habit's placement uses `habit_instance` with `time: ""`.
- **Every day at…** writes existing `habit_times` or `due`.
- **Dependencies:** none. Image size and memory are unchanged.

## Risks / Trade-offs

- [A swipe read as a scroll, or the reverse] → direction lock at 8 px with `pan-y`, plus tests on a real phone before merge (the iOS and Android shells), as `useRowSwipe` was.
- [The `time: ""` record is new to every reader] → on the server, only push's `instanceQuiet` reads instance records, and it looks up records by set time, so it never matches `""`. The server's views (MCP `get_habit`, the calendar feed) show the habit untimed that day, which is harmless and out of scope.
- [A long press on a card now lifts instead of doing nothing] → the ring and the open button still take taps, and the lift asks for a still hold, as task rows do.
- [Placing the "next" instance may not be the one the person meant] → the confirmation names the instance ("08:00 dose moved to 09:30"), and Undo restores it. The calendar still moves any specific instance by its own block.
