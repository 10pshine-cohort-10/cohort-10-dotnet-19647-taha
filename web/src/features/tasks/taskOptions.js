// Values match the API's enum names (JsonStringEnumConverter).
export const TASK_STATUSES = [
  { value: 'Pending', label: 'Pending', tone: 'neutral' },
  { value: 'InProgress', label: 'In progress', tone: 'brass' },
  { value: 'Completed', label: 'Completed', tone: 'green' },
]

export const PRIORITIES = [
  { value: 'High', label: 'High' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Low', label: 'Low' },
]

export function statusOption(value) {
  return TASK_STATUSES.find((status) => status.value === value) ?? TASK_STATUSES[0]
}

export function priorityLabel(value) {
  return PRIORITIES.find((priority) => priority.value === value)?.label ?? value
}

export function assigneeLabel(task) {
  if (task.assignedToName) return task.assignedToName
  return task.assignedToId ? 'Deleted user' : 'Unassigned'
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function formatDate(value) {
  return value ? dateFormat.format(new Date(value)) : null
}

export function isOverdue(task) {
  if (!task.dueDate || task.status === 'Completed') return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return new Date(task.dueDate) < today
}
