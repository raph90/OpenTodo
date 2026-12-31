import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Checkbox, Combobox, Field, Input, Select } from '../ui'

const parents = ['Fitness', 'Train for a 10K']

function ParentOptions({ compact }: { compact: boolean }) {
  const [selected, setSelected] = useState(parents[0])
  return (
    <div className="max-w-md space-y-4 bg-surface p-4">
      <h2 className="text-body font-semibold">Edit goal</h2>
      <Field label="Title"><Input defaultValue="Run twice a week" /></Field>
      <fieldset className="space-y-2">
        <legend className="text-meta font-medium">Parent goals</legend>
        {compact && <Select aria-label="Parent goal" value={selected} onChange={(e) => setSelected(e.target.value)}>
          {parents.map((p) => <option key={p}>{p}</option>)}
        </Select>}
        {(compact ? [selected] : parents).map((name) => (
          <div key={name} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              {!compact && <span>{name}</span>}
              <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${name}`}>Remove</Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox label={`Counts towards ${name}`} defaultChecked />
              <label className="flex items-center gap-2 text-meta">Weight
                <Input type="number" className="w-20" defaultValue={name === 'Fitness' ? 3 : 1} />
              </label>
            </div>
          </div>
        ))}
        <Combobox label="Add parent" source={['Health']} getKey={(p) => p} getLabel={(p) => p} onPick={() => {}} />
      </fieldset>
      <Button variant="primary">Save</Button>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/multi-parent-goals', tags: ['no-visual', '!autodocs'] }
export default meta
export const A: StoryObj = { name: 'A: Editable rows', render: () => <ParentOptions compact={false} /> }
export const B: StoryObj = { name: 'B: Compact picker', render: () => <ParentOptions compact /> }
