import apiClient from '../../api/client.js'

const UNEXPECTED_RESPONSE_MESSAGE = 'The server sent an unexpected response. Try again.'

function isString(value) {
  return typeof value === 'string'
}

// UserProfileDto and UserSummaryDto: { id, email, fullName, roles, createdAt }.
function isUser(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    isString(value.id) &&
    isString(value.email) &&
    isString(value.fullName) &&
    Array.isArray(value.roles) &&
    value.roles.every(isString) &&
    isString(value.createdAt)
  )
}

function unexpectedResponse() {
  return new Error(UNEXPECTED_RESPONSE_MESSAGE)
}

// The signed-in user's profile.
export async function getProfile({ signal } = {}) {
  const { data } = await apiClient.get('/users/me', { signal })
  if (!isUser(data)) throw unexpectedResponse()
  return data
}

// Admin only. Deleted (soft-deleted) users are not included.
export async function getUsers({ signal } = {}) {
  const { data } = await apiClient.get('/users', { signal })
  if (!Array.isArray(data) || !data.every(isUser)) throw unexpectedResponse()
  return data
}

// Admin only. The API refuses to delete your own account.
export async function deleteUser(id) {
  await apiClient.delete(`/users/${id}`)
}
