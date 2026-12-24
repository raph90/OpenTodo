import { useState } from 'react'
import { t } from '../lib/i18n'
import { useTaskTemplates, useProjectsOfEveryWorkspace } from '../lib/localData'
import { createFromTemplate, deleteTaskTemplate, readTree } from '../lib/taskTemplates'
import type { TaskTemplate } from '../lib/types'
import { TemplateEditor } from './TemplateEditor'
import { Button, Dialog, Icon, IconButton } from '../ui'
import { act } from './actionError'
import { showBulkToast } from './bulk/toastStore'

function TemplateRow({ item, projects, close, edit }: { edit: () => void; item: TaskTemplate; projects: Map<string, string>; close: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  let steps: ReturnType<typeof readTree>['steps']
  try { steps = readTree(item.tree).steps } catch { steps = [] }
  const task = steps[0]?.task
  const facts = [task?.project_id ? projects.get(task.project_id) : t('Inbox'), task?.estimate_minutes && t('{n} min', { n: task.estimate_minutes })].filter(Boolean)
  const use = async () => {
    setBusy(true)
    try {
      await createFromTemplate(item.id)
      close()
      showBulkToast(t('Task created'), null)
    } finally { setBusy(false) }
  }
  return <li className="border-b border-soft py-2">
    <div className="flex items-center gap-3">
      <Icon name="copy" size="sm" />
      <button type="button" className="min-h-12 min-w-0 flex-1 text-start" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <span className="block truncate font-medium">{item.name}</span>
        <span className="block truncate text-meta text-muted">{task ? facts.join(' · ') : t('Unavailable')}</span>
      </button>
      {task && <IconButton icon="pencil" size="sm" label={t('Edit {title}', { title: item.name })} className="touch-target" onClick={edit} />}
      <Button size="sm" variant="secondary" disabled={!task || busy} onClick={() => act(use())}>{t('Use')}</Button>
    </div>
    {expanded && <div className="ms-7 text-meta">
      {task?.description && <p className="whitespace-pre-wrap">{task.description}</p>}
      <ul>{steps.slice(1).map((step, i) => <li key={i} className="py-1">{step.task.title}</li>)}</ul>
      <button type="button" className="min-h-11 text-danger" onClick={() => confirm ? act(deleteTaskTemplate(item.id)) : setConfirm(true)}>
        {confirm ? t('Confirm deletion') : t('Delete template')}
      </button>
      {confirm && <button type="button" className="ms-4 min-h-11" onClick={() => setConfirm(false)}>{t('Cancel')}</button>}
    </div>}
  </li>
}

export default function TaskTemplates({ onClose }: { onClose: () => void }) {
  const [editing, setEditing] = useState<TaskTemplate | null>(null)
  const items = useTaskTemplates()
  const projects = new Map(useProjectsOfEveryWorkspace().map(p => [p.id, p.name]))
  if (editing) return <TemplateEditor item={editing} close={() => setEditing(null)} />
  return <Dialog title={t('Templates')} onClose={onClose} size="sm" placement="sheet">
    {items?.length === 0 && <p className="py-4 text-muted">{t('Choose Save as template from a task’s menu.')}</p>}
    <ul>{items?.map(item => <TemplateRow key={item.id} item={item} projects={projects} close={onClose} edit={() => setEditing(item)} />)}</ul>
  </Dialog>
}
