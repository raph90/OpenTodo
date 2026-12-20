import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { SignedInput } from './SignedInput'

function Examples() {
  const [a, setA] = useState('3')
  const [b, setB] = useState('-1.5')
  return (
    <div className="flex max-w-md gap-3">
      <SignedInput aria-label="Points" value={a} onValueChange={setA} className="w-24" />
      <SignedInput aria-label="Amount per unit" value={b} onValueChange={setB} className="w-24" />
    </div>
  )
}

const meta: Meta = { title: 'UI/Signed input' }
export default meta
export const Default: StoryObj = { render: () => <Examples /> }
