## ADDED Requirements

### Requirement: Measures follow label merges
A label merge SHALL replace the source label with the destination once on each non-deleted measure carrying the source, preserving other labels. The merge SHALL work offline in the same undoable batch as the task changes and source deletion. Undo SHALL restore the original assignments. Devices SHALL converge through the usual sync of each measure's label list.

#### Scenario: Merge and undo offline
- **WHEN** a person merges “Fitness” into “Sport” offline with a task labelled “Fitness” and measures labelled “Fitness, Health” and “Sport, Fitness”
- **THEN** the task carries “Sport” and the measures carry “Sport, Health” and “Sport” respectively
- **AND** one Undo restores “Fitness” and all three original label lists
