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
- Rounding leftovers SHALL form a part named "other".
- The parts and the drift SHALL add up to the change, rounded to whole points.

Each part SHALL name its action, how many times it happened (when more than once) and the stat it moved. The breakdown SHALL show:
- in an opened row of the Stats tab;
- in the assistant's summary;
- in `ot stats <name>`.

On a stat's page, Day, Week or Month and the arrows SHALL sit above the chart and choose one calendar period for the page (a week by default), with weeks starting on the preferred first day of the week. The chart SHALL span that period up to today at most: the week, the month, or for a day the seven days up to it. An effort or measured stat's breakdown SHALL cover that period; a composite's page SHALL show no breakdown. The change SHALL run from the end of the day before the period to the end of its last day, or today when the period holds today. For a day the page SHALL list one row per part with its points, largest first, then the drift as Fading and the change. For a week it SHALL list the days, newest first, each with its parts, leaving out a day where nothing was done; for a month, the weeks, newest first, each folded to its name and change except the latest, opening to its days; then the period's Fading and change. A part from a habit, label or project SHALL say what earned it (done, tiny, failed, late). On a wide screen the breakdown SHALL be no wider than a reading column. Arrows SHALL step to the previous and next period, never past the current one or before the stat's first day.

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
- **THEN** the latest week with points is open with its days and each earlier week shows only its name and change until opened

### Requirement: Composite stat screens
The stat form SHALL offer Composite as a kind when creating. A composite's page SHALL show:
- the level, band and change;
- the period and the chart, as any stat's page;
- **Made of** in place of Effects and the breakdown: each member with its level, its change over the chosen period, its weight and share, the weight edited in place, and members added and removed in place.

#### Scenario: Making Health
- **WHEN** the owner creates the composite Health and adds Nutrition 35, Fitness 25, Strength 20 and Sleep 20
- **THEN** Made of lists the four with 35%, 25%, 20% and 20%, and the level is their weighted mean

#### Scenario: Health's members this week
- **WHEN** Nutrition lost 2 this week after two Eat chocolate logs and Fitness gained 3, and the owner opens Health on Week
- **THEN** Made of shows Nutrition −2 and Fitness +3 beside their levels, and the page has no breakdown
