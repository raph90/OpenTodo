## ADDED Requirements
### Requirement: Daily rating from habits
A daily rating SHALL average observed days only. Each observed day SHALL use its manual mean or its configured baseline (default five), add the signed points of each fully completed linked habit once, then clamp to zero through ten. Skipped, tiny, partial, future and cleared check-ins SHALL NOT add points or create readings alone. Daily details SHALL identify the inputs.
#### Scenario: Positive and negative adjustments
- **WHEN** a salad adds 2.5 and alcohol subtracts 3 from a baseline of 5 on the same day
- **THEN** the day scores 4.5 and a second rating with an alcohol rule of minus one scores 4
#### Scenario: Undo and empty days
- **WHEN** a person clears the only contributing check-in and has no manual reading that day
- **THEN** the day disappears from the average and chart while a logged day scoring zero still counts
#### Scenario: Consistent scores across workspaces and resumed habits
- **WHEN** a linked habit is resumed or its final occurrence completes on the series
- **THEN** the personal rating counts each full day once across workspaces and keeps a single rule for that habit
#### Scenario: Convert a goal that already has links
- **WHEN** a goal with ordinary weighted links or contributing children becomes a daily rating
- **THEN** only the daily mean determines progress and ordinary links stay inactive
