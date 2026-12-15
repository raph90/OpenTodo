# Spec Delta

## ADDED Requirements

### Requirement: Habit cards
While Habits is on, the Habits screen SHALL draw each open habit as a card. The card SHALL show:
- an icon tile in the habit's colour;
- the title;
- a line with the current streak, the measure and the week's change;
- today's mark as the card's largest control.

From 640 px, the card SHALL also show the six earlier days' marks with the board's behaviour. On a phone, the card SHALL leave the week to the day strip. A times-per-week habit SHALL keep its period bar. Every control SHALL keep its name and behaviour.

#### Scenario: A card on the board
- **WHEN** the person opens Habits at 1280 px and Stretch has run 19 days
- **THEN** Stretch's card shows its tile, "Stretch", a flame with 19, six earlier days and today's large ring, and clicking the ring checks Stretch in

#### Scenario: A card on a phone
- **WHEN** the person opens Habits on a phone
- **THEN** each habit is a card with its tile, title and streak line, and today's ring at the end checks it in

### Requirement: A habit's icon
A habit SHALL have an icon: a name from the icon catalogue chosen in the habit form, or Automatic. Automatic SHALL show the title's leading emoji, else the title's first letter. When the tile shows the title's leading emoji, the card's title SHALL leave it out. The icon SHALL sync like the habit's colour, offline too.

#### Scenario: Pick an icon
- **WHEN** the person edits 📖 Read and picks the book icon
- **THEN** Read's tile shows the book, and the card's title reads "📖 Read"

#### Scenario: Automatic
- **WHEN** 🧘 Morning stretch has no icon picked
- **THEN** its tile shows 🧘 and its card's title reads "Morning stretch"
