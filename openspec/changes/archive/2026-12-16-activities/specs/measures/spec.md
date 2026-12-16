## ADDED Requirements

### Requirement: Activity amounts on counted measures
A counted measure SHALL include the amounts its activities' effects add: on each day, each activity's total for the day × the effect's amount, added to the measure's value.

- These amounts SHALL appear in the measure's chart and change, and in its history as one line per activity and day ("Takeaway ×2 · +£28"). That line SHALL NOT be edited on the measure's page; changing the activity's total for the day changes it.
- A set value on a day SHALL include that day's activity amounts: amounts on later days add to it.
- Only counted measures SHALL be effect targets. A read or automatic measure SHALL NOT be offered.
- The assistant, REST and `ot` SHALL report the same value as the app.

**Offline and sync.** The amounts SHALL be worked out from the activity's logs and effects on each device, so they follow both as they sync, and are never stored as readings.

#### Scenario: Savings from deposits
- **WHEN** Savings is set to £3,000 on 1 December, and the activity Saved (£, effect +1 per £ on Savings) is logged with £50 on 3 December and £120 on 5 December
- **THEN** Savings is £3,170

#### Scenario: A set value that already includes the day
- **WHEN** the owner logs Saved £50 on 3 December, then sets Savings to £3,050 on 3 December
- **THEN** Savings is £3,050, not £3,100

#### Scenario: The same value everywhere
- **WHEN** the app shows Takeaway spend at £56 for the month
- **THEN** `get_measure` and `ot measures` show £56

### Requirement: Days since counts activity logs
An automatic "days since" measure on an activity SHALL count the days since the last day with a total above zero.

#### Scenario: Days since a takeaway
- **WHEN** Takeaway was last logged 6 days ago
- **THEN** "Days since Takeaway" reads 6
