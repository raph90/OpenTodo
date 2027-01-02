## ADDED Requirements

### Requirement: Safe nested label edits
The agent SHALL validate parent changes against the final batch tree. Filter edits SHALL preserve exact label names starting with `@`. Merge targets SHALL be live labels in the source workspace.

#### Scenario: Reverse a parent link
- **WHEN** a batch makes a child top level and puts its parent beneath it
- **THEN** either update order succeeds and a batch leaving a cycle fails

#### Scenario: Rewrite an exact filter
- **WHEN** a filter for the literal label `@Work` is printed and parsed again
- **THEN** it still matches that exact name

#### Scenario: Merge across workspaces
- **WHEN** All workspaces includes a label from another workspace
- **THEN** the merge picker excludes it and a direct attempt writes nothing
