# Spec Delta

## ADDED Requirements

### Requirement: An Average goal's chart fits its values
An Average goal's chart SHALL run its value axis from the lowest recorded value less 20% to the highest recorded value plus 20%, both the days' or weeks' own numbers and the rolling average counting, and SHALL widen it only as far as the target needs to stay in view. With nothing recorded, the axis SHALL run from zero to the target.

#### Scenario: Sleep
- **WHEN** Sleep 7.5 hours a night has nights of 6, 7 and 8 hours
- **THEN** its chart's axis runs from 4.8 to 9.6 hours
