## ADDED Requirements
### Requirement: Weekly summary exclusions
Weekly review SHALL exclude projects kept from assistants including inherited exclusions before counting or composing. Until the effective list is available project notes SHALL be omitted. This local filter works offline with cached settings and writes no data.

#### Scenario: Parent is excluded
- **WHEN** a note in an excluded subproject changes this week
- **THEN** it contributes neither text nor count to the assistant summary
