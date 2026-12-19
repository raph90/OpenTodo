# Spec Delta

## ADDED Requirements

### Requirement: Activity links across task splits

When an editor splits a recurring task, the new series SHALL inherit only that editor’s active private task link. The split SHALL leave the original link and existing logs unchanged. This SHALL work offline and through the API. Devices splitting at the same occurrence SHALL converge on one link per editor. Undo of the split SHALL remove the copy with the new series.

#### Scenario: Complete after a split
- **WHEN** a person chooses “This and following” on a task linked to an activity and completes an occurrence in the new series
- **THEN** the activity gains one usual serving on the day of completion
- **AND** undoing completion removes only that serving

#### Scenario: Undo a split offline
- **WHEN** a person splits a linked task offline and undoes the split
- **THEN** only the original series and its link remain after sync, with no new serving

#### Scenario: No active link for the editor
- **WHEN** an editor who removed their link splits a task that another person has linked
- **THEN** the editor gets no link and their completion adds no serving for either person
