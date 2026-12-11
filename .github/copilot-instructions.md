# Instructions for GitHub Copilot

This repository is `raph90/OpenTodo`, a fork of OpenTodo. Read and follow `AGENTS.md` (the project's rules) and `fork/AGENTS.md` (the fork's rules, which come on top). The most important ones:

- **Before pushing, run every check CI runs** (fork/AGENTS.md, "Before a pull request"): merge `origin/main`, then `make ci-checks`, `make docs-check`, from `web/` `npm run typecheck`, `npm run lint` and the whole `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run`, and when Go changed `go vet ./...`, `make staticcheck` and `TZ=UTC go test ./... -count=1`. A failure is acceptable only if it fails the same way on an unchanged `origin/main`; say so in the pull request.
- **Fix the root cause.** Change a test only when the test itself is wrong, and never weaken what it asserts.
- **Strings are English only** in the fork: new strings go through `t()` and into `web/src/locales/messages.json` (`node scripts/i18n/extract.mjs --write`), never into the other catalogs.
- **Keep changes small** in upstream's files; every changed line can conflict with the upstream sync.
- A change that differs from upstream gets a row in `fork/CHANGES.md`, added in the middle of the table.
- In a review, flag correctness bugs, missing tests and broken fork rules; skip style nits the linters already check.
