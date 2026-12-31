import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../ui'
import { t } from '../lib/i18n'

const meta: Meta = { title: 'Proposals/view-action-cards', tags: ['no-visual'] }
export default meta

function Options({ rows }: { rows: boolean }) {
  return <div className="space-y-6 p-4">
    {['Morning', 'Today', 'Dashboard'].map((name, i) => <section key={name}>
      <h2 className="mb-2 text-body font-semibold">{name}</h2>
      <div className="mb-2 flex flex-wrap gap-2">
        <Button>{t('Add card')}</Button><Button>{t('Arrange')}</Button>
      </div>
      <div className={rows ? 'space-y-1' : 'grid grid-cols-2 gap-2 md:grid-cols-3'}>
        {['Walk', 'Cycle', 'Stretch', 'Swim', 'Climb', 'Dance', 'Run', 'Row', 'Record training'].map((label, index) =>
          <div key={label} className="flex flex-wrap items-center gap-2 rounded-card border border-default p-2">
            <span className="flex-1">{label}</span>
            <Button>{index === 8 ? t('Check in') : t('Log activity')}</Button>
            {index === 8 && <span>2026-12-31</span>}
          </div>)}
      </div>
      {i === 1 && <p className="mt-2">□ Repair bicycle</p>}
      {i === 2 && <div className="mt-2 grid grid-cols-2 gap-2">{['Training · 72', 'Today · 3', 'Upcoming · 5', 'Work · 2', 'Home · 4', 'Later · 7'].map((label) => <div key={label} className="rounded-card border border-default p-4">{label}</div>)}</div>}
    </section>)}
  </div>
}

export const WrappingCards: StoryObj = { render: () => <Options rows={false} /> }
export const CompactRows: StoryObj = { render: () => <Options rows /> }
