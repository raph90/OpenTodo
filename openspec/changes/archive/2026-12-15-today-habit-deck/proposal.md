# Proposal

## Why

On a phone, Today's habit cards are a row of small tiles. They are cramped, and they don't feel like the day's check-ins. The owner asked on 2026-12-14 for a deck of cards to swipe through and tap.

On 2026-12-15 the owner also asked to plan the day from the cards: hold a habit's card, drag it into the day and say when it will happen. A habit done three times a day can be dragged three times.

## What Changes

- **A deck on a phone.** On a narrow Today list, the habit cards become one stacked deck. The top card is large, with the cards behind it peeking out, and "N left" counts the habits not yet done.
  - Swiping the top card aside shows the next card, and the swiped card goes to the back of the pile.
  - The ring checks the habit in, with Undo. The rest of the card opens the habit.
  - A habit done today stays in the deck, tinted, behind the ones still due.
  - The wide row of cards is unchanged.
- **Place a habit from its card**, on a phone and on a desktop. Holding a card (a mouse press-and-drag, or a touch long press) lifts it, and dropping it into the day places today's next unplaced occurrence:
  - On a time in Today's timeline or the Day or Week calendar, it lands at that time.
  - On a part of the day in Today, or anywhere in Today's list when parts are off, a small "When?" time picker opens on that part's first hour, and the choice places it.
  - Placing is for today only, with Undo. The confirmation also offers **Every day at 16:30**, which makes that time the habit's own.
- **Skipped / Failed on the Habits screen.** A habit skipped or failed today moves to its own folded **Skipped / Failed** group after **Done today**, which now holds only kept habits. It works the same on the phone and the desktop, and a habit marked while you're looking stays in place until the screen opens again.
- **Counting down.** A habit with several times can be placed once per time. Each placement moves the next pending instance that hasn't been placed today, and the card shows "2 to place", then "1 to place". With none left, the card no longer lifts. A habit with one time or none can be placed once a day.
- Out of scope:
  - Placing a habit on another day.
  - Placing from the Habits screen or the habit page.
  - A deck on the desktop.
  - New times for a habit beyond the times it already has. The deck and placing don't change how many times a habit has a day.
- ROADMAP: no row; this follows the owner's requests. No op change, no new environment variable, nothing **BREAKING**.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `habits`:
  - "Habits strip in Today" gains the phone deck.
  - New requirements: "The habit deck on a phone", "Placing a habit from its card" and "Skipped or failed today".
  - The unarchived `habits-done-today` change's "Habits done today step aside" is edited in place so that Done today holds kept habits only.

## Impact

- Web only:
  - `web/src/app/habits/TodayStrip.tsx` and a new deck component.
  - The phone Today list (`web/src/phone/screens/PhoneList.tsx`).
  - Today's list and part headings as drop targets (`web/src/app/TaskListView.tsx`, the day-parts drop code).
  - The Day/Week calendar and Today's timeline drop targets (`web/src/app/calendar/projections.tsx`).
  - The Habits screen's done split (`web/src/app/habits/DoneToday.tsx`, `HabitsScreen.tsx`, `HabitBoard.tsx`, `PhoneHabits.tsx`).
  - Placing reuses `moveInstanceWithUndo` (`web/src/app/habits/habitUndo.ts`) for instances, and the one-day move of a habit occurrence for a habit without instances.
- Data:
  - No new op field. Placing writes an instance's existing `moved_to`, or today's occurrence's existing one-day move.
  - **Every day at…** writes the habit's existing `habit_times` or due time.
- Server, REST, MCP and `ot`: unchanged.
