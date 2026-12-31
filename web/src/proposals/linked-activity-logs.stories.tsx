import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Field, Select } from '../ui'

function Preview({ sheet }: { sheet: boolean }) {
  return (
    <div className="max-w-md space-y-4 bg-surface p-4">
      <h2 className="text-body font-semibold">{sheet ? 'Review linked logs' : 'Cake'}</h2>
      <p>{sheet ? 'Sugar · 4 g per 50 g of cake' : 'Sugar · 1 occasion per cake log'}</p>
      <Field label={sheet ? 'Dec 15 · 150 g → 12 g' : 'Dec 15 · 150 g → 1 occasion'}>
        <Select><option>{sheet ? 'Match 10 g · Lunch' : 'Match 1 occasion · Lunch'}</option><option>Add separately</option></Select>
      </Field>
      <Field label={sheet ? 'Dec 14 · 50 g → 4 g · Earlier total' : 'Dec 14 · 50 g → 1 occasion · Earlier total'}>
        <Select><option>Add separately</option><option>Skip</option></Select>
      </Field>
      <p>{sheet ? 'Sugar: 10 g → 14 g' : 'Sugar: 1 occasion → 2 occasions'}</p>
      <Button variant="primary">Save link</Button>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/linked-activity-logs', tags: ['no-visual', '!autodocs'] }
export default meta
export const A: StoryObj = { name: 'A: Inline matching', render: () => <Preview sheet={false} /> }
export const B: StoryObj = { name: 'B: Review sheet', render: () => <Preview sheet /> }
