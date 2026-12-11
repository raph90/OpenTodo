# Working on this fork

`raph90/OpenTodo` is upstream OpenTodo's latest release plus a few changes of its own, deployed to Fly.io on every merge to `main` (`fork/README.md`). Everything in `AGENTS.md` still applies; these rules come on top.

## Two kinds of branch

| Branch | Based on | Goes to | Deploys |
| --- | --- | --- | --- |
| An upstream contribution (`fix/…`, `feat/…`) | `upstream/main` | A pull request to `OpenTodoApp/OpenTodo` | No |
| A fork change (`fork/…`) | `origin/main` | A pull request to this fork's `main` | On merge |

- Never base an upstream pull request on this fork's `main`: it carries the fork's own commits.
- The fork changes whatever its owner wants, whenever they want; nothing waits for upstream. A change worth offering upstream too can land in the fork first, and the upstream pull request then uses the same commit (cherry-picked onto `upstream/main`).
- A fork-only change (one upstream's specs disagree with) gets a row in `fork/CHANGES.md`: what differs, why, and the upstream issue or proposal. Update the docs it contradicts in the same change, and propose it upstream when it has proved itself.
- Change upstream's own files only as much as the change needs: every line the fork changes can conflict with the upstream sync. This is advice for keeping syncs clean, not a limit on what the fork may change.

## Strings are English only

The fork never needs localization, so a fork change writes English strings and nothing else. This replaces upstream's "into every catalog" rule (`CONTRIBUTING.md`, `docs/translating.md`) for fork branches.

- A new user-visible string still goes through `t()` (`t.rich()`, `msg()`) as usual; the English text is the message id.
- Run `node scripts/i18n/extract.mjs --write` when the string list changes, so `web/src/locales/messages.json` lists the new messages.
- Add nothing to the other catalogs in `web/src/locales/`, and no translations anywhere (iOS, Android, extension, Obsidian, server mail). Other languages show the English text: a message a catalog lacks falls back to its source text (`lookup` in `web/src/lib/i18n/catalog.ts`, tested in `i18n.test.ts`).
- `make i18n-check` agrees: with `FORK_ENGLISH_ONLY = true` in `scripts/i18n-check.mjs`, a message missing from a shipped web catalog is a count line (`de: 1200 of 1480 (the rest shows English)`), not a failure. Malformed messages, placeholder and tag mismatches, plural categories, ellipses, copied translations and stale entries still fail.
- **Upstream pull requests keep upstream's rules.** A branch based on `upstream/main` has none of the above: its new strings go into every catalog, `make i18n-check` there does not have the switch, and the pull request is not ready until it passes. A change cherry-picked from the fork to upstream gets its translations added on the upstream branch first.

## Follow the patterns that are there

Before adding a mechanism, find how the codebase already does it and use that.

- **Module-level state** (a cache, a flag, a registered callback) registers a reset with `resettable()` (`web/src/lib/moduleState.ts`); a guard test caps the files without one.
- **A screen asking the Shell for something** (open the quick-add sheet, open Search) uses a small request module with an opener the Shell registers (`requestQuickAddSheet`, `requestSearch`), not prop drilling through unrelated components.
- **Two implementations of one thing** (the Shell's `PhoneBar` and `PhonePageHeader` are both phone top bars): change both, test both, and say in the pull request that they are duplicates.
- **Logic** goes in pure functions in `web/src/lib` with unit tests; components stay thin.
- **New tests** assert behaviour (what is listed, in what order, what opens) over exact class strings where they can.
- **Comments** say why, briefly; cite the design decision (`slot-list-order D1`) instead of retelling it.

## Before a commit

1. Tests first: watch the new test fail, then make it pass.
2. Read the whole staged diff (`git diff --staged --stat`, then the diff). Every file in it is meant to be there, and nothing meant is missing.
3. Never commit a local workaround. On macOS: the `PullToSync` case clash (upstream #2585) needs the import pointed at `./PullToSync.tsx` to run the web app or its tests; edit only that line back afterwards, never `git checkout` the whole file.
4. Run tests as CI does: `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8`. Without them about 40 date tests fail on a Mac whatever the change.
5. Run the checks for what changed while you work: `npx vitest run <files>`, `npx eslint <files>`, `make ui-lint` for screens, `make docs-check` for docs, `node --test scripts/repo-checks.test.mjs` for workflows. The full run comes before the pull request (below).

## Before a pull request

Run everything CI runs, locally, before `gh pr create`. A pull request is never the place to find out that a check fails.

1. Bring the branch up to date: `git fetch origin && git merge origin/main`. Resolve conflicts (`fork/CHANGES.md`: keep every row), then run the checks below on the merged result.
2. Repository checks, from the root: `make ci-checks` (gofmt, ui-lint, i18n-check, templates, news, OpenSpec, deploy templates, repo-check) and `make docs-check`.
3. Web, from `web/`: `npm run typecheck`, `npm run lint` (eslint with no warnings, then knip), and the **whole** suite: `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run`.
4. Server, from the root: `go vet ./...`, `make staticcheck`, `go run golang.org/x/vuln/cmd/govulncheck@v1.8.0 ./...`, `TZ=UTC go test ./... -count=1`.
5. When web imports or entry code changed: build and run `make bundle-budget` (712 KB first load, `web/bundle-budget.json` for the entry). When an op schema changed: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, and commit the result.
6. Every check passes. A failure is acceptable only if the same test fails on an unchanged `origin/main` checkout, run the same way. Check it, never assume it, and name each one in the pull request body ("fails on main too: …"). Known macOS-only cases (the `PullToSync` case clash) still count: show that they fail on main.
7. Put the commands you ran and their results in the pull request body.

## Merging

- `main` requires the `CI result` and `test` checks (ruleset "main: CI must pass"). Open the pull request, then `gh pr merge <n> --auto --merge`: it merges itself once both pass, and a merge deploys within about 20 minutes. The ruleset also requires the branch to be up to date with `main`; `fork-update-prs.yml` updates auto-merge pull requests whenever `main` moves, so their checks run again against it.
- When pull requests both add rows to `fork/CHANGES.md`, put a new row in the middle of the table, not at the end, so they do not conflict.
- A deploy that fails on Fly's builder (`error reading from server: EOF`) is rerun with `gh run rerun <id> --failed`; any other failure is investigated first.
- After a merge, check the live version: `curl -s https://raph-opentodo.fly.dev/api/v1/auth/status`.
