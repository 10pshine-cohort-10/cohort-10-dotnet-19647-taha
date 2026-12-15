const SESSION_KEY = 'session'
// Older builds stored the token on its own under this key; it is removed when seen.
const LEGACY_TOKEN_KEY = 'token'

let cachedSession = loadStoredSession()

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidSession(value) {
  if (value === null || typeof value !== 'object') return false
  const { token, expiresAt, user } = value
  return (
    isNonEmptyString(token) &&
    isNonEmptyString(expiresAt) &&
    !Number.isNaN(Date.parse(expiresAt)) &&
    user !== null &&
    typeof user === 'object' &&
    isNonEmptyString(user.id) &&
    isNonEmptyString(user.email) &&
    typeof user.fullName === 'string' &&
    Array.isArray(user.roles) &&
    user.roles.every((role) => typeof role === 'string')
  )
}

function isExpired(expiresAt) {
  return Date.parse(expiresAt) <= Date.now()
}

function removeStoredSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
    localStorage.removeItem(LEGACY_TOKEN_KEY)
  } catch {
    // storage unavailable; nothing to clear
  }
}

function parseStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function loadStoredSession() {
  const stored = parseStoredSession()
  if (!isValidSession(stored)) {
    removeStoredSession()
    return null
  }
  return stored
}

function toPublicSession(session) {
  return { user: session.user, expiresAt: session.expiresAt }
}

export function clearSession() {
  cachedSession = null
  removeStoredSession()
}

export function readSession() {
  if (!cachedSession) return null
  if (isExpired(cachedSession.expiresAt)) {
    clearSession()
    return null
  }
  return toPublicSession(cachedSession)
}

export function getToken() {
  return readSession() ? cachedSession.token : null
}

// Calls listener with the current session, or null, after another tab signs in or out. Storage
// events never fire in the tab that made the change. Returns the unsubscribe function.
export function onSessionChangedElsewhere(listener) {
  function handleStorage(event) {
    // The key is null when the whole storage was cleared.
    if (event.key !== SESSION_KEY && event.key !== null) return
    cachedSession = loadStoredSession()
    listener(readSession())
  }

  window.addEventListener('storage', handleStorage)
  return () => window.removeEventListener('storage', handleStorage)
}

export function saveSession(response) {
  const session = {
    token: response?.token,
    expiresAt: response?.expiresAt,
    user: {
      id: response?.userId,
      email: response?.email,
      fullName: response?.fullName ?? '',
      roles: Array.isArray(response?.roles) ? response.roles : [],
    },
  }

  if (!isValidSession(session)) {
    throw new Error('The sign-in response was incomplete. Try again.')
  }

  cachedSession = session
  try {
    // Token and profile are written as one record so they can never come from different sign-ins.
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    localStorage.removeItem(LEGACY_TOKEN_KEY)
  } catch {
    // storage unavailable (private mode); session stays in memory
  }
  return toPublicSession(session)
}
