# Spec Delta

## ADDED Requirements

### Requirement: Linked effects follow the draft across turns
The assistant SHALL consider earlier proposed task edits, tallies and habit instances before planning linked changes. Received proposals SHALL support offline Apply and Undo and converge after sync.

#### Scenario: Cancel a completion in the draft
- **WHEN** a linked task is completed and reopened in a single proposal
- **THEN** applying it leaves no generated serving for that completion

#### Scenario: Keep the generated date across a follow-up
- **WHEN** a follow-up retains a generated habit advance and an explicit reschedule and the user applies it
- **THEN** undoing the reschedule while a second task contributes restores the generated date

### Requirement: A proposal counts each changed item once
The proposal limit and reported count SHALL use distinct items, including when remembering information. Rejected additions SHALL leave the draft unchanged. Received drafts SHALL remain usable offline and accepted edits SHALL converge after sync.

#### Scenario: Reach the limit with repeated edits
- **WHEN** a direct edit and a generated change affect one habit and the distinct item count reaches the limit
- **THEN** the proposal is accepted
- **AND** one more distinct item is refused with the existing count equal to the limit
