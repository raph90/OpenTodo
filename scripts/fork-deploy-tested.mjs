#!/usr/bin/env node
// Whether the fork's deploy may skip its tests (fork/CHANGES.md "Deploy reuses PR tests"):
// only for a merge commit whose tree is exactly its pull request head's tree, when that head
// already contained main as it was before the merge (the branch was up to date) and has a
// successful pull_request run of the Fork deploy workflow. The run tested GitHub's merge of the
// head with an earlier main, which the head contains, so it tested this very tree; a stale head
// after a revert on main does not qualify (PR 221 review). Anything else, a failed lookup
// included, tests. Prints `skip=true` or `skip=false` for $GITHUB_OUTPUT.
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * @param {{ git: (args: string[]) => string, behind: (base: string, head: string) => number, runs: (sha: string) => number, before?: string, log?: (line: string) => void }} io
 *   `before`, main's tip before the push (github.event.before).
 *   `git` returns trimmed stdout, or '' when the command fails; `behind` counts the commits of
 *   `base` missing from `head`, `runs` the head's successful runs; both may throw.
 */
export function testedAlready({ git, behind, runs, before = '', log = () => {} }) {
  const head = git(['rev-parse', '-q', '--verify', 'HEAD^2'])
  if (!head || git(['rev-parse', '-q', '--verify', 'HEAD^3'])) return false
  const base = git(['rev-parse', '-q', '--verify', 'HEAD^1'])
  // The first parent is main's tip before this push, not a parent of some other shape (PR 221 review).
  if (!before || base !== before) return false
  const tree = git(['rev-parse', 'HEAD^{tree}'])
  if (!base || !tree || tree !== git(['rev-parse', `${head}^{tree}`])) return false
  let missing
  try { missing = behind(base, head) } catch { return false }
  if (missing !== 0) return false
  let n
  try { n = runs(head) } catch { return false }
  if (!(Number.isInteger(n) && n > 0)) return false
  log(`The tree of ${head} already passed on its pull request; not testing again.`)
  return true
}

function git(args) {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' }
}

/** The lookup: this workflow's successful pull_request runs for one head commit. */
export const runsArgs = (repo, sha) => ['run', 'list', '-R', repo, '--workflow', 'fork-deploy.yml', '--event', 'pull_request', '--commit', sha, '--status', 'success', '--json', 'databaseId', '--jq', 'length']

/** gh's answer as a count; anything but a whole number reads as none. */
export const countOf = (out) => (/^\d+$/.test(out.trim()) ? Number(out.trim()) : 0)

/** The compare lookup: how many of `base`'s commits `head` lacks. */
export const behindArgs = (repo, base, head) => ['api', `repos/${repo}/compare/${base}...${head}`, '--jq', '.behind_by']

/** The compare answer; anything but a whole number reads as behind. */
export const behindOf = (out) => (/^\d+$/.test(out.trim()) ? Number(out.trim()) : -1)

function behind(base, head) {
  return behindOf(execFileSync('gh', behindArgs(process.env.REPO, base, head), GH))
}

// A lookup that stalls is killed and tests (PR 221 review: gh sets no deadline of its own).
const GH = { encoding: 'utf8', timeout: Number(process.env.GH_LOOKUP_TIMEOUT_MS) || 30_000 }

function runs(sha) {
  return countOf(execFileSync('gh', runsArgs(process.env.REPO, sha), GH))
}

// Resolved, since the module's own URL is (a temp dir behind a symlink otherwise never matches).
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.stdout.write(`skip=${testedAlready({ git, behind, runs, before: process.env.BEFORE ?? '', log: (line) => console.error(line) })}\n`)
}
