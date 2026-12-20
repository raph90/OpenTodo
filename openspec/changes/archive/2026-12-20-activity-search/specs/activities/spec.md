# Spec Delta

## ADDED Requirements

### Requirement: Search and log activities
The Activities tab SHALL show a search field above its list on every width. Typing SHALL filter activities by name, ignoring case and accents, best match first (exact, then every word a word prefix, then fuzzy), as a flat list without groups or day totals. Enter in the field SHALL log the usual serving of the top match, offer Undo and clear the field; a result's + SHALL log it in one tap. Escape SHALL clear the search. With no match, the tab SHALL say so and Enter SHALL log nothing.

#### Scenario: Log chocolate from the search
- **WHEN** the owner types "choc" with Chocolate, Hot chocolate and Coffee listed and presses Enter
- **THEN** Chocolate is listed first, its usual serving is logged with Undo, and the field is empty again

#### Scenario: A phone
- **WHEN** the owner types "cofe" on a phone and taps the + of Coffee
- **THEN** one serving of Coffee is logged
