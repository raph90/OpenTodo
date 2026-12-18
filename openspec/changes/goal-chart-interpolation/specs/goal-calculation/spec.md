## ADDED Requirements

### Requirement: Progress lines pass through their observations

In the shared Goals detail chart, the progress line SHALL follow a smooth curve through the existing points in date order, without reversing direction between adjacent points. The fill SHALL follow the same curve. Neither the curve nor its fill SHALL extend across an existing break or beyond the series. Only the original points SHALL be available to inspect. Drawing uses local values offline; devices with the same synced data SHALL show the same trend.

#### Scenario: Peak followed by a plateau

- **WHEN** the values on four distinct dates are 2, 8, 3 and 3
- **THEN** the line turns at 8, falls no lower than 3, then stays flat at 3
- **AND** the pace and average reference lines stay straight

#### Scenario: More than one reading on a day

- **WHEN** two plotted readings share a date
- **THEN** both stay at that date and retain their original values and order during keyboard and pointer inspection

#### Scenario: No extrapolated progress

- **WHEN** the first reading is on Tuesday and the last on Friday within a full week
- **THEN** no progress line or fill appears before Tuesday or after Friday
- **AND** a missing date does not gain a selectable value
