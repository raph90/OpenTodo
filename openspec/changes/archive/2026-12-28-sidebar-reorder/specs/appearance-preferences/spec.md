## MODIFIED Requirements

### Requirement: Primary destination order
Each user SHALL have a synced order of the primary sidebar destinations. Settings → Appearance SHALL list the destinations that can be primary in that order: Inbox, Today, Upcoming, Anytime, Calendar and Views, Habits and Activities while the Habits space is on, Stats, Goals and Measures while the Goals space is on, and the promotable ones with their "Show in sidebar" switch. Each row SHALL have a drag handle and Move up and Move down in its menu, and Alt+↑ and Alt+↓ SHALL move the focused row. Dragging a destination in the sidebar SHALL write the same order (app-shell "Reorder the sidebar by dragging").

The sidebar SHALL list the primary destinations that are shown in this order:
- destinations missing from it follow in the default order;
- ids a client does not know, and ids of places that are no longer destinations, are ignored and kept.

The order is an additive field of the user's preferences row, separate from the promotion list: written offline through the outbox, converging by last-writer-wins on the whole order, and included in the export. It SHALL apply in every "How you work" mode. Unless the person chose the tab bar's places ("Tab bar places"), on a phone the tab bar lists Inbox, Today and Upcoming in this order, then Projects. The drawer lists the primary destinations in the stored order and does not repeat those the bar holds. The bar reads the stored order from the local preferences row, so it is right offline and follows a reorder from another device after sync.

#### Scenario: Move Today first
- **WHEN** the user moves Today above Inbox with Move up in Settings → Appearance
- **THEN** the sidebar lists Today, Inbox, Upcoming, Anytime, Calendar, Views on this device at once and on the user's other devices after sync

#### Scenario: Phone tab bar follows the order
- **WHEN** the user moved Today above Inbox and opens the app on a 390 px phone
- **THEN** the tab bar shows Today, Inbox, Upcoming and Projects, and the drawer lists Anytime, Calendar and Views without repeating those three

#### Scenario: Keyboard
- **WHEN** focus is on the Calendar row of the list and the user presses Alt+↑ twice
- **THEN** Calendar moves above Anytime and Upcoming, the change is announced, and focus stays on the Calendar row

#### Scenario: Newly promoted destination
- **WHEN** the stored order holds `today,inbox,upcoming,anytime,calendar,views` and the user promotes Completed
- **THEN** Completed is listed last among the primary destinations, and can then be moved

#### Scenario: Order from before
- **WHEN** the stored order is `today,inbox,someday,upcoming,calendar` from an earlier version
- **THEN** the sidebar lists Today, Inbox, Upcoming, Calendar, Anytime, Views, and the stored order is unchanged

#### Scenario: Concurrent reorders
- **WHEN** the laptop moves Calendar first and the phone moves Upcoming first, both offline, then both sync
- **THEN** every device shows the order written last, whole

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored order
- **THEN** it shows its default order and keeps the field unchanged, and a later promotion from that client does not remove it
