export const NETWORK_ERROR_MESSAGE =
  'Could not reach the server. Check your connection and try again.'
export const FIELD_ERRORS_MESSAGE = 'Check the highlighted fields.'
const DEFAULT_FALLBACK = 'Something went wrong. Try again.'
export const UNEXPECTED_RESPONSE_MESSAGE = 'The server sent an unexpected response. Try again.'

// For a response that arrived but doesn't have the expected shape (for example null).
export function unexpectedResponseError() {
  return new Error(UNEXPECTED_RESPONSE_MESSAGE)
}

function toCamelCase(key) {
  return key ? key.charAt(0).toLowerCase() + key.slice(1) : key
}

function toMessages(value) {
  const list = Array.isArray(value) ? value : [value]
  return list.filter((message) => typeof message === 'string' && message.trim())
}

export function parseApiError(error, knownFields = [], fallback = DEFAULT_FALLBACK) {
  if (!error?.response) {
    // Only a request that was sent and got no answer is a network problem.
    const message = error?.isAxiosError ? NETWORK_ERROR_MESSAGE : error?.message || fallback
    return { message, fieldErrors: {} }
  }

  const problem = error.response.data
  const fieldErrors = {}
  const formMessages = []

  if (
    problem &&
    typeof problem === 'object' &&
    problem.errors &&
    typeof problem.errors === 'object'
  ) {
    for (const [key, value] of Object.entries(problem.errors)) {
      const messages = toMessages(value)
      if (messages.length === 0) continue

      const field = toCamelCase(key)
      if (knownFields.includes(field)) {
        fieldErrors[field] = fieldErrors[field] ?? messages[0]
      } else {
        formMessages.push(...messages)
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    formMessages.push(FIELD_ERRORS_MESSAGE)
  }

  const message =
    formMessages.length > 0
      ? formMessages.join(' ')
      : (problem?.detail ?? problem?.title ?? fallback)

  return { message, fieldErrors }
}
