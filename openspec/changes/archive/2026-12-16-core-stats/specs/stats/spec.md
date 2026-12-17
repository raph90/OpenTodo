## ADDED Requirements
### Requirement: Foldable core stats
The Stats tab SHALL label top-level stats Core stats and nest members under every composite they belong to. Each composite with members SHALL fold independently without changing chart selection.

#### Scenario: Foldable core stats
- **WHEN** Nutrition contributes to Health and the owner folds Health
- **THEN** Nutrition disappears under Health and its selected chart line remains visible.
