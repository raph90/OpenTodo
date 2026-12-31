## ADDED Requirements

### Requirement: Activity readings in the period breakdown
An activity stat's breakdown and its unfolded row in a composite SHALL show the actual amounts by date for the rolling window ending on the selected period's last day, no later than today. Show coverage, the rate calculation and the score separately from point changes. Mark excluded logs and counted zeroes distinctly. Display no reading when no day counts. Offline edits SHALL recalculate locally and converge with synced logs and check-ins.

#### Scenario: First reading at the bottom of the scale
- **WHEN** two occasions on one confirmed day produce a weekly rate of fourteen and a score of zero
- **THEN** the breakdown shows the two occasions and one counted day even without a change in points
