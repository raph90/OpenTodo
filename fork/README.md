# This fork

`raph90/OpenTodo` runs its own OpenTodo server on Fly.io: upstream's latest release plus this fork's own changes. Nothing in `fork/`, `fly.toml` or the `fork-*.yml` workflows goes upstream.

## How it works

| Step | What happens |
| --- | --- |
| Pull request to `main` | `fork-deploy.yml` runs the Go and web tests |
| Merge to `main` | The same tests, then `flyctl deploy` builds the image on Fly and replaces the Machine. About shows `v1.18.0-raph.N` |
| Pull request review | Copilot reviews every pull request to `main` and each new push (ruleset "main: CI must pass", rule "Automatically request Copilot code review"), following `.github/copilot-instructions.md` |
| A pull request's CI fails, or Copilot's review leaves comments | `fork-copilot-autofix.yml` comments `@copilot …` asking it to fix the pull request, at most three times per pull request. The comment is posted with the `COPILOT_FIX_TOKEN` secret (a fine-grained token of the owner on this repository: Pull requests read and write), because Copilot only acts on a mention from someone with write access; without the secret the workflow does nothing |
| `main` moves | `fork-update-prs.yml` brings every open pull request to `main` with auto-merge on up to date (`SYNC_TOKEN`), so its checks run again against the new `main` before it merges: the ruleset requires an up-to-date branch. A stand-in for a merge queue, which GitHub offers only to organisation repositories; a branch with a conflict is left for you |
| Every hour | `fork-upstream-sync.yml` merges a newer upstream **release** into `sync/vX.Y.Z`, opens a pull request and, once every check passes (the security scans included), turns auto-merge on, which deploys it. A conflict or a failing test fails the run (GitHub emails you) and leaves it to you |

- **Only releases** come from upstream, never upstream's `main`.
- **Pull requests to upstream** start from `upstream/main` on their own branch, never from this fork's `main`.
- **The image** is upstream's Dockerfile, generated into `fork/Dockerfile.fly` by `fork/flyfile.sh` with its final `USER` switched to root, because Fly mounts volumes owned by root.
- **One Machine, one volume**: SQLite can't be shared, so deploys use `--ha=false`.

## One-time setup

1. `brew install flyctl`, then `fly auth login`.
2. `fly apps create raph-opentodo` (or another name; change `app` and `OPENTODO_BASE_URL` in `fly.toml` to match).
3. `fly volumes create opentodo_data --region lhr --size 1 --app raph-opentodo`.
4. `fly tokens create deploy --app raph-opentodo`, and save the token as the `FLY_API_TOKEN` secret of a `production` environment in the fork's **Settings → Environments**.
5. In the fork's **Actions** tab, enable workflows, then disable every workflow except **Fork deploy**, **Fork upstream sync**, **Fork Copilot autofix**, **Fork update pull requests**, **CI** and **Security scans**. CI and Security scans check pull requests as upstream's do (CI runs the lint that Fork deploy doesn't), and an upstream sync merges itself only when every check passes.
6. Create a fine-grained token (**Settings → Developer settings → Fine-grained tokens**) for this repository only, with **Contents**, **Pull requests** and **Workflows** read and write, and save it as the `SYNC_TOKEN` repository secret. Renew it before it expires.
7. Merge to `main` (or run **Fork deploy** by hand). Open the app address, read the setup code with `fly logs`, and create the owner account.

## Moving from PikaPods

1. On PikaPods, in **Settings → Server → Backups**, set an S3 or WebDAV destination, **Back up now**, and download the archive.
2. On the Fly server, **Settings → Server → Backups → Restore from a backup**, and upload it.
3. On each device, start over (clear the site's data, or reinstall the app) and sign in at the new address. Devices that installed upstream's signed releases otherwise flag this server's builds as unsigned, and once upstream turns refusal on they would refuse them ([Signed updates](../docs/signed-updates.md)).
4. When everything is there, stop the PikaPods pod.

## Day to day

- `fly logs` and `fly status` for the server, `fly ssh console` for a shell.
- Keep the server's own S3 or WebDAV backups on: the Fly volume is one disk.
- An upstream sync with failing tests: fix it on the `sync/` branch before merging.
