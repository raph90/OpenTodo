## REMOVED Requirements

### Requirement: A second tap opens a calendar task
**Reason**: Requiring a second tap leaves mobile users without details after tapping an item.
**Migration**: Tap once to open the item.

## ADDED Requirements

### Requirement: One tap opens a calendar item
One tap SHALL open a Calendar task in blocks, lanes, multi-day bars, slot rows, overflow rows, Week agenda and Month rows. Tapping a habit block or instance SHALL open its habit. A touch press SHALL count even if the click reports a mouse or no pointer type. Mouse, pen and keyboard behavior SHALL stay unchanged. A still long press on a habit block SHALL open its menu on release, as shall right-click and keyboard menu commands. Moving a held block SHALL retain drag behavior.

#### Scenario: Tap a task on an iPhone
- **WHEN** a finger taps a Week task once and Safari reports a mouse click or omits the pointer type
- **THEN** the task opens

#### Scenario: Tap one of several habit times
- **WHEN** a person taps the afternoon instance in Day
- **THEN** the habit opens without a check-in

#### Scenario: Hold a habit still
- **WHEN** a person holds a habit block still for half a second and lifts their finger
- **THEN** the menu opens at release and the habit keeps its time

#### Scenario: Tap a task block
- **WHEN** a person taps a Day task once
- **THEN** its task view opens

#### Scenario: Tap a habit block
- **WHEN** a person taps a Week habit block once
- **THEN** the habit opens

#### Scenario: Slow taps
- **WHEN** a person returns to Calendar and taps another task a second later
- **THEN** the other task opens immediately

#### Scenario: Tap a task in a slot
- **WHEN** a person taps the task title in a slot
- **THEN** the task opens without being completed
