// Settings › Appearance › Sidebar › Tab bar (fork: tab-bar-choice): the phone tab bar's three
// destinations, on this device only. Choosing one another tab holds swaps the two.
import { t } from '../lib/i18n'
import { setTabChoice, TAB_CHOICES, type TabChoice } from '../lib/tabBar'
import { Select, SettingRow, SettingsSection } from '../ui'
import { tabLabel, useTabAvailable, useTabBarTabs } from './tabBarTabs'

export function TabBarSection() {
  const tabs = useTabBarTabs()
  const available = useTabAvailable()
  const choices = TAB_CHOICES.filter(available)
  const pick = (slot: number, id: TabChoice) => {
    const next = [...tabs]
    const other = next.indexOf(id)
    if (other >= 0) next[other] = next[slot]
    next[slot] = id
    setTabChoice(next)
  }
  return (
    <SettingsSection title={t('Tab bar')} description={t('The three destinations at the bottom of a phone screen. This device only.')} testId="tab-bar-choice">
      {tabs.map((id, slot) => (
        <SettingRow key={slot} id={`tab-bar-${slot + 1}`} htmlFor={`tab-bar-${slot + 1}-select`} label={t('Tab {n}', { n: slot + 1 })}
          control={
            <Select id={`tab-bar-${slot + 1}-select`} value={id} data-tab-choice={slot} onChange={(e) => pick(slot, e.target.value as TabChoice)}>
              {choices.map((c) => <option key={c} value={c}>{tabLabel(c)}</option>)}
            </Select>
          } />
      ))}
    </SettingsSection>
  )
}
