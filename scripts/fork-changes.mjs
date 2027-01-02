#!/usr/bin/env node
// The fork's changes from upstream, one file per change in fork/changes/ (fork/CHANGES.md).
// One file each, so two pull requests adding a change never conflict.
//
//   node scripts/fork-changes.mjs          check every file (make fork-changes-check)
//   node scripts/fork-changes.mjs --table  print them all as one Markdown table
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = join(import.meta.dirname, '..', 'fork', 'changes')

/** A change file: `# Name`, then **What differs:**, an optional **Why:** and **Upstream:**. */
export function parseChange(text) {
  const name = /^# (.+)$/m.exec(text)?.[1]?.trim()
  const field = (label) => new RegExp(`^\\*\\*${label}:\\*\\* (.+)$`, 'm').exec(text)?.[1]?.trim() ?? ''
  return { name, what: field('What differs'), why: field('Why'), upstream: field('Upstream') }
}

export function problems(file, c) {
  const out = []
  if (!/^[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(file)) out.push('name it in lower-case-with-hyphens.md')
  if (!c.name) out.push('starts with "# <the change>"')
  if (!c.what) out.push('needs a "**What differs:** …" line')
  if (!c.upstream) out.push('needs an "**Upstream:** …" line (Fork only, an issue or a pull request)')
  return out
}

function load() {
  return readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()
    .map((file) => ({ file, ...parseChange(readFileSync(join(dir, file), 'utf8')) }))
}

// The entry-point check every script uses: import.meta.main is Node 22.18+ only (PR 219 review).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const changes = load()
  if (process.argv.includes('--table')) {
    const cell = (s) => s.replaceAll('|', '\\|').replaceAll('](../../', '](../')
    console.log('| Change | What differs | Why | Upstream |\n| --- | --- | --- | --- |')
    for (const c of changes) console.log(`| ${[c.name, c.what, c.why, c.upstream].map(cell).join(' | ')} |`)
  } else {
    const bad = changes.flatMap((c) => problems(c.file, c).map((p) => `fork/changes/${c.file}: ${p}`))
    if (bad.length) {
      console.error(bad.join('\n'))
      process.exit(1)
    }
    console.log(`fork changes: ${changes.length} ok`)
  }
}
