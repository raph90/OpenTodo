# Fly.io deploy (`fly.toml`, `fork/`, `fork-*.yml`)

**What differs:** The fork deploys itself; every hour it merges a new upstream release and its tag, and merges that pull request once every check passes

**Why:** Self-hosting the fork, always on upstream's latest release

**Upstream:** Fork only
