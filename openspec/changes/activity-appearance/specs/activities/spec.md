# Spec Delta

## ADDED Requirements

### Requirement: Activity appearance choices
On create and edit, the owner SHALL be able to choose an icon from the Habits catalogue and a colour from its palette, or reset either to “Automatic”. Both choices SHALL be keyboard accessible, work offline and converge independently after sync. Saving one choice SHALL NOT overwrite an untouched choice.

#### Scenario: Create offline
- **WHEN** the owner creates Coffee with a cup icon and a blue colour offline
- **THEN** Coffee immediately shows a blue cup tile in the list and the editor retains both choices when reopened
- **AND** the same choices appear on another device after sync

#### Scenario: Independent edits
- **WHEN** one offline device changes only Coffee's icon and another changes only its colour
- **THEN** both devices show the new icon in the new colour after sync without changing any log

#### Scenario: Automatic appearance
- **WHEN** an activity has no selections or the owner resets both choices
- **THEN** its tile uses the title's leading emoji or first letter and a stable colour for that activity across devices
- **AND** resetting just one choice leaves the other intact

### Requirement: Readable activity rows
The Activities list and daily summaries SHALL show matching coloured tiles, align names and daily amounts in separate columns and give serving and effects less emphasis than the name. Stat groups SHALL have distinct headings and space between groups. Log and timer controls SHALL remain separate, visible when available and keyboard accessible. Rows SHALL reflect local data offline and converge with synced appearance and totals.

#### Scenario: One activity under two stats
- **WHEN** the owner groups by stat and logs Coffee under one of its two stats
- **THEN** both groups show the same tile and today's amount, with one Coffee total under “Today”
- **AND** each heading stands apart from the preceding group's last row without relying on colour

#### Scenario: Narrow screen
- **WHEN** an activity with a long name and a total of 12.5 km appears on a phone
- **THEN** the total and unit remain readable alongside separate buttons for logging and timing without horizontal scrolling
- **AND** turning off time tracking removes only the timer control

## MODIFIED Requirements

### Requirement: Activity amount maps
An activity's page SHALL show square days for the current month and the last 53 weeks through today. Both maps SHALL respect the chosen start of the week. Each day SHALL show the same total as History for this activity. Larger amounts SHALL deepen the activity's colour. Days without logs SHALL stay neutral. In every palette colour, in light and dark, the shades SHALL run one way in lightness, and the least SHALL have a contrast of at least 2:1 against both the page and a day without logs. The date and amount with its unit SHALL be available without relying on colour or a mouse. The maps SHALL work offline and converge with History and the activity's colour after sync.

#### Scenario: Daily amounts rather than entry counts
- **WHEN** the owner logs 10 g twice on Monday and 80 g once on Tuesday, with nothing on Wednesday in the current month
- **THEN** both maps expose 20 g on Monday and a stronger shade for 80 g on Tuesday, with Wednesday neutral

#### Scenario: Offline correction
- **WHEN** the owner removes the only entry for today while offline
- **THEN** both maps immediately show today as neutral and other devices show the same after sync

#### Scenario: Recolour existing history
- **WHEN** the owner changes an activity's colour offline
- **THEN** both maps immediately use the new hue for all positive totals, including past days, without changing their amounts or relative strengths
- **AND** empty days stay neutral and other activities retain their colours

#### Scenario: A small amount in yellow
- **WHEN** a yellow activity logged its smallest amount on Monday, in the light theme
- **THEN** Monday's square reads at 2:1 or more against both the page and an empty day
