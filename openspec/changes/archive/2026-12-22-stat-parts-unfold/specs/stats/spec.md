# Spec Delta

## ADDED Requirements

### Requirement: Unfold a composite's parts on its page
On a composite stat's page, each member under "Made of" SHALL be opened by its name, and SHALL unfold with a chevron beside it, named "Parts of <name>", to show what moved it, top down:

- A composite member SHALL unfold to its own members, each with its score, its change over the page's period, its share, and its own chevron and name, recursively. A member already above it on that path (a synced loop) SHALL not unfold again.
- Any other member SHALL unfold to its breakdown over the page's period, as on its own page, without a second Breakdown heading.
- Folding a member SHALL hide everything under it. Unfolding SHALL last while the page is open.

#### Scenario: Top down
- **WHEN** Health is made of Fitness, a composite made of Running, and the owner unfolds Fitness, then Running
- **THEN** Running is listed under Fitness with its score, and Running's breakdown for the page's period shows under it

#### Scenario: Open a part
- **WHEN** the owner chooses Fitness's name under "Made of"
- **THEN** Fitness's page opens
