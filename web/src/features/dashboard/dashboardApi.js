import apiClient from '../../api/client.js'
import { unexpectedResponseError } from '../../api/errors.js'

const COUNT_KEYS = ['pending', 'inProgress', 'completed', 'total']

function isCount(value) {
  return Number.isInteger(value) && value >= 0
}

// Resolves to { pending, inProgress, completed, total }; zero counts are valid.
export async function getTaskStats({ signal } = {}) {
  const { data } = await apiClient.get('/dashboard/stats', { signal })
  if (data === null || typeof data !== 'object' || !COUNT_KEYS.every((key) => isCount(data[key]))) {
    throw unexpectedResponseError()
  }
  return data
}
