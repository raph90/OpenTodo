# Proposal

## Why

The owner found the Habits page too plain and pointed to Habitify on 2026-12-14: colour, an icon per habit and a big ring to tick. On 2026-12-14 they chose cards that keep the week, and an icon picked per habit. It has to look right on a phone too.

## What Changes

- Each habit on the Habits screen is a card. On the desktop board, the card holds:
  - an icon tile in the habit's colour;
  - the title, with a line under it for the streak (in the habit's colour while it runs), the measure and the week's change;
  - the six days before today as marks;
  - today as a large ring, then the menu.
  The streak column goes, and the group headings become plain text.
- On a phone, each habit is a card with its tile, title, streak line and today's large ring at the end. The day strip at the top keeps the week, so the card drops its own week thread. A times-per-week habit keeps its period bar.
- The narrow desktop list shows the tile instead of the colour dot.
- The three tiles above the board each get a coloured badge: Today (check), Last 7 days (calendar), Streak (flame).
- A habit has an icon, `habit_icon`: a name from the icon catalogue, or Automatic. Automatic shows the title's leading emoji, else its first letter. The habit form picks it. When the tile shows the title's emoji, the card's title leaves it out.

ROADMAP: no row. One additive op field, `habit_icon`. No new environment variable.
