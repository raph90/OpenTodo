## 1. Task page

- [x] 1.1 `taskEffects.ts`: the task's activity link and stat effects, by its series.
- [x] 1.2 `EffectsLine`: the line, parts opening the 'activity' and 'stats' dialogs; read-only for a viewer.
- [x] 1.3 `TaskEffectsEditor` in an 'effects' dialog: the activity picker; stats with points edited in place, Remove with Undo, Add.
- [x] 1.5 `useTaskEffects` shared by the panel line and `useTaskFacts` (task page, phone page): an Effects fact and Add offers.
- [x] 1.4 Add menu: an Effects group with Activity and Stat; Link activity… leaves the header menu.

## 2. Tests and docs

- [x] 2.1 `taskEffects.test.tsx`: Stat added from Add shows on the line; Activity offered with Habits on and its part opens the picker; a viewer sees no control.
- [x] 2.2 `docs/activities.md`: link from Add → Activity.
