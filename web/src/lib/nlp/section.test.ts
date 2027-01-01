// The `/name` section token (OpenSpec change quick-add-section). The shared vectors
// pin what a line sets in both parsers; these pin what only the web needs: why a token
// stays text, the suggestions and the task input.
import { describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { matchSection, sectionQuery, type SectionRef } from './attributes'
import { sectionSuggestions, sectionToken, tokenAtCaret } from './suggest'
import { toTaskInput } from './quickadd'

const sections: SectionRef[] = [
  { id: 's-rev', name: 'Reviews', project_id: 'p-work' },
  { id: 's-read', name: 'Reading', project_id: 'p-work' },
  { id: 's-admin', name: 'Admin', project_id: 'p-work' },
  { id: 's-garden', name: 'Garden', project_id: 'p-home' },
  { id: 's-qa', name: 'Q & A', project_id: 'p-home' },
]
const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  today: '2026-10-09', now: '10:00', languages: ['en'],
  projects: [{ id: 'p-work', name: 'Work' }, { id: 'p-home', name: 'Home' }, { id: 'p-docs', name: 'Docs', parent_id: 'p-home' }], sections, ...over,
})
const input = (r: ReturnType<typeof parse>) => toTaskInput(r, { labels: [], createLabel: async () => '' })

describe('the / token', () => {
  it('reads a name starting with a letter; a digit, a lone / or one inside a word is text', () => {
    expect(sectionQuery('/Reviews,')).toBe('reviews')
    expect(sectionQuery('/2')).toBeNull()
    expect(sectionQuery('/')).toBeNull()
    expect(sectionQuery('and/or')).toBeNull()
  })

  it('resolves among the target project only: exact first, then one prefix', () => {
    expect(matchSection('rev', 'p-work', sections)).toMatchObject({ section: { id: 's-rev' } })
    expect(matchSection('re', 'p-work', sections)).toEqual({ reason: 'ambiguous', count: 2 })
    expect(matchSection('garden', 'p-work', sections)).toEqual({ reason: 'none' })
    expect(matchSection('garden', null, sections)).toBeNull()
    // A project without sections reads every / token as text.
    expect(matchSection('garden', 'p-docs', sections)).toBeNull()
  })

  it('sets the section of the field\'s project, with a chip, and hands it to the task', async () => {
    const r = parse('Read the spec tomorrow /rev', ctx({ projectId: 'p-work' }))
    expect(r.title).toBe('Read the spec')
    expect(r.chips).toContainEqual(expect.objectContaining({ kind: 'section', value: sections[0] }))
    expect(await input(r)).toMatchObject({ title: 'Read the spec', section_id: 's-rev' })
  })

  it('follows the line\'s #project, before or after it', () => {
    for (const line of ['#home Rake leaves /garden', '/garden #home Rake leaves']) {
      const r = parse(line, ctx())
      expect(r).toMatchObject({ title: 'Rake leaves', projectId: 'p-home', sectionId: 's-garden' })
    }
  })

  it('leaves text alone: other slashes, no project, a project without sections', () => {
    const r = parse('Decide and/or plan 30m/2h /2 #Home/Docs', ctx({ projectId: 'p-work' }))
    expect(r).toMatchObject({ title: 'Decide and/or plan /2', projectId: 'p-docs', sectionId: null, unmatched: [] })
    const inbox = parse('Buy milk /groceries', ctx())
    expect(inbox).toMatchObject({ title: 'Buy milk /groceries', sectionId: null, unmatched: [] })
  })

  it('keeps a token naming none or several in the title, explained', () => {
    const r = parse('Slides /re', ctx({ projectId: 'p-work' }))
    expect(r).toMatchObject({ title: 'Slides /re', sectionId: null, unmatched: [expect.objectContaining({ reason: 'ambiguous', count: 2, of: 'section' })] })
    expect(parse('Slides /zz', ctx({ projectId: 'p-work' })).unmatched).toEqual([expect.objectContaining({ reason: 'none', of: 'section' })])
  })

  it('takes the first section named; another / token stays text', () => {
    expect(parse('Plan /admin /reviews', ctx({ projectId: 'p-work' }))).toMatchObject({ title: 'Plan /reviews', sectionId: 's-admin' })
  })

  it('a name with other characters is named by its spelling without spaces', () => {
    expect(parse('Ask /Q&A #home', ctx())).toMatchObject({ title: 'Ask', sectionId: 's-qa' })
  })
})

describe('/ suggestions', () => {
  it('opens only while the field offers sections', () => {
    expect(tokenAtCaret('Slides /r', 9, { sections: true })).toMatchObject({ kind: 'section', query: 'r' })
    expect(tokenAtCaret('Slides /r', 9)).toBeNull()
    expect(tokenAtCaret('and/or', 6, { sections: true })).toBeNull()
  })

  it('lists the target project\'s sections with a token that names exactly each', () => {
    const work = sections.filter((s) => s.project_id === 'p-work')
    expect(sectionSuggestions('r', work).map((s) => s.token)).toEqual(['/Reading', '/Reviews'])
    expect(sectionToken(sections[4], sections)).toBe('/Q&A')
    // Two sections one token cannot tell apart are left out.
    const twins: SectionRef[] = [{ id: 'a', name: 'To do', project_id: 'p' }, { id: 'b', name: 'Todo', project_id: 'p' }]
    expect(sectionSuggestions('', twins)).toEqual([])
  })
})
