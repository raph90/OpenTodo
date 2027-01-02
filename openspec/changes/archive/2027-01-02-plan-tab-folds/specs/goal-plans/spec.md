## MODIFIED Requirements

### Requirement: Plan tab
The Goals space SHALL have a Plan tab after Measures, at `/goals/plan`, listing the planned items of every goal for one period. A Day | Week | Month switch SHALL choose the period's length: a day, the user's week by their week start, or a calendar month. ‹ and › SHALL step to the previous and next period, the period's name SHALL stand between them, and a Today button SHALL return to the current period when another is shown. A By goal | By day switch SHALL choose the grouping, and SHALL be hidden in Day. The length and the grouping SHALL be remembered on the device; the tab SHALL open on the current period.

A line above the groups SHALL read the period's kept and counted items and how many are still to come, counting an item on several plans once; it SHALL be absent while nothing is planned in the period. By goal, each goal with items in the period SHALL have a heading with its name, linking to its page, and its kept of counted items, and its items under a heading for each of their days, in day order. Each goal SHALL fold to its heading, which keeps its figures; every goal SHALL start open. By day (and in Day), each day with items SHALL have a heading and its items, each naming the goals it is on, an item a goal's links put there included. In Week and Month each such day SHALL fold: from today on a day SHALL start open, an earlier one folded; Day SHALL show its one day open. While Add to plan is open or an item is dragged, every goal and day SHALL be open. A goal or a day the user folds or opens SHALL stay so on the device. Kept, missed and pending SHALL follow "Kept, missed and the plan score". A period with nothing planned SHALL read "Nothing planned".

A month SHALL read week by week: each of its weeks with items, cut at the month's edges, SHALL have a heading with its dates and its kept, counted and to-come figures, and SHALL fold. In the current month a week that has ended SHALL start folded and the others open; in any other month every week SHALL start open. A week the user folds or opens SHALL stay so on the device.

#### Scenario: This week by goal
- **WHEN** Get fit has Gym planned on Monday, kept, and Run on Friday, still to come, and the user opens Plan in Week by goal
- **THEN** Get fit's heading reads 1 of 2 kept · 1 to go, and under it Monday lists Gym, ticked, then Friday lists Run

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

#### Scenario: Fold a goal
- **WHEN** the user folds Get fit in Week by goal
- **THEN** only its heading and 1 of 2 kept · 1 to go remain, and it is still folded when the tab opens again

#### Scenario: A linked task names its goal by day
- **WHEN** Book the band is dated today in the Wedding project, which Wedding ready links, and the user views today
- **THEN** its row reads Wedding ready

#### Scenario: Past days fold by day
- **WHEN** the user views this week by day on Wednesday, and Monday and Wednesday have items
- **THEN** Monday starts folded and Wednesday open, and choosing Monday opens it
