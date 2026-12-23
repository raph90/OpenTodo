import type { NameOrder } from '../lib/categoryGroups'
import { createStoredValue } from '../lib/deviceStorage'
import { t } from '../lib/i18n'
import { useTrackerSections } from '../lib/localData'
import { MenuGroup, MenuItem, MenuSeparator } from '../ui'

type Tab = 'activities' | 'measures'
type Group = 'none' | 'category' | 'stat' | 'section'
// Nothing chosen yet: by section once the tab has one, else ungrouped (tracker-sections D3).
type Stored = Group | 'auto'

function preferences(tab: Tab) {
  // Keep the original Activities switch: '1' means Group by stat.
  const group = createStoredValue<Stored>(tab === 'activities' ? 'ot.activities.byStat' : 'ot.measures.group', {
    parse: (v) => v === 'category' || v === 'section' || v === 'none' ? v : tab === 'activities' && v === '1' ? 'stat' : 'auto',
    serialize: (v) => v === 'stat' ? '1' : v === 'auto' ? null : v,
  })
  const order = createStoredValue<NameOrder>(`ot.${tab}.order`, {
    parse: (v) => v === 'asc' || v === 'desc' ? v : 'default',
    serialize: (v) => v === 'default' ? null : v,
  })
  return { group, order }
}

export const categoryOptions = { activities: preferences('activities'), measures: preferences('measures') }

/** The tab's grouping as shown: the choice, or by section once the tab has one. */
export function useGrouping(tab: Tab): Group {
  const stored = categoryOptions[tab].group.use()
  const sections = useTrackerSections(tab)
  return stored === 'auto' ? (sections.length > 0 ? 'section' : 'none') : stored
}

export function CategoryMenu({ tab }: { tab: Tab }) {
  const { group, order } = categoryOptions[tab]
  const grouped = useGrouping(tab)
  const sorted = order.use()
  return <>
    <MenuGroup>
      <MenuItem label={t('Ungrouped')} radio checked={grouped === 'none'} onSelect={() => group.set('none')} />
      <MenuItem label={t('Group by section')} radio checked={grouped === 'section'} onSelect={() => group.set('section')} />
      <MenuItem label={t('Group by label')} radio checked={grouped === 'category'} onSelect={() => group.set('category')} />
      {tab === 'activities' && <MenuItem label={t('Group by stat')} radio checked={grouped === 'stat'} onSelect={() => group.set('stat')} />}
    </MenuGroup>
    <MenuSeparator />
    <MenuGroup label={t('Sort')}>
      <MenuItem label={t('Default')} radio checked={sorted === 'default'} onSelect={() => order.set('default')} />
      <MenuItem label={t('A–Z')} radio checked={sorted === 'asc'} onSelect={() => order.set('asc')} />
      <MenuItem label={t('Z–A')} radio checked={sorted === 'desc'} onSelect={() => order.set('desc')} />
    </MenuGroup>
  </>
}
