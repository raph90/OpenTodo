// The deploy's skip decision (fork/changes/deploy-reuses-pr-tests.md), with Git and Actions mocked.
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { behindArgs, behindOf, countOf, runsArgs, testedAlready as decide } from './fork-deploy-tested.mjs'

// Up to date by default: the head lacks none of main's commits.
const testedAlready = (io) => decide({ behind: () => 0, before: 'main', ...io })

const repo = ({ head = 'pr', base = 'main', third = '', trees = { 'HEAD^{tree}': 't1', 'pr^{tree}': 't1' } } = {}) => (args) => {
  if (args[0] === 'rev-parse' && args.includes('HEAD^2')) return head
  if (args[0] === 'rev-parse' && args.includes('HEAD^1')) return base
  if (args[0] === 'rev-parse' && args.includes('HEAD^3')) return third
  return trees[args.at(-1)] ?? ''
}

test('a merge with its pull request head\'s tree and a successful run skips', () => {
  const lines = []
  assert.equal(testedAlready({ git: repo(), runs: (sha) => (sha === 'pr' ? 1 : 0), log: (l) => lines.push(l) }), true)
  assert.match(lines[0], /pr already passed/)
})

test('a merge with a different tree tests', () => {
  assert.equal(testedAlready({ git: repo({ trees: { 'HEAD^{tree}': 't1', 'pr^{tree}': 't2' } }), runs: () => 1 }), false)
})

test('a push that is not a merge tests', () => {
  // Even where a bare `^{tree}` would match, no second parent is no merge.
  assert.equal(testedAlready({ git: repo({ head: '', trees: { 'HEAD^{tree}': 't1', '^{tree}': 't1' } }), runs: () => 1 }), false)
})

test('no successful run tests', () => {
  assert.equal(testedAlready({ git: repo(), runs: () => 0 }), false)
})

test('a failed or unreadable lookup tests', () => {
  assert.equal(testedAlready({ git: repo(), runs: () => { throw new Error('HTTP 502') } }), false)
  assert.equal(testedAlready({ git: repo(), runs: () => Number.NaN }), false)
})

test('an unreadable tree tests', () => {
  assert.equal(testedAlready({ git: repo({ trees: {} }), runs: () => 1 }), false)
})

test('the lookup asks only for this workflow\'s successful pull_request runs of the head', () => {
  const a = runsArgs('o/r', 'abc')
  const flag = (name) => a[a.indexOf(name) + 1]
  assert.equal(a[0], 'run')
  assert.equal(flag('-R'), 'o/r')
  assert.equal(flag('--workflow'), 'fork-deploy.yml')
  assert.equal(flag('--event'), 'pull_request')
  assert.equal(flag('--commit'), 'abc')
  assert.equal(flag('--status'), 'success')
})

test('gh\'s empty or garbled answer counts as no run', () => {
  assert.equal(countOf('2\n'), 2)
  for (const out of ['', '\n', 'null', '-1', '1.5', 'error: HTTP 502']) assert.equal(countOf(out), 0, JSON.stringify(out))
})

test('a stale head tests even with the merged tree, as after a revert on main (PR 221 review)', () => {
  let asked
  assert.equal(testedAlready({ git: repo(), behind: (base, head) => { asked = [base, head]; return 2 }, runs: () => 1 }), false)
  assert.deepEqual(asked, ['main', 'pr'])
})

test('a failed or unreadable compare tests', () => {
  assert.equal(testedAlready({ git: repo(), behind: () => { throw new Error('HTTP 502') }, runs: () => 1 }), false)
  assert.equal(testedAlready({ git: repo(), behind: () => -1, runs: () => 1 }), false)
})

test('the compare asks how far the head is behind main before the merge', () => {
  assert.deepEqual(behindArgs('o/r', 'main', 'pr'), ['api', 'repos/o/r/compare/main...pr', '--jq', '.behind_by'])
  assert.equal(behindOf('0\n'), 0)
  for (const out of ['', 'null', 'error']) assert.equal(behindOf(out), -1, JSON.stringify(out))
})

test('no first parent to compare with tests', () => {
  assert.equal(testedAlready({ git: repo({ base: '' }), runs: () => 1 }), false)
})

// End to end (PR 221 review): the workflow's own "Tested already?" step, run with bash in a
// depth-2 clone of a real merge, with a stub gh answering the compare and the run list.
const STEP = (() => {
  const yml = readFileSync(fileURLToPath(new URL('../.github/workflows/fork-deploy.yml', import.meta.url)), 'utf8')
  const block = yml.slice(yml.indexOf('- name: Tested already?'))
  const lines = block.slice(block.indexOf('run: |') + 'run: |'.length + 1).split('\n')
  const body = []
  for (const line of lines) { if (!line.startsWith('          ')) break; body.push(line.slice(10)) }
  return body.join('\n')
})()
const HELPER = readFileSync(fileURLToPath(new URL('./fork-deploy-tested.mjs', import.meta.url)), 'utf8')

