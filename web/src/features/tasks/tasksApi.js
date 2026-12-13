import apiClient from '../../api/client.js'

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
  return data
}

export async function getCategories({ signal } = {}) {
  const { data } = await apiClient.get('/categories', { signal })
  return data
}

// Only admins can list users (GET /api/users), so only they get assignee choices.
export async function getAssignees({ signal } = {}) {
  const { data } = await apiClient.get('/users', { signal })
  return data.map(({ id, fullName }) => ({ id, fullName }))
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
  return data
}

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
