#!/usr/bin/env node
// Whether the fork's deploy may skip its tests (fork/CHANGES.md "Deploy reuses PR tests"):
// only for a merge commit whose tree is exactly its pull request head's tree, when that head
// already has a successful pull_request run of the Fork deploy workflow. Anything else, a
// failed lookup included, tests. Prints `skip=true` or `skip=false` for $GITHUB_OUTPUT.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/**
 * @param {{ git: (args: string[]) => string, runs: (sha: string) => number, log?: (line: string) => void }} io
 *   `git` returns trimmed stdout, or '' when the command fails; `runs` counts the head's successful
 *   runs and may throw.
 */
export function testedAlready({ git, runs, log = () => {} }) {
  const head = git(['rev-parse', '-q', '--verify', 'HEAD^2'])
  if (!head) return false
  const tree = git(['rev-parse', 'HEAD^{tree}'])
  if (!tree || tree !== git(['rev-parse', `${head}^{tree}`])) return false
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

function runs(sha) {
  return countOf(execFileSync('gh', runsArgs(process.env.REPO, sha), { encoding: 'utf8' }))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`skip=${testedAlready({ git, runs, log: (line) => console.error(line) })}\n`)
}
