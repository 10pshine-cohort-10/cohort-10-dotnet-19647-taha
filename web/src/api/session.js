import { clearToken, getToken as getStoredToken, setToken } from './tokenStore.js'

const SESSION_KEY = 'session'

let cachedSession = readStoredSession()

function readStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function isExpired(expiresAt) {
  const expiresAtMs = Date.parse(expiresAt)
  return Number.isNaN(expiresAtMs) || expiresAtMs <= Date.now()
}

export function clearSession() {
  cachedSession = null
  clearToken()
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // storage unavailable; nothing to clear
  }
}

export function readSession() {
  if (!cachedSession || !getStoredToken() || isExpired(cachedSession.expiresAt)) {
    if (cachedSession || getStoredToken()) clearSession()
    return null
  }
  return cachedSession
}

export function getToken() {
  return readSession() ? getStoredToken() : null
}

export function saveSession(response) {
  if (!response?.token || !response.expiresAt) {
    throw new Error('The login response did not include a token.')
  }

  const session = {
    user: {
      id: response.userId,
      email: response.email,
      fullName: response.fullName,
      roles: Array.isArray(response.roles) ? response.roles : [],
    },
    expiresAt: response.expiresAt,
  }

  cachedSession = session
  setToken(response.token)
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // storage unavailable (private mode); session stays in memory
  }
  return session
}
