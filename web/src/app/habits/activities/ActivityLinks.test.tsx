// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { expect, it } from 'vitest'
import { createActivity, logActivity } from '../../../lib/activityActions'
import { db } from '../../../lib/db'
import { click, key, render, waitFor } from '../../../ui/test-utils'
import { ActivityPage } from './ActivityPage'
import { useActivitiesModel } from './useActivitiesModel'

const today = '2026-12-15'
const q = (selector: string) => document.querySelector<HTMLElement>(selector)
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!

function Page({ id }: { id: string }) {
  return <ActivityPage id={id} model={useActivitiesModel(today)} />
}

it('reviews historical logs before saving and opens the original entry from linked history', async () => {
  const cake = await createActivity({ title: 'Cake', unit: 'g', serving: 150 })
  const sugar = await createActivity({ title: 'Sugar', unit: '', serving: 1 })
  await logActivity(cake, undefined, { today })
  const page = await render(<Page id={cake} />)
  await waitFor(() => !!button('Link activity'), 'link action')
  await click(button('Link activity'))
  const picker = q('[role="combobox"]')!
  await act(async () => picker.focus())
  await key(picker, 'Enter')
  await click(button('Review logs'))
  await waitFor(() => !!button('Save link'), 'review sheet')
  expect(document.body.textContent).toContain('150 g')
  expect(await db.effects.count()).toBe(0)
  await click(button('Save link'))
  await waitFor(() => !button('Save link'), 'saved')
  await page.unmount()
  const target = await render(<Page id={sugar} />)
  await waitFor(() => !!q('[data-linked-entry]'), 'linked history')
  expect(q('[data-linked-entry]')?.textContent).toContain('Cake')
  await click(q('[data-linked-entry]')!)
  expect(document.body.textContent).toContain('Edit log for Cake')
  await target.unmount()
})
