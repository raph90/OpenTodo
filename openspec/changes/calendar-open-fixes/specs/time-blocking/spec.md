# Spec Delta

## MODIFIED Requirements

### Requirement: A second tap opens a calendar task
On a touch screen, a second tap on the same task in the calendar (a Day or Week block, a lane or overflow row, Week's agenda or a Month row) within 350 ms of the first SHALL open the task as a double-click does; a habit's block, and one of today's habit instances, SHALL open as a double-click or click does, and its menu SHALL open on a finger's long press released without moving, a right-click and the keyboard; a long press that moves still drags it, and one released without moving SHALL move nothing. The first tap SHALL select it as before. A tap SHALL count as a touch when its pointer down came from a finger, whatever the browser reports for the click itself (Safari and the iOS app). A tap on another task, or a second tap later than that, SHALL only select. Mouse and pen clicks SHALL be unchanged.

#### Scenario: Double-tap a block
- **WHEN** the user taps a task's block in Week on a phone and taps it again at once
- **THEN** the task opens

#### Scenario: Double-tap on an iPhone
- **WHEN** the user double-taps a task's block in Safari on an iPhone, whose click carries no pointer type
- **THEN** the task opens

#### Scenario: Double-tap a habit
- **WHEN** the user double-taps a habit's block in Day on a phone
- **THEN** the habit's page opens, as a double-click opens it on a computer

#### Scenario: Hold a habit still
- **WHEN** the user holds a finger still on a habit's block for half a second and lifts it
- **THEN** the habit's menu opens where the finger lifted and the habit keeps its time

#### Scenario: Slow taps
- **WHEN** the second tap comes a second after the first
- **THEN** the task stays selected and does not open
