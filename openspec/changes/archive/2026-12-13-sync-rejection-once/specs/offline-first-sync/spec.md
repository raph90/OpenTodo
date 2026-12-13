## ADDED Requirements
### Requirement: One-time sync refusal notices
A tab SHALL receive each new refusal once. Later sync progress or opening another tab SHALL NOT replay a historical refusal. Offline changes and convergence SHALL remain governed by the existing op log and refusal rules.

#### Scenario: Another tab reloads after a rejected edit
- **WHEN** a leader announces a refused change and another tab opens after the exchange
- **THEN** a clean sync shows no old warning and a new refusal still reaches both tabs
