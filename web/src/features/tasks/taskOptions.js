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

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

// Accepts the API's "2026-12-02T00:00:00" and a date input's "2026-12-02", both as local dates.
// Returns null for anything that isn't a real date, such as "2026-02-30" or a five-digit year.
export function parseDate(value) {
  if (typeof value !== 'string' || !value) return null

  const dateOnly = DATE_ONLY.exec(value)
  if (dateOnly) {
    const [year, month, day] = dateOnly.slice(1).map(Number)
    const date = new Date(2000, 0, 1)
    // setFullYear keeps years below 100 as written; new Date(50, 0, 1) would mean 1950.
    date.setFullYear(year, month - 1, day)
    const matches =
      date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    return year >= 1 && matches ? date : null
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value) {
  const date = parseDate(value)
  return date ? dateFormat.format(date) : null
}

// A due date is a calendar day. Only its date part is read, as the edit form does, so a value with a
// time or an offset shows the same day in every time zone.
export function parseDueDate(value) {
  return parseDate(value?.slice(0, 10))
}

export function formatDueDate(value) {
  return formatDate(value?.slice(0, 10))
}

export function isOverdue(task) {
  const due = parseDueDate(task.dueDate)
  if (!due || task.status === 'Completed') return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return due < today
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
