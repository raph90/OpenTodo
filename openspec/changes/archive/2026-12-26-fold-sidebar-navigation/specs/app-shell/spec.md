## ADDED Requirements

### Requirement: Fold primary destinations and favourites
The expanded web sidebar SHALL offer separate fold controls for the primary destinations and Favourites. Both sections SHALL start open and remember their state on this device. The icon rail SHALL continue to show their destination icons and an empty Favourites section SHALL stay hidden.

#### Scenario: Fold and revisit
- **WHEN** a person closes Favourites and reloads the page
- **THEN** its heading remains available to reopen the pinned items, and Primary retains its own fold state

#### Scenario: Reach a folded destination from the rail
- **WHEN** Primary is folded and the person switches to the icon rail
- **THEN** the destination icons are available and expanding the sidebar restores the folded Primary section
