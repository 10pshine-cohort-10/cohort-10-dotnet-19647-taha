import apiClient from '../../api/client.js'

export async function getTaskStats({ signal } = {}) {
  const { data } = await apiClient.get('/dashboard/stats', { signal })
  return data
}
