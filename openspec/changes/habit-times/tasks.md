## 1. Data

- [ ] 1.1 `internal/sync`: `habit_times` on task (D1); `habit_instance` entity and resolver (D2) in `habitschema.go`/`habitinstance.go`; `ops.go` within its line limit; op schema regenerated; Go tests for the field and the entity's scope and immutable keys.
- [ ] 1.2 Web: `habit_times` on `Task`, a `habitInstances` table, sync of the entity; `lib/habitTimes.ts` reads a habit's times (field, else reminders, D8).

## 2. Instances

- [ ] 2.1 `lib/habitInstances.ts` (pure): a day's instances and state, the next pending one, the day's share; planning check-in, tiny, skip, move, slot and Undo, writing the day record when every instance is done (D3, D4); unit tests.
- [ ] 2.2 Actions wired with one Undo each; whole-day Done, Tiny, Skipped and Clear set the instances (D3).

## 3. Reminders

- [ ] 3.1 Form planning of the reminder rows from times and the Remind setting, and reading the setting back (D5); unit tests.
- [ ] 3.2 `internal/push`: the instance check before firing a habit's reminder (D5); Go tests: done, skipped, moved, none.

## 4. Drawing

- [ ] 4.1 Today: rows per pending instance, the card's share and next-instance check-in and menu (D6).
- [ ] 4.2 Calendar: a block per instance, done and skipped looks, drag and menu per instance (D6).
- [ ] 4.3 Slots: an instance in a slot, drawn under the slot row and in the calendar slot (D4).
- [ ] 4.4 Habits page: the share-filled partly done day; today's mark and menu act on the next instance (D6).
- [ ] 4.5 The form: Times and Remind (D7).

## 5. Wrap-up

- [ ] 5.1 Component tests (desktop and phone); `docs/` habit page; `fork/CHANGES.md` row; i18n in every catalog; bundle budget.
