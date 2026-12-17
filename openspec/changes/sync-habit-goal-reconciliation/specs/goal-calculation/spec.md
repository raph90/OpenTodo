## ADDED Requirements

### Requirement: Weights belong to the parent relationship
A parent SHALL use the weight stored for its relationship to each counting child, or one when no live relationship weight exists. Child weights SHALL NOT supply a fallback. Edits SHALL work offline and converge after sync without rewriting unrelated relationships.

#### Scenario: Reparent a child
- **WHEN** a child weighted four under one parent moves to a new parent with no weight for that child
- **THEN** it counts with weight one under its new parent, even if the child has a legacy weight of four

#### Scenario: Existing fork link
- **WHEN** a parent has an existing relationship weight of three and the child carries a different weight
- **THEN** the calculation uses three and merely viewing the goal changes neither record
