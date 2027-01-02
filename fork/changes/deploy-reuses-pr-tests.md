# Deploy reuses PR tests

**What differs:** `scripts/fork-deploy-tested.mjs`, the Fork deploy's "Tested already?" step: a merge whose tree is exactly its pull request head's, where that head was up to date with main (GitHub's compare shows it behind by none) and has a successful pull_request run, skips the test job's steps; any other push, or a failed lookup, tests

**Why:** Each merge waited about half an hour to test an already tested tree

**Upstream:** Fork only
