import apiClient from '../../api/client.js'
import { unexpectedResponseError } from '../../api/errors.js'
import { PRIORITIES, TASK_STATUSES, parseDate } from './taskOptions.js'

function isString(value) {
  return typeof value === 'string'
}

// Optional fields may be null or left out, but never another type.
function isOptional(value, check) {
  return value === null || value === undefined || check(value)
}

// "2026-12-02" or "2026-12-02T...". The edit form puts the first ten characters in a date input,
// so they must be a real date on their own.
const DUE_DATE = /^\d{4}-\d{2}-\d{2}(T|$)/

function isDueDate(value) {
  return (
    isString(value) &&
    DUE_DATE.test(value) &&
    parseDate(value.slice(0, 10)) !== null &&
    parseDate(value) !== null
  )
}

function isOneOf(options, value) {
  return options.some((option) => option.value === value)
}

// Every TaskDto field the screens read.
function isTask(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    isString(value.id) &&
    isString(value.title) &&
    isOneOf(TASK_STATUSES, value.status) &&
    isOneOf(PRIORITIES, value.priority) &&
    isString(value.createdById) &&
    isString(value.createdAt) &&
    isOptional(value.description, isString) &&
    isOptional(value.dueDate, isDueDate) &&
    isOptional(value.categoryId, isString) &&
    isOptional(value.categoryName, isString) &&
    isOptional(value.assignedToId, isString) &&
    isOptional(value.assignedToName, isString) &&
    isOptional(value.updatedAt, isString)
  )
}

function isNamed(value, nameKey) {
  return (
    value !== null && typeof value === 'object' && isString(value.id) && isString(value[nameKey])
  )
}

// One bad entry fails the whole response, so a list is never shown with entries missing.
function requireList(data, isValid) {
  if (!Array.isArray(data) || !data.every(isValid)) throw unexpectedResponseError()
  return data
}

// Drops empty filters, so the API never receives status= or search=.
function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== null && value !== undefined,
    ),
  )
}

// Returns { items, page, pageSize, totalCount }. Users get their own tasks, admins get all.
export async function getTasks(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/tasks', { params: cleanParams(params), signal })
  if (
    data === null ||
    typeof data !== 'object' ||
    !Number.isInteger(data.totalCount) ||
    data.totalCount < 0
  ) {
    throw unexpectedResponseError()
  }
  return { ...data, items: requireList(data.items, isTask) }
}

export async function getCategories({ signal } = {}) {
  const { data } = await apiClient.get('/categories', { signal })
  return requireList(data, (category) => isNamed(category, 'name'))
}

// Only admins can list users (GET /api/users), so only they get assignee choices.
export async function getAssignees({ signal } = {}) {
  const { data } = await apiClient.get('/users', { signal })
  return requireList(data, (user) => isNamed(user, 'fullName')).map(({ id, fullName }) => ({
    id,
    fullName,
  }))
}

// Form values to SaveTaskRequest. Empty strings become null, and an empty assignee keeps the
// current one on update (and means the current user on create).
export function toRequest(values) {
  return {
    title: values.title.trim(),
    description: values.description.trim() || null,
    status: values.status,
    priority: values.priority,
    dueDate: values.dueDate || null,
    categoryId: values.categoryId || null,
    assignedToId: values.assignedToId || null,
  }
}

// TaskDto to form values. A date input wants "2026-12-02", not "2026-12-02T00:00:00".
export function toFormValues(task) {
  return {
    title: task.title ?? '',
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    categoryId: task.categoryId ?? '',
    assignedToId: task.assignedToId ?? '',
    dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '',
  }
}

export async function getTask(id, { signal } = {}) {
  const { data } = await apiClient.get(`/tasks/${id}`, { signal })
  if (!isTask(data)) throw unexpectedResponseError()
  return data
}

// The task is already saved when this resolves, so callers must not treat an odd body as a failure.
export async function createTask(values) {
  const { data } = await apiClient.post('/tasks', toRequest(values))
  return data
}

export async function updateTask(id, values) {
  const { data } = await apiClient.put(`/tasks/${id}`, toRequest(values))
  return data
}

export async function deleteTask(id) {
  await apiClient.delete(`/tasks/${id}`)
}
