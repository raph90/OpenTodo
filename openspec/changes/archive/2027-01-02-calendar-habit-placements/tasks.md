## 1. Placements

- [x] 1.1 `habitInstances.ts`: `placementsOf` (D1), the keys (D2), `placeTarget` and `placeCount` for an n-placement habit; unit tests.
- [x] 1.2 `placeHabit(seriesId, to, { key })`: a key moves that placement, none places the next free one (D4); tests.

## 2. Calendar

- [x] 2.1 `useCalendarProjections`: the row stays while placements are left, a block per placement with its record id (D3).
- [x] 2.2 `calendarDays` and `DayColumn`: a placement's block id, its task looked up by it; `CalendarView` drop reads the copy's placement.
- [x] 2.3 Component test: three drags of Drink water make three blocks and the row leaves after the third; moving one block leaves the others.

## 3. Finish

- [x] 3.1 Habits guide paragraph, changelog fragment, fork change entry; `make docs`, `make docs-check`; shots of the Day view at 1280 and 390, light and dark.
