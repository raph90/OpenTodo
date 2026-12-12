import { t } from '../../lib/i18n'
import type { Goal } from '../../lib/types'

export function goalDates(goal: Goal): string {
  return goal.target_date ? `${goal.start_date ?? '–'} → ${goal.target_date}` : t('Ongoing')
}
