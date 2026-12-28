## ADDED Requirements

### Requirement: Plan tab
The Goals space SHALL have a Plan tab after Measures, at `/goals/plan`, listing the planned items of every goal for one period. A Day | Week | Month switch SHALL choose the period's length: a day, the user's week by their week start, or a calendar month. ‹ and › SHALL step to the previous and next period, the period's name SHALL stand between them, and a Today button SHALL return to the current period when another is shown. A By goal | By day switch SHALL choose the grouping, and SHALL be hidden in Day. The length and the grouping SHALL be remembered on the device; the tab SHALL open on the current period.

A line above the groups SHALL read the period's kept and counted items and how many are still to come, counting an item on several plans once; it SHALL be absent while nothing is planned in the period. By goal, each goal with items in the period SHALL have a heading with its name, linking to its page, and its kept of counted items, and its items sorted by day, each naming its day in Week and Month. By day, each day with items SHALL have a heading and its items, each naming its goals. Kept, missed and pending SHALL follow "Kept, missed and the plan score". A period with nothing planned SHALL read "Nothing planned".

A month SHALL read week by week: each of its weeks with items, cut at the month's edges, SHALL have a heading with its dates and its kept, counted and to-come figures, and SHALL fold. In the current month a week that has ended SHALL start folded and the others open; in any other month every week SHALL start open. A week the user folds or opens SHALL stay so on the device.

#### Scenario: This week by goal
- **WHEN** Get fit has Gym planned on Monday, kept, and Run on Friday, still to come, and the user opens Plan in Week by goal
- **THEN** Get fit's heading reads 1 of 1 kept, and its rows are Gym, Monday, ticked, then Run, Friday

#### Scenario: One run for two goals by day
- **WHEN** Run on Tuesday is on Get fit's and Sleep well's plans and the user views the week by day
- **THEN** Tuesday lists Run once, naming Get fit and Sleep well, and the line above counts it once

#### Scenario: Last month
- **WHEN** the user chooses Month and then ‹
- **THEN** the previous month's items show with their final kept and missed, and Today returns to this month

#### Scenario: A month by weeks
- **WHEN** it is Wednesday 14 January, weeks start on Monday, Swim was planned and done on 6 January, Gym is planned today, and the user chooses Month
- **THEN** the weeks 5–11 and 12–18 January have headings, 5–11 folded and reading 1 of 1 kept, and choosing 5–11 opens it

#### Scenario: Nothing planned
- **WHEN** no goal has an item in the period
- **THEN** the tab reads "Nothing planned"

### Requirement: Doing the plan from the Plan tab
An item's tick SHALL complete or reopen it as on a goal's plan, with Undo. A missed item's menu SHALL offer Move to today, which moves it as "Moving and removing planned items" says, and every item's menu SHALL offer Move to…, choosing among the period's other days, and SHALL open its goal. Dragging an item onto another day SHALL move it as Move to… does.

On a wide screen the tab's Add to plan action SHALL open the goal page's "Add to plan" panel with, above its find field, a For picker of the open goals with an end date, remembered on the device. While the panel is open the tab SHALL list every day of the period by day, empty days included, every week of a month open without changing its saved fold, and without the grouping switch; the panel SHALL close when the tab does; a row dropped on a day, or a day chosen from a row's button among the period's days, SHALL be planned for the chosen goal as "Planning items" says.

#### Scenario: Catch up on a missed run
- **WHEN** Run was planned yesterday and not done, and the user chooses Move to today on it
- **THEN** Run is on today, pending, and no longer missed

#### Scenario: Plan from the tab
- **WHEN** the user opens Add to plan, chooses Run a half marathon under For, and drags the habit Run onto Thursday
- **THEN** Thursday lists Run naming Run a half marathon, and the goal's own plan shows Run on Thursday
