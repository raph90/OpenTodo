import type { Goal } from '../../lib/types'
import { CatalogueIcon } from '../../ui'

export function GoalTitle({ goal }: { goal: Pick<Goal, 'title' | 'icon'> }) {
  return <><CatalogueIcon name={goal.icon} className="me-2 inline-block align-text-bottom" />{goal.title}</>
}
