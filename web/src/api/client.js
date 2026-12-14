import axios from 'axios'
import { clearSession, getToken } from './session.js'

// Pages a signed-out user may stay on after a 401.
const GUEST_PATHS = ['/login', '/signup']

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
  async (error) => {
    if (error.response?.status === 401) {
      // Only the session that sent this request is signed out; a newer sign-in stays.
      // Storage is cleared before the page unloads.
      const token = sentToken(error.config)
      const signedOut = token ? await clearSession(token) : getToken() === null
      if (signedOut && !GUEST_PATHS.includes(window.location.pathname)) {
        window.location.assign('/login')
      }
    }

    const problem = error.response?.data
    error.message = problem?.detail ?? problem?.title ?? error.message
    return Promise.reject(error)
  },
)

export default apiClient
