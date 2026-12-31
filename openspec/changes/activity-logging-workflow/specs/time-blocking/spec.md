## ADDED Requirements

### Requirement: Phone grids change dates only through explicit navigation
Below the calendar's 40 rem breakpoint this rule SHALL supersede sideways scrolling in Day, Week and Days. The grid SHALL show the selected period only. A horizontal swipe SHALL NOT move the grid sideways or change its date. Vertical scrolling, pinch zoom, Today, date selection and the previous and next controls SHALL remain available. The agenda and desktop behavior SHALL not change. This local interaction SHALL work offline and write no synchronized preference.

#### Scenario: Scroll an appointment list
- **WHEN** a person swipes diagonally on a phone Week grid
- **THEN** the same three dates remain visible and Next still advances three days

#### Scenario: Use a wider screen
- **WHEN** the same person opens Day on a desktop and scrolls sideways
- **THEN** the view still settles on a whole day
