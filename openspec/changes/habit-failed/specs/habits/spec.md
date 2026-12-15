## ADDED Requirements

### Requirement: Failed days
A habit's day SHALL be markable as Failed wherever it can be marked Skipped: the day menus of the board, the habit's page, the calendar and the phone, and `log_habit`, its REST route and `ot` with the state `failed`. A failed day SHALL be written as that date's occurrence record with `completed_at` set, `skipped` true and the additive boolean `failed` true, in one batch; failing the current occurrence SHALL move the series on, as a skip does, and Clear SHALL take the mark back. A client that does not know `failed` SHALL read the day as skipped. Two devices that mark the same day differently offline SHALL converge on the mark written with the greater timestamp.

A failed day SHALL count against the habit everywhere: it SHALL break the streak, count as not kept in strength and in the last seven days, count as due and not kept in trends, and count as missed in goals. A skipped day SHALL be excused everywhere: it SHALL neither break nor extend the streak, SHALL leave strength as it is, and SHALL be left out of trends and goals. A scheduled day before the current occurrence with no record SHALL keep counting as missed.

A failed day SHALL be drawn with a cross in the habit's month grid, its year, the week board, the habit cards' week and the phone's day strip, distinct from a skipped day and from a missed day.

#### Scenario: Failed keeps the trend honest
- **WHEN** a daily habit was kept on Monday and Tuesday of last week, it is Tuesday, and this Monday is marked Failed
- **THEN** its week reads down 100%

#### Scenario: Skipped is excused
- **WHEN** the same Monday is marked Skipped instead
- **THEN** the week has no day due yet and shows no change

#### Scenario: Failed breaks the streak
- **WHEN** a daily habit was kept for five days and yesterday is marked Failed
- **THEN** its streak is 0, where a skip would have kept it at 5

#### Scenario: Failing today moves the habit on
- **WHEN** the owner marks today Failed on a daily habit due today
- **THEN** the habit is due tomorrow, today shows a cross, and nothing is added to Completed

#### Scenario: An older client
- **WHEN** a device without this change syncs a failed record
- **THEN** it shows the day as skipped, not done

#### Scenario: Through the assistant
- **WHEN** `log_habit` is called with `state: "failed"` for yesterday
- **THEN** yesterday's record is failed and the habit's streak counts it as a break

#### Scenario: A goal ignores skips
- **WHEN** a goal links a habit that was done two days, failed one and skipped one this week
- **THEN** the goal counts two kept of three
