## ADDED Requirements

### Requirement: Explain grouping in the Average goal form

Wherever the goal form offers “Per” and “Within each”, each label SHALL have its own help. A person SHALL be able to read it offline by hovering, using keyboard focus or tapping, without changing either setting.

#### Scenario: Choosing a period

- **WHEN** a person opens help beside “Per”
- **THEN** it explains that the goal groups values by day or week and averages the results from those periods

#### Scenario: Choosing how to combine values

- **WHEN** a person opens help beside “Within each”
- **THEN** it explains that Total adds the values in one period and Average takes their mean instead

#### Scenario: An average from a stat

- **WHEN** a person chooses a stat whose daily readings do not offer grouping settings
- **THEN** neither grouping hint appears
