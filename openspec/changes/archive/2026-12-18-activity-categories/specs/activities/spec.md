# Spec Delta

## ADDED Requirements

### Requirement: Organising activities
The owner SHALL be able to add or remove multiple labels when creating or editing an activity, choosing from the same suggestions as Measures or creating a label. Changes SHALL work offline and converge as one label list per activity, independent of other fields.

Activities SHALL offer no grouping (default), grouping by category or grouping by stat. Category groups SHALL show one row per activity per live label, with headings in alphabetical order and “Uncategorised” last for activities without a live label. Empty groups SHALL be omitted. The list SHALL offer the existing order (default), A–Z and Z–A within any grouping. These preferences SHALL work offline and persist on this device only, preserving existing stat grouping. Groups SHALL reflect label changes after sync.

#### Scenario: One log from two categories
- **WHEN** Run has Fitness and Outdoors and the owner logs it once under Outdoors
- **THEN** both rows reflect the same log, today's totals count it once and switching off grouping shows one Run

#### Scenario: Independent order
- **WHEN** the owner selects Z–A while grouped by stat and reopens Activities offline
- **THEN** stat groups retain their order and each lists Run before Gym
