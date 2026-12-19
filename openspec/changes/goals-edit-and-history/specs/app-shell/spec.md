## ADDED Requirements

### Requirement: Goals lists retain their place
Each Goals list visit SHALL keep its resolved tab through history and Focus.
Only an accepted change of tab by the user SHALL update the device preference.
This works offline and does not sync across devices; fresh visits on the same device
SHALL use the latest saved choice unless a local write failed.

#### Scenario: Direct visit and cleanup
- **WHEN** a direct visit to `/goals` or `/goals/` without saved history state opens Stats, then the user chooses Measures and goes Back
- **THEN** Stats returns and Measures remains saved
- **AND** opening and closing an overlay or clearing `?task=<id>` before changing tabs does not alter this result

#### Scenario: Focus and other windows
- **WHEN** another window saves a different tab while the user is in Focus
- **THEN** leaving Focus restores the previous list but a fresh visit uses the new saved choice
- **AND** a failed local preference write keeps the local choice available in memory

#### Scenario: Cancelled departure
- **WHEN** the user chooses a tab from Settings with unsaved changes and cancels
- **THEN** Settings stays open and the preference stays unchanged until a retry with Discard

#### Scenario: History outpaces a transition
- **WHEN** the user visits two tabs at `/goals`, enters Settings and goes Back twice quickly
- **THEN** the first tab stays visible after the Settings transition would have finished

#### Scenario: Empty forms
- **WHEN** a user opens New goal, New stat or New measure on desktop and goes Back to another list and Forward
- **THEN** the list returns without reopening the form

#### Scenario: iPhone edge gesture
- **WHEN** the user goes from Stats to Goals at the same address and swipes Back
- **THEN** Stats returns instead of the drawer opening

### Requirement: Explicit Goals destinations
Explicit routes SHALL take precedence over a visit's fallback tab. Navigation SHALL
work offline and remain local; deletion SHALL converge through normal goal sync.

#### Scenario: Deliberate reselect versus direct link
- **WHEN** Measures is saved, a tracker link opens Goals and the user reselects Goals
- **THEN** history stays unchanged and a fresh visit still opens Measures
- **AND** an explicit Measures route copied from the Goals entry opens `/goals/measures`
- **AND** the shell can replace `/goals` showing Measures with `/goals/measures`

#### Scenario: Delete finishes after Back
- **WHEN** a user opens a goal from Stats, deletes it and goes Back before the write completes
- **THEN** Stats stays open without a new entry; only a user still viewing that goal returns to Goals on completion

### Requirement: Goals focus follows navigation intent
Tab controls SHALL retain keyboard focus, whereas sidebar and drawer navigation SHALL focus the destination heading.

#### Scenario: Keyboard selection
- **WHEN** the user presses Right twice in the page tab control
- **THEN** focus stays on the selected tab after each frame

#### Scenario: Drawer selection or dismissal
- **WHEN** the user opens the drawer from the focused menu button on Stats and selects Goals
- **THEN** the Goals heading receives focus, and Back restores Stats at `/goals` without changing the saved Goals choice
- **AND** dismissing the drawer without navigating restores focus to the menu button
