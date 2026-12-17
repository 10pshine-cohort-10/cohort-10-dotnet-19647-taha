import apiClient from '../../api/client.js'

export async function register({ fullName, email, password }) {
  const { data } = await apiClient.post('/auth/register', {
    email: email.trim(),
    fullName: fullName.trim(),
    password,
  })
  return data
}

export async function login({ email, password }, { signal } = {}) {
  const { data } = await apiClient.post(
    '/auth/login',
    { email: email.trim(), password },
    { signal },
  )
  return data
}
