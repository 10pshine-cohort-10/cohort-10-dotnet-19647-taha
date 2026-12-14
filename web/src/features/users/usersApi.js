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
