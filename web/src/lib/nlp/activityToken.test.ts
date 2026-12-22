// `&name` schedules an activity (fork: plan-activities): a name no member of the target answers
// to may name an activity; the task then logs it when completed. A member always comes first.
import { describe, expect, it } from 'vitest'
import { matchActivityRef, type ActivityRef, type MemberRef } from './attributes'
import { parse, type ParseContext } from './parse'
import { toTaskInput } from './quickadd'

const activities: ActivityRef[] = [{ id: 'a-run', name: 'Morning run' }, { id: 'a-read', name: 'Reading' }, { id: 'a-row', name: 'Rowing' }]
const members: MemberRef[] = [{ projectId: 'p-flat', id: 'u-rea', name: 'Rea Smith' }]
const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  today: '2026-10-09', now: '10:00', languages: ['en'], projects: [{ id: 'p-flat', name: 'Flat' }], members, activities, ...over,
})

describe('the & token and activities', () => {
  it('matches a whole name, a first word or one prefix', () => {
    expect(matchActivityRef('morningrun', activities)?.id).toBe('a-run')
    expect(matchActivityRef('morning', activities)?.id).toBe('a-run')
    expect(matchActivityRef('read', activities)?.id).toBe('a-read')
    expect(matchActivityRef('r', activities)).toBeNull()
    expect(matchActivityRef('swim', activities)).toBeNull()
  })

  it('a name several members answer to stays ambiguous, not an activity', () => {
    const team: MemberRef[] = [{ projectId: 'p-flat', id: 'u-sam', name: 'Sam Lee' }, { projectId: 'p-flat', id: 'u-samira', name: 'Samira Haddad' }]
    const r = parse('Book the boat #Flat &sa', ctx({ members: team, activities: [{ id: 'a-sail', name: 'Sailing' }] }))
    expect(r.activityId).toBeNull()
    expect(r.unmatched.map((u) => u.reason)).toEqual(['ambiguous'])
  })

  it('sets the activity, out of the title, like + sets the estimate', async () => {
    const r = parse('Run by the river &morning +45m tomorrow', ctx())
    expect(r.title).toBe('Run by the river')
    expect(r.activityId).toBe('a-run')
    expect(r.chips.map((c) => c.kind)).toEqual(['activity', 'estimate', 'due'])
    expect(await toTaskInput(r, { labels: [], createLabel: async () => '' })).toEqual({ title: 'Run by the river', activity_id: 'a-run', estimate_minutes: 45, due: { date: '2026-10-10' } })
  })

  it('a member of the target comes first; with no activity the token stays text', () => {
    const shared = parse('Clean &rea', ctx({ projectId: 'p-flat' }))
    expect(shared.assigneeId).toBe('u-rea')
    expect(shared.activityId).toBeNull()
    expect(parse('Clean &reading', ctx({ projectId: 'p-flat' })).activityId).toBe('a-read')
    expect(parse('Swim &swim', ctx()).title).toBe('Swim &swim')
  })
})
