## ADDED Requirements

### Requirement: Clear a priority by level
The phone priority sheet SHALL offer Clear for levels 1 through 3 but not level 4, regardless of the displayed name. This applies offline and follows the numeric priority as edits converge through sync.

#### Scenario: Named default
- **WHEN** level 4 is called Whenever and the task has level 4
- **THEN** the sheet shows Whenever but not Clear

#### Scenario: Clear a higher priority
- **WHEN** a person chooses Clear at level 2
- **THEN** the task returns to level 4
