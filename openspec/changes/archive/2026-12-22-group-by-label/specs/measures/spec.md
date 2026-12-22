## MODIFIED Requirements

### Requirement: Organising measures
The owner SHALL be able to add or remove multiple labels when creating or editing a measure, choosing from the same suggestions as Activities or creating a label. Changes SHALL work offline and converge as one label list per measure, independent of other fields.

Measures SHALL offer no grouping (default) or grouping by label. Label groups SHALL list each measure once per live label in alphabetical sections, omitting empty sections. Measures without a live label SHALL appear under “No label” last among measures. “From habits” SHALL stay separate. The owner SHALL be able to choose the existing order (default), A–Z or Z–A within the list or label. These choices SHALL persist on this device independently of Activities, an earlier choice of grouping by category kept as grouping by label, and work offline. Groups SHALL reflect label changes after sync.

#### Scenario: Two categories, one measure
- **WHEN** Distance has Fitness and Outdoors and the owner groups by label
- **THEN** either row opens the same Distance history and grouping does not change any value

#### Scenario: Label deleted elsewhere
- **WHEN** a measure's only label is deleted on another device and the change syncs
- **THEN** the grouped list shows the measure once under “No label” and restoring the label returns it to its group
