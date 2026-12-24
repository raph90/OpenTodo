## ADDED Requirements
### Requirement: Reusable task setup at every depth
The editor SHALL offer the same reusable task properties including duration and completion effects for a root or any descendant. Editing SHALL keep drafts private until saving. Copies SHALL receive independent task and stat effect identities.
#### Scenario: Nested stat rewards
- **WHEN** a person saves a duration and stat points on a grandchild then creates two copies
- **THEN** each grandchild has its own duration and points setup without changing the source
#### Scenario: Cancel
- **WHEN** a person cancels a draft with new effects
- **THEN** no live tasks or effects are created
