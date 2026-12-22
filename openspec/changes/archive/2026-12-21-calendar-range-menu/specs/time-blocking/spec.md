## MODIFIED Requirements

### Requirement: Days range
The Calendar destination SHALL offer a **Days** range, between Week and Month in its range menu, reachable at `/days[/YYYY-MM-DD]`. Days SHALL show the Day and Week time grid, with each column named by its weekday and date, for a number of consecutive days starting on the anchor day (today when the address carries no date). The number SHALL be 2 to 7, 3 by default, typed in a number field that the range menu shows under Days while Days is the view, kept on the device and never synced; a typed value outside 2 to 7 SHALL not be applied, and a stored value outside 2 to 7 SHALL read as 3. Previous and Next SHALL move by that number of days. Switching to or from Days SHALL keep the anchor day, and the sidebar's Calendar item SHALL open Days when it was the last mode used on the device. Everything that works on Week's grid SHALL work on Days's.

#### Scenario: Three days by default
- **WHEN** the owner opens Days on Wednesday 14 October
- **THEN** the grid shows Wednesday 14, Thursday 15 and Friday 16 October

#### Scenario: Five days
- **WHEN** the owner types 5 in the range menu's field under Days
- **THEN** the grid shows 14 to 18 October, Next moves to 19 to 23 October, and Days shows five days on this device until changed

## ADDED Requirements

### Requirement: Calendar range menu
At every width the Calendar's range switch SHALL be one menu button named after the current view ("N days" while Days is the view) that lists Day, Week, Days, Month, Quarter and Plan, the current one checked. Choosing a view SHALL switch to it keeping the anchor date, and close the menu, except Days: choosing Days SHALL keep the menu open and show, under it, a number field holding the count with focus in it; Enter in the field SHALL close the menu. The page's ⋯ menu SHALL not list the count.

#### Scenario: Days takes a typed count
- **WHEN** the owner on Week opens the range menu, chooses Days, types 5 and presses Enter
- **THEN** the grid shows five days from the anchor, the menu is closed and its button reads "5 days"
