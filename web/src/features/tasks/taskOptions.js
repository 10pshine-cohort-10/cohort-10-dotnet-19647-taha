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

// Accepts the API's "2026-12-02T00:00:00" and a date input's "2026-12-02", both as local dates.
export function formatDate(value) {
  if (!value) return null
  return dateFormat.format(new Date(value.length === 10 ? `${value}T00:00:00` : value))
}

export function isOverdue(task) {
  if (!task.dueDate || task.status === 'Completed') return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return new Date(task.dueDate) < today
}

export const emptyTask = {
  title: '',
  description: '',
  status: 'Pending',
  priority: 'Medium',
  categoryId: '',
  assignedToId: '',
  dueDate: '',
}
