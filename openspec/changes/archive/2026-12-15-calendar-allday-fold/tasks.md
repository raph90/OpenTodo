# Tasks

## 1. The fold

- [x] 1.1 `calendar/allDayFold.ts`: a device value (`createStoredValue`, key `calendar.allDayFold`) with `useAllDayFold` and `setAllDayFold` (D4); unit test that it reads `'closed'` or absent and survives a reload of the store
- [x] 1.2 The gutter's "all day" label as a ghost button with a chevron and `aria-expanded` (D1), in both header layouts of `CalendarGrid` (with and without spans or compact)
- [x] 1.3 Folded: `DayHeader` draws one row per day with the count chip of the day's events, deadlines, bars and lane tasks, and no span band, strip or lane rows (D2); the selection of a section item shows it (D5)
- [x] 1.4 The folded row keeps `data-drop-lane` and the lane gestures (D3)

## 2. Tests

- [x] 2.1 `calendarAllDayFold.test.tsx`: fold a Week with nine lane tasks on Tuesday → one row, "9" under Tuesday, nothing under empty days; reload → still folded; Day folded too
- [x] 2.2 A block dragged onto a folded row unschedules the task on that day and the section stays folded
- [x] 2.3 Keyboard selection of a lane task shows the folded section; moving the selection away folds it again; the toggle is reached with Tab and states `aria-expanded`
- [x] 2.4 A phone-width Day: two all-day events and a lane fold to one count; the lane fold still works inside a shown section

## 3. Docs and checks

- [x] 3.1 One sentence in the calendar guide; `fork/CHANGES.md` row; changelog fragment `changelog.d/Added/calendar-allday-fold.md`; `node scripts/i18n/extract.mjs --write`; `make docs` and `make docs-check`
- [x] 3.2 Stories for the folded header at 375 and 1280; `make shots SCREENS=day,week` at 390 and 1280 px, light and dark, before and after, reviewed by the `ui-reviewer` agent
- [x] 3.3 `make check` and `make bundle-budget`
