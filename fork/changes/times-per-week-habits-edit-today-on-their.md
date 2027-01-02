# Times-per-week habits edit today on their grid

**What differs:** A times-per-week or per-month habit's month grid edits today and any earlier day (`editableDay` target flag); checking such a habit in records today wherever its series stands, which upstream ships since v1.18.0 (#2726)

**Why:** The series skipped days with records and stood a week ahead, so today couldn't be logged from the grid

**Upstream:** Issue #2648 (upstream fixed the check-in only); the server's `PlanLog` (Go) keeps upstream's rule for the API's log_habit
