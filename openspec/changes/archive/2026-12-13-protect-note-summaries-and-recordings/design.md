## Context
Project visibility includes inherited exclusions. Browser capture can finish on its own.
## Goals / Non-Goals
Keep excluded notes private and captured audio available. No new UI or recorder controls.
## Decisions
Use effective exclusions before composing summaries. Reuse auto-stop and the existing recording promise. No data model or dependency changes.
## Risks / Trade-offs
Test an inactive recorder before stop delivery and startup failures.