function fixture(dir, { helperOnMain = true, prHelper } = {}) {
  // The fixture's git ignores the machine's settings: no signing, hooks or global config (PR 221 review).
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }
  const sh = (cwd, ...args) => execFileSync('git', ['-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', env }).trim()
  const origin = join(dir, 'origin')
  mkdirSync(join(origin, 'scripts'), { recursive: true })
  sh(origin, 'init', '-q', '-b', 'main')
  writeFileSync(join(origin, 'a'), '1')
  if (helperOnMain) writeFileSync(join(origin, 'scripts', 'fork-deploy-tested.mjs'), HELPER)
  sh(origin, 'add', '.'); sh(origin, 'commit', '-qm', 'base')
  const before = sh(origin, 'rev-parse', 'HEAD')
  sh(origin, 'checkout', '-qb', 'pr')
  writeFileSync(join(origin, 'b'), '2')
  if (prHelper) writeFileSync(join(origin, 'scripts', 'fork-deploy-tested.mjs'), prHelper)
  sh(origin, 'add', '.'); sh(origin, 'commit', '-qm', 'pr')
  sh(origin, 'checkout', '-q', 'main'); sh(origin, 'merge', '-q', '--no-ff', '-m', 'merge', 'pr')
  const clone = join(dir, 'clone')
  sh(dir, 'clone', '-q', '--depth', '2', `file://${origin}`, clone)
  return { clone, before }
}

function step(dir, clone, { before, behind = 0, runs = 1, code = 0, hang = false }) {
  const bin = join(dir, 'bin'), tmp = join(dir, 'tmp'), out = join(dir, `out-${Math.random()}`)
  mkdirSync(bin, { recursive: true }); mkdirSync(tmp, { recursive: true }); writeFileSync(out, '')
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\n${hang ? 'sleep 20\n' : ''}[ ${code} -ne 0 ] && exit ${code}\ncase "$1" in api) echo ${behind};; *) echo ${runs};; esac\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  execFileSync('bash', ['-e', '-c', STEP], { cwd: clone, stdio: 'ignore', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, REPO: 'o/r', BEFORE: before, RUNNER_TEMP: tmp, GITHUB_OUTPUT: out, GH_LOOKUP_TIMEOUT_MS: '500' } })
  return readFileSync(out, 'utf8')
}

function inTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'fork-deploy-tested-'))
  try { fn(dir) } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('the step skips an up-to-date merge with a passed run, and tests a stale head, no run, a failing or stalled gh', () => inTemp((dir) => {
  const { clone, before } = fixture(dir)
  assert.equal(step(dir, clone, { before }), 'skip=true\n')
  assert.equal(step(dir, clone, { before, behind: 3 }), 'skip=false\n')
  assert.equal(step(dir, clone, { before, runs: 0 }), 'skip=false\n')
  assert.equal(step(dir, clone, { before, code: 1 }), 'skip=false\n')
  const started = Date.now()
  assert.equal(step(dir, clone, { before, hang: true }), 'skip=false\n')
  assert.ok(Date.now() - started < 10_000, 'the lookup timed out')
}))

test('the step uses main\'s helper, not one the pull request changed', () => inTemp((dir) => {
  const { clone, before } = fixture(dir, { prHelper: "process.stdout.write('skip=true\\n')\n" })
  assert.equal(step(dir, clone, { before, behind: 3 }), 'skip=false\n')
  assert.equal(step(dir, clone, { before }), 'skip=true\n')
}))

test('the step tests when main has no helper yet, or main\'s old tip is not the first parent', () => inTemp((dir) => {
  const { clone, before } = fixture(dir, { helperOnMain: false })
  assert.equal(step(dir, clone, { before }), 'skip=false\n')
  assert.equal(step(dir, clone, { before: '' }), 'skip=false\n')
}))

test('the step tests when before is not the merge\'s first parent', () => inTemp((dir) => {
  const { clone } = fixture(dir)
  assert.equal(step(dir, clone, { before: '0'.repeat(40) }), 'skip=false\n')
}))

test('an octopus merge, or a first parent that was not main before the push, tests (PR 221 review)', () => {
  assert.equal(testedAlready({ git: repo({ third: 'other' }), runs: () => 1 }), false)
  assert.equal(testedAlready({ git: repo(), before: 'elsewhere', runs: () => 1 }), false)
  assert.equal(testedAlready({ git: repo(), before: '', runs: () => 1 }), false)
})

test('the step never loads the helper from a commit other than the merge\'s first parent', () => inTemp((dir) => {
  const { clone } = fixture(dir, { prHelper: "process.stdout.write('skip=true\\n')\n" })
  const prHead = execFileSync('git', ['rev-parse', 'HEAD^2'], { cwd: clone, encoding: 'utf8' }).trim()
  assert.equal(step(dir, clone, { before: prHead }), 'skip=false\n')
}))
