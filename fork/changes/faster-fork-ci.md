# Faster fork CI

**What differs:** Each fork change is its own file in `fork/changes/` instead of a row in one table. The `today` view's 8 ms CPU budget test is tried up to three times.

**Why:** Every merge made the other open pull requests conflict on the table, and one slow measurement on a shared runner failed unrelated pull requests.

**Upstream:** Fork only
