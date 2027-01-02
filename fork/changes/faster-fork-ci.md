# Faster fork CI

**What differs:** Each fork change is its own file in `fork/changes/` instead of a row in one table. The deploy skips its test job when the merged tree is the one its pull request's run already passed. The `today` view's 8 ms CPU budget test is tried up to three times.

**Why:** Every merge made the other open pull requests conflict on the table, each merge waited about half an hour to test an already tested tree, and one slow measurement on a shared runner failed unrelated pull requests.

**Upstream:** Fork only
