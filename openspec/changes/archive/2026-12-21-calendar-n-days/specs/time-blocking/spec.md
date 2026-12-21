## ADDED Requirements

### Requirement: Days range
The Calendar destination SHALL offer a **Days** range, between Week and Month in its range switch (and its menu below 768 px), reachable at `/days[/YYYY-MM-DD]`. Days SHALL show the Day and Week time grid, with each column named by its weekday and date, for a number of consecutive days starting on the anchor day (today when the address carries no date). The number SHALL be 2 to 7, 3 by default, chosen in the page's menu as "Days shown: N", kept on the device and never synced; a stored value outside 2 to 7 SHALL read as 3. Previous and Next SHALL move by that number of days. Switching to or from Days SHALL keep the anchor day, and the sidebar's Calendar item SHALL open Days when it was the last mode used on the device. Everything that works on Week's grid SHALL work on Days's.

#### Scenario: Three days by default
- **WHEN** the owner opens Days on Wednesday 14 October
- **THEN** the grid shows Wednesday 14, Thursday 15 and Friday 16 October

#### Scenario: Five days
- **WHEN** the owner chooses "Days shown: 5" from the page's menu
- **THEN** the grid shows 14 to 18 October, Next moves to 19 to 23 October, and Days shows five days on this device until changed
