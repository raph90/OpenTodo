// The deploy's skip decision (fork/CHANGES.md "Deploy reuses PR tests"), with Git and Actions mocked.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countOf, runsArgs, testedAlready } from './fork-deploy-tested.mjs'

const repo = ({ head = 'pr', trees = { 'HEAD^{tree}': 't1', 'pr^{tree}': 't1' } } = {}) => (args) => {
  if (args[0] === 'rev-parse' && args.includes('HEAD^2')) return head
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
