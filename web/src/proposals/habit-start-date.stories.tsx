import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Field, Input, Select } from '../ui'

function HabitStart({ beside }: { beside: boolean }) {
  return (
    <div className="max-w-md space-y-5 bg-surface p-4">
      <h2 className="text-body font-semibold">Edit habit</h2>
      <Field label="Title"><Input defaultValue="Read" /></Field>
      <div className={beside ? 'grid grid-cols-2 gap-3' : 'space-y-5'}>
        <Field label="How often"><Select><option>Every day</option><option>Specific days</option></Select></Field>
        <Field label="Start date"><Input type="date" defaultValue="2026-10-12" /></Field>
      </div>
      <Field label="Daily target (optional)"><Input placeholder="8" /></Field>
      <Button variant="primary">Save</Button>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/habit-start-date', tags: ['no-visual', '!autodocs'] }
export default meta
export const A: StoryObj = { name: 'A: Beside frequency', render: () => <HabitStart beside /> }
export const B: StoryObj = { name: 'B: Below frequency', render: () => <HabitStart beside={false} /> }
