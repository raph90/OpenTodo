import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseChange, problems } from './fork-changes.mjs'

test('a change file reads its name and fields', () => {
  const c = parseChange('# Task templates\n\n**What differs:** Save a task.\n\n**Why:** Repeat it.\n\n**Upstream:** Fork only\n')
  assert.deepEqual(c, { name: 'Task templates', what: 'Save a task.', why: 'Repeat it.', upstream: 'Fork only' })
  assert.deepEqual(problems('task-templates.md', c), [])
})

test('a change without What differs or Upstream, or with a bad file name, is refused', () => {
  const c = parseChange('# Half a change\n\n**Why:** No reason.\n')
  assert.equal(problems('Half Change.md', c).length, 3)
  assert.equal(problems('x.md', parseChange('no heading')).length, 3)
})
