import axios from 'axios'
import { clearSession, getToken } from './session.js'

function sentToken(config) {
  const header = config?.headers?.Authorization
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
})

apiClient.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Only the session that sent this request is signed out; a newer sign-in stays. Clearing
      // this tab's session signs the UI out at once (see onSignedOut), and the sign-in page then
      // returns the user here. Removing it from storage carries on in the background.
      const token = sentToken(error.config)
      if (token) clearSession(token)
    }

    const problem = error.response?.data
    error.message = problem?.detail ?? problem?.title ?? error.message
    return Promise.reject(error)
  },
)

export default apiClient
