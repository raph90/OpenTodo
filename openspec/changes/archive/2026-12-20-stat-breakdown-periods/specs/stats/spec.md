# Spec Delta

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

At the top of a stat's page, the breakdown SHALL instead cover one calendar day, week or month, chosen by the owner (a week by default), with weeks starting on the preferred first day of the week. The change SHALL run from the end of the day before the period to the end of its last day, or today when the period holds today. The page SHALL list one row per part with its points, largest first, then the drift as Fading and the change. Arrows SHALL step to the previous and next period, never past the current one or before the stat's first day.

#### Scenario: Health this week
- **WHEN** Health's members moved this week by Pizza ×2 −6 Nutrition, Gym ×3 +9 Fitness and Sleep −4, and the owner opens Health
- **THEN** the page lists each part scaled by its member's weight, then Fading and the change, and the parts and drift add up to Health's change

#### Scenario: An effort stat
- **WHEN** Nutrition changed by −5 over 4 weeks with Pizza −9, Salad +6 and a drift of −2
- **THEN** its rolling breakdown is "Pizza ×3 −9 · Salad ×3 +6 · drift −2"

#### Scenario: Last month
- **WHEN** it is 1 February, Pizza ×2 −6 was logged on 30 January, and the owner chooses Month and steps back once
- **THEN** the page reads January with the row Pizza ×2 −6, and the previous arrow is disabled when the stat was made in January
