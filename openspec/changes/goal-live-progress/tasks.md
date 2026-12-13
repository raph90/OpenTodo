# Tasks

## 1. Linked habits

- [x] 1.1 `scoreHabitForGoal`: count today when checked in (kept) or skipped (missed); count past skipped days as missed except inside the away period; count the current target period once its target is met; tests; verify `npm test -- goals`
- [x] 1.2 `evaluateGoal`: rolling window ending today; pass the away period from `useGoalsModel`; tests for the Eat Well week (3 of 6) and tonight's check-in; verify `npm test -- goals`

## 2. Average

- [x] 2.1 `averageOf`: add the current week when it helps, shifting the window; tests (partial week below the average left out, above it counted); verify `npm test -- goals`

## 3. Docs and checks

- [x] 3.1 `docs/goals.md`, changelog fragment, `make docs`, `make check`
- [ ] 3.2 Archive after `goal-average-metric`, whose requirement "A window for goals measured by linked items" this change modifies (`/opsx:archive goal-live-progress`)
