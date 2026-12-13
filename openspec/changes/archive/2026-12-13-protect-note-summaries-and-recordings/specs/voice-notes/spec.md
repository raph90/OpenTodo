## ADDED Requirements
### Requirement: Interruptions during capture
The recorder SHALL release the microphone after startup failure and deliver captured audio and elapsed time through normal automatic completion after an unexpected stop. Offline recordings SHALL use existing local drafts and converge via normal note sync.

#### Scenario: Microphone disconnects
- **WHEN** the recorder emits its final data and stops before Done
- **THEN** automatic completion receives the recorded audio once with its duration
