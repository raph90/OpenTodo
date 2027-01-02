// PR 225 review: the Day part menu and the palette say why a part choice changed nothing.
import { describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { logicalToday } from '../../lib/dates'
import { createTask, mutate } from '../../lib/ops'
import { dayPartItem } from './BulkActions'
import { bulkToast } from './toastStore'

const today = logicalToday()
const habit = async () => {
  const id = await createTask({ title: 'Water', recurrence: 'every day', due: { date: today, time: '09:00' } } as never)
  await mutate('task', id, { habit: true, habit_times: ['09:00', '13:00'] })
  return (await db.tasks.get(id))!
}

describe('a refused part choice says why (the palette: registry.test)', () => {
  it('the Day part menu', async () => {
    const task = await habit()
    const [menu] = dayPartItem([task.id], { tasks: [task], memberships: [], dayParts: true } as never)
    const evening = (menu as { items: { id: string; onSelect: () => Promise<void> }[] }).items.find((i) => i.id === 'part-evening')!
    await evening.onSelect()
    expect(bulkToast()?.label).toBe('Its times set its part of the day')
  })

})
