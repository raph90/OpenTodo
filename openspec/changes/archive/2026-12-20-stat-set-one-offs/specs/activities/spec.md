# Spec Delta

## ADDED Requirements

### Requirement: One-off activities
Activities SHALL offer Log a one-off, which takes a name, a day no later than today, and any number of effects, each a live effort stat, counted measure or Average goal with a signed amount. It SHALL save, as one undoable action, an activity marked one-off with those effects, logged once on that day. A one-off SHALL count wherever a log counts: the day's totals on Activities, measures, goals and a stat's levels and breakdown, under its name. No list, picker, chip row, search or name match, in the app or for the assistant, SHALL offer a one-off, it SHALL have no page of its own, and its effects SHALL NOT be listed among the rules on a stat's Effects. It works offline.

#### Scenario: A wedding
- **WHEN** the owner logs a one-off "Wedding" yesterday with Mood −6
- **THEN** yesterday's totals list Wedding, Mood's breakdown shows "Wedding −6", and Wedding is not in the Activities list, the chip row or Mood's Effects

## MODIFIED Requirements

### Requirement: Activity amount maps
An activity's page SHALL show square days for the current month and the last 53 weeks through today. Both maps SHALL respect the chosen start of the week. Each day SHALL show the same total as History for this activity. Larger amounts SHALL use stronger shades of the activity's colour, with neutral squares for days without logs. In every palette colour, in light and dark, the shades SHALL run one way in lightness, and the least SHALL have a contrast of at least 2:1 against both the page and a day without logs. The date and amount with its unit SHALL be available without relying on colour or a mouse. The maps SHALL work offline and converge with History after sync.

#### Scenario: Daily amounts rather than entry counts
- **WHEN** the owner logs 10 g twice on Monday and 80 g once on Tuesday, with nothing on Wednesday in the current month
- **THEN** both maps expose 20 g on Monday and a stronger shade for 80 g on Tuesday, with Wednesday neutral

#### Scenario: Offline correction
- **WHEN** the owner removes the only entry for today while offline
- **THEN** both maps immediately show today as neutral and other devices show the same after sync

#### Scenario: A small amount in yellow
- **WHEN** a yellow activity logged its smallest amount on Monday, in the light theme
- **THEN** Monday's square reads at 2:1 or more against both the page and an empty day
