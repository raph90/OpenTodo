## MODIFIED Requirements

### Requirement: Period breakdown
For a period of 1, 4 or 12 weeks, every stat SHALL give one breakdown of its change over the period into named parts, ending with the drift.

**Effort stat:**
- Each action's points over the period SHALL be summed by its source.
- The drift SHALL be the change minus those points.

**Measured stat:**
- The whole change SHALL be one part named after its measure.

**Composite stat:**
- Each member's breakdown SHALL be scaled by the member's share of the weights, then merged by action.
- In the assistant's summary and `ot stats`, rounding leftovers SHALL form a part named "other", and the parts and the drift SHALL add up to the change, rounded to whole points.

In the app, every part SHALL show its own points to tenths, however small, and no part named Other SHALL show: the shown parts and Fading SHALL add up exactly to the change to tenths, each shown value within a tenth of its own, the rounding left over going to the rows it moves least. A part SHALL keep its row even when its share rounds to nothing. A composite's change that its members' parts and drift do not explain (a member starting or ending its readings in the period) SHALL show as New members, not as drift. The change on a stat's row of the Stats tab SHALL show to tenths too.

Each part SHALL name its action, how many times it happened (when more than once) and the stat it moved. The breakdown SHALL show:
- in an opened row of the Stats tab;
- in the assistant's summary;
- in `ot stats <name>`.

On a stat's page, Day, Week or Month and the arrows SHALL sit above the chart and choose one calendar period for the page (a week by default), with weeks starting on the preferred first day of the week. The chart SHALL span that period up to today at most: the week, the month, or for a day the seven days up to it. An effort or measured stat's breakdown SHALL cover that period; a composite's page SHALL show no breakdown. The change SHALL run from the end of the day before the period to the end of its last day, or today when the period holds today. For a day the page SHALL list one row per part with its points, largest first, then the drift as Fading and the change. For a week it SHALL list the days, newest first, each with its parts, leaving out a day where nothing was done; for a month, the weeks, newest first, each folded to its name and the sum of the rows it opens to (its days' parts; the week's drift is not in it) except the latest, opening to its days; then the period's Fading and change, so the weeks and Fading add up to the change. A part from a habit, label or project SHALL say what earned it (done, tiny, failed, late). On a wide screen the breakdown SHALL be no wider than a reading column. Arrows SHALL step to the previous and next period, never past the current one or before the stat's first day.

#### Scenario: Small actions keep their rows
- **WHEN** Stretch, Walk and Stairs each gave Fitness 0.3 points today and the owner chooses Day
- **THEN** the breakdown lists Stretch +0.3, Walk +0.3 and Stairs +0.3, no Other row, and with Fading they add up to the Change shown

#### Scenario: Health this week
- **WHEN** Health's members moved over the Stats tab's period by Pizza ×2 −6 Nutrition, Gym ×3 +9 Fitness and Sleep −4, and the owner opens Health's row on the Stats tab
- **THEN** the row lists each part scaled by its member's weight, then the drift, and the parts and drift add up to Health's change

#### Scenario: The chart follows the period
- **WHEN** the owner opens Nutrition, chooses Month and steps back to November
- **THEN** the chart spans 1 to 30 November and the breakdown reads November

#### Scenario: An effort stat
- **WHEN** Nutrition changed by −5 over 4 weeks with Pizza −9, Salad +6 and a drift of −2
- **THEN** its rolling breakdown is "Pizza ×3 −9 · Salad ×3 +6 · drift −2"

#### Scenario: Last month
- **WHEN** it is 1 February, Pizza ×2 −6 was logged on 30 January, and the owner chooses Month and steps back once
- **THEN** the page reads January with the row Pizza ×2 −6, and the previous arrow is disabled when the stat was made in January

#### Scenario: A week by day
- **WHEN** Walk was failed on Tuesday and Pizza logged twice on Thursday this week, and the owner opens the stat
- **THEN** the week lists Thursday with Pizza ×2, then Tuesday with "Walk failed", then Fading and the change, and no other day

#### Scenario: A month by week
- **WHEN** the owner chooses Month
- **THEN** the latest week with points is open with its days and each earlier week shows only its name and the sum of the rows it lists until opened

#### Scenario: A week's figure is what it lists
- **WHEN** a stat's month shows this week with two actions of +1 yesterday while the stat faded by 3 that week, and the week before with +22 of actions
- **THEN** this week reads +2, the week before +22, Fading −3 and the change +21
