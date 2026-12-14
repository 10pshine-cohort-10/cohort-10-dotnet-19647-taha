import { deleteStoredSessionIf, readStoredSession, writeStoredSession } from './sessionStore.js'

// Start signed out rather than wait forever if storage never answers.
const RESTORE_TIMEOUT_MS = 3000

// This tab's session. Storage only seeds it at start-up and keeps it across reloads.
let cachedSession = null
let restorePromise = null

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

function isUsable(session) {
  return isValidSession(session) && !isExpired(session.expiresAt)
}

function toPublicSession(session) {
  return { user: session.user, expiresAt: session.expiresAt }
}

function ignoreStorageError() {
  // Storage is unavailable; the session lives in memory only.
}

// Removes the stored session only if it is still the one with this token.
function forgetStoredSession(token) {
  return deleteStoredSessionIf((stored) => stored?.token === token).catch(ignoreStorageError)
}

// Loads the stored session once, at start-up. Resolves to the public session or null; never rejects.
export function restoreSession() {
  restorePromise ??= Promise.race([
    readStoredSession(),
    new Promise((resolve) => setTimeout(() => resolve(null), RESTORE_TIMEOUT_MS)),
  ])
    .catch(() => null)
    .then((stored) => {
      if (isUsable(stored)) {
        // A sign-in that finished while storage was being read wins over the stored session.
        cachedSession ??= stored
      } else if (stored !== null) {
        // Drop an invalid or expired record, unless a newer sign-in has replaced it meanwhile.
        deleteStoredSessionIf((current) => !isUsable(current)).catch(ignoreStorageError)
      }
      return readSession()
    })
  return restorePromise
}

export function readSession() {
  if (!cachedSession) return null
  if (isExpired(cachedSession.expiresAt)) {
    const expiredToken = cachedSession.token
    cachedSession = null
    // Another tab may have signed in since, so only this expired session is removed from storage.
    forgetStoredSession(expiredToken)
    return null
  }
  return toPublicSession(cachedSession)
}

export function getToken() {
  return readSession() ? cachedSession.token : null
}

export async function saveSession(response) {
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
  // Token and profile are stored as one record so they can never come from different sign-ins.
  await writeStoredSession(session).catch(ignoreStorageError)
  return toPublicSession(session)
}

// Signs this tab out. With a token (from a request that got 401), only that session is cleared,
// so a newer sign-in is left alone. Resolves to true when this tab's session was the one cleared.
export async function clearSession(token = cachedSession?.token) {
  if (!token) return false
  const wasCurrent = cachedSession?.token === token
  if (wasCurrent) cachedSession = null
  await forgetStoredSession(token)
  return wasCurrent
}
