## MODIFIED Requirements

### Requirement: Composite stat screens
The stat form SHALL offer Composite as a kind when creating. A composite's page SHALL show:
- the level, band and change;
- the period and the chart, as any stat's page;
- **Made of** in place of Effects and the breakdown: each member with its current score beside its name, its change over the chosen period, its weight and its share, the weight edited in place, and members added and removed in place.

The score SHALL match the level on the member's own page, including its rounding and “No reading” display. It SHALL use local data when offline and match across devices once the same readings and effects have synced for the same date and period.

#### Scenario: Making Health
- **WHEN** the owner creates the composite Health and adds Nutrition 35, Fitness 25, Strength 20 and Sleep 20
- **THEN** Made of lists the four with 35%, 25%, 20% and 20%, and the level is their weighted mean

#### Scenario: A score is not a weighted contribution
- **WHEN** one member's page shows 110 and another member's page shows 0
- **THEN** their rows show 110 and 0 respectively, regardless of their weights

#### Scenario: Missing reading
- **WHEN** a member has no current reading
- **THEN** its row shows “No reading” beside its name and keeps its weight and share

#### Scenario: Health's members this week
- **WHEN** Nutrition lost 2 this week after two Eat chocolate logs and Fitness gained 3, and the owner opens Health on Week
- **THEN** Made of shows Nutrition −2 and Fitness +3 beside their levels, and the page has no breakdown
