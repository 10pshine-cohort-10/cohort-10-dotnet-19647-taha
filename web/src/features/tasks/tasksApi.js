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
