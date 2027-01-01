## 1. Progress

- [x] 1.1 `lib/goals.ts`: a linked project counts its tasks and those of its live sub-projects, at every depth; test with the wedding example

## 2. Linked items model

- [x] 2.1 `lib/goalPlanLinks.ts`: linked items of a goal within its dates — linked habits' scheduled days, tasks of linked projects (with descendants) and labels on their due and start dates, sector tasks, habits' period circles
- [x] 2.2 `lib/goalPlan.ts`: merge linked items with planned ones (planned wins, once per key), start rows uncounted, sector items and period circles counted in their week or month, parents' plans include sub-goals' linked items
- [x] 2.3 `planPeriod` (Plan tab) shows the same linked items, each once
- [x] 2.4 Tests for the model: dedup, window, start rows, sector placement (week, month, quarter), circles filled in day order with letters, missed once the period ends, score

## 3. Actions

- [x] 3.1 Dragging an empty circle onto a day plans that day's check-in; dragging a sector task onto a day sets its due date and keeps its sector; one undoable change each
- [x] 3.2 Linked items have no Remove from plan; Move to… on a linked task sets its due date

## 4. Goal page and Plan tab

- [x] 4.1 Linked items (Breakdown) above the plan, foldable, fold remembered on the device
- [x] 4.2 `GoalPlan.tsx`: linked rows, start rows with a start icon, week and month circles with letters, From this time sector groups, month headings for monthly habits
- [x] 4.3 `PlanTab.tsx`: the same linked items
- [x] 4.4 `GoalPlanPanel.tsx`: the Undated source
- [x] 4.5 Tests for the page, the Plan tab and the panel; stories for the new plan states

## 5. Finish

- [x] 5.1 i18n extraction, changelog fragment, fork/CHANGES.md row
- [x] 5.2 Shots at 1280 and 390 px, light and dark; ui-reviewer
- [x] 5.3 `make check` gates (tsc, eslint, knip, tests, ui-lint), archive the change, `make docs`
