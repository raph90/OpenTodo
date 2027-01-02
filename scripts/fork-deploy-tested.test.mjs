// The deploy's skip decision (fork/CHANGES.md "Deploy reuses PR tests"), with Git and Actions mocked.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { behindArgs, behindOf, countOf, runsArgs, testedAlready as decide } from './fork-deploy-tested.mjs'

// Up to date by default: the head lacks none of main's commits.
const testedAlready = (io) => decide({ behind: () => 0, ...io })

const repo = ({ head = 'pr', base = 'main', trees = { 'HEAD^{tree}': 't1', 'pr^{tree}': 't1' } } = {}) => (args) => {
  if (args[0] === 'rev-parse' && args.includes('HEAD^2')) return head
  if (args[0] === 'rev-parse' && args.includes('HEAD^1')) return base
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
