# Visual comparison off on PRs

**What differs:** `ui-visual` job in `.github/workflows/ci.yml`, its check in `scripts/repo-checks.test.mjs`

**Why:** Upstream 1.31 runs it on pull requests (ci-pr-visual); the fork's screens differ from upstream's baselines, which it has never regenerated

**Upstream:** Fork only
