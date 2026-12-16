## ADDED Requirements

### Requirement: Composite stats
A stat MAY be of the kind `composite`: other stats combined with weights. The members SHALL be links from a member stat to the composite, each with a weight above 0.
- A member SHALL be any live stat of the owner: effort, measured or composite.
- A stat SHALL never contain itself, directly or through other composites. Adding a member that would do so SHALL be refused.
- A deleted member SHALL do nothing until it is restored.

**The level:**
- It SHALL be the weighted mean of the members' levels, each counted as at most 100.
- A member with no level SHALL be left out, and the others' weights scaled up to fill its share.
- With no member that has a level, the composite SHALL have no level.
- It SHALL be worked out for each day from the members' levels on that day.
- It SHALL be the same in the app and on the server.

A composite's bands SHALL default to 20, 40, 60 and 80, and the owner SHALL be able to move them.

**Offline and sync.**
- Adding a member, removing one and changing a weight SHALL each be one op, and work offline.
- Two devices adding members offline SHALL keep both.
- Two devices changing the same weight SHALL end with the later one.

#### Scenario: Health
- **WHEN** Health is Nutrition 35%, Fitness 25%, Strength 20% and Sleep 20%, and their levels are 60, 70, 117 and 50
- **THEN** Health's level is 68.5, with Strength counted as 100

#### Scenario: A member with no reading
- **WHEN** Strength has no reading yet
- **THEN** Health is the weighted mean of Nutrition, Fitness and Sleep, their weights scaled to 100%

#### Scenario: No loops
- **WHEN** the owner tries to add Health as a member of Wellbeing, while Wellbeing is a member of Health
- **THEN** it is refused, and nothing is written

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
- at the top of a stat's page;
- in an opened row of the Stats tab;
- in the assistant's summary;
- in `ot stats <name>`.

#### Scenario: Health this week
- **WHEN** Health's members moved this week by Pizza ×2 −6 Nutrition, Gym ×3 +9 Fitness and Sleep −4, and the owner opens Health at 1 week
- **THEN** the page reads each part scaled by its member's weight and ends with the drift, and the parts and drift add up to Health's change

#### Scenario: An effort stat
- **WHEN** Nutrition changed by −5 over 4 weeks with Pizza −9, Salad +6 and a drift of −2
- **THEN** its breakdown is "Pizza ×3 −9 · Salad ×3 +6 · drift −2"

### Requirement: Over time on the Stats tab
The Stats tab SHALL show one chart of the levels of the stats the owner ticks, over the chosen period, above the rows and in the same scroller.
- Each stat SHALL have its own line in its colour.
- The default band stripes SHALL be behind the lines.
- With none ticked, the chart SHALL be hidden.
- The ticks SHALL be remembered on the device.

Composites SHALL be listed first.

#### Scenario: Ticking two stats
- **WHEN** the owner ticks Health and Nutrition on the Stats tab
- **THEN** one chart above the rows shows both, and it is still there after a reload

### Requirement: Composite stat screens
The stat form SHALL offer Composite as a kind when creating. A composite's page SHALL show:
- the level, band, change and breakdown;
- the chart;
- **Made of** in place of Effects: each member with its weight and share, the weight edited in place, and members added and removed in place.

#### Scenario: Making Health
- **WHEN** the owner creates the composite Health and adds Nutrition 35, Fitness 25, Strength 20 and Sleep 20
- **THEN** Made of lists the four with 35%, 25%, 20% and 20%, and the level is their weighted mean

### Requirement: Composites and breakdowns for the assistant, REST and ot
`list_stats`, `stat_summary`, `GET /api/v1/stats`, `GET /api/v1/stats/{id}` and `ot stats` SHALL include composites.
- A composite SHALL list its `members`, each with its id, title, weight and share.
- Every stat summary SHALL include its `breakdown` for the period: the parts, each with its action, count, stat and points, and the drift.
- The routes SHALL keep their authentication and errors.

#### Scenario: Health from the assistant
- **WHEN** the assistant asks `stat_summary` for Health at 1 week
- **THEN** the answer has its members with weights and shares, and a breakdown whose parts and drift add up to the change

#### Scenario: Not signed in
- **WHEN** a request to `GET /api/v1/stats/{id}` carries no session or token
- **THEN** it is refused with 401

#### Scenario: Unknown stat
- **WHEN** a client asks `GET /api/v1/stats/{id}` for an id that is not one of its stats
- **THEN** it gets 404
