## ADDED Requirements

### Requirement: Daily amount at the point of logging

An active amount habit's detail page SHALL show the amount logged for the logical today, its goal and any configured unit beside today's log action, rather than in the last-30-days summary. It SHALL show zero before the first entry and the actual amount even above the goal. The tally SHALL reflect local changes offline and converge to the same value on devices with the same synced records and logical date. Habits without a daily amount goal SHALL NOT gain this tally.

#### Scenario: Log water offline

- **WHEN** a person has logged three glasses today against a goal of eight and opens the habit page offline
- **THEN** the log row shows “3 of 8 glasses” and updates to “4 of 8 glasses” when they add one glass

#### Scenario: Start a new day

- **WHEN** the logical today changes and the person has not logged an amount for the new day
- **THEN** the tally shows zero against the goal, regardless of yesterday's total
