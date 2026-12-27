## MODIFIED Requirements

### Requirement: Go keys choose the sidebar space
The go sequences SHALL open their screens with the same sidebar on every screen (`app-shell` "Sidebar spaces"): `g e` SHALL open Notes and `g` then `Shift+H` SHALL open Habits, each marking its destination current, and no sequence SHALL change the sidebar's groups. No key SHALL be added or moved: `g n` stays Go to Anytime and `g h` stays Go to Updates. The `?` sheet and the keyboard guide SHALL describe `g e` as opening Notes and `g` then `Shift+H` as opening Habits, generated from the registry. The keys work offline and nothing is sent or converged.

#### Scenario: Into notes and back
- **WHEN** the user in Today presses `g e`, then `g t`
- **THEN** Notes opens with Notes current, then Today opens with Today current, and the sidebar's groups are the same throughout

#### Scenario: Into habits
- **WHEN** the user in Today presses `g` then `Shift+H`
- **THEN** Habits opens with Habits current and the sidebar lists no habits

#### Scenario: Settings in between
- **WHEN** the user on Notes presses `g s`
- **THEN** Settings opens and the sidebar is unchanged

#### Scenario: Anytime keeps its key
- **WHEN** the user presses `g n`
- **THEN** Anytime opens, as before this change
