## ADDED Requirements

### Requirement: A goal's number comes from a measure
A goal measured by a number SHALL read it from one measure or one habit number. Its progress, chart, pace, Average and calculation panel SHALL read that measure's readings as they read the goal's entries before.

**Several readers.** Several goals MAY read the same measure. A reading recorded once SHALL reach all of them.

**Recording from the goal's page.** It SHALL record a reading of the goal's measure.

**Existing entries.**
- A goal that had its own entries SHALL read them as the readings of a measure made from them: same title, unit, direction and values.
- The measure SHALL be made by whichever device or server meets the goal first, with an id derived from the goal's id, so two devices doing it offline converge on one measure.
- Every progress, pace and Average result SHALL be unchanged.

**Offline:** this works offline and converges as the readings and the goal do.

#### Scenario: Two goals on one measure
- **WHEN** "Squat 90 kg by June" and "Squat 100 kg by December" both read Squat 1RM, and 85 kg is recorded
- **THEN** the first reads 85 of 90 and the second 85 of 100

#### Scenario: Existing goals keep their results
- **WHEN** "Save £5k" had entries summing to £3,200 and 64% progress before this change
- **THEN** after it, Save £5k reads a Savings measure holding the same entries, and still shows £3,200 and 64%

#### Scenario: Two devices upgrade offline
- **WHEN** a phone and a laptop both meet Save £5k offline for the first time after this change, and then sync
- **THEN** there is one Savings measure, and each entry is one of its readings, counted once
