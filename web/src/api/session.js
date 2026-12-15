import { deleteStoredSessionIf, readStoredSession, writeStoredSession } from './sessionStore.js'

// Ids of sessions signed out in this browser whose stored copy may not be deleted yet. It holds no
// tokens, only random session ids and their expiry times, and is written synchronously, so a
// reload refuses a signed-out session even when the IndexedDB delete never finished.
const SIGNED_OUT_KEY = 'taskify.signedOutSessions'

// Retries of a delete that was not confirmed: 2 s, 4 s, 8 s and so on, at most a minute apart.
const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 60000
// For a session whose expiry is unknown here.
const MAX_UNTIMED_RETRIES = 10

// This tab's session. Storage only seeds it at start-up and keeps it across reloads.
let cachedSession = null
let restorePromise = null
// Sessions this tab saved or restored, by token, so a 401 can sign out an older one by its id.
const knownSessions = new Map()
// Called when this tab's session is cleared outside React (a 401), so the UI signs out at once.
const signOutListeners = new Set()

export function onSignedOut(listener) {
  signOutListeners.add(listener)
  return () => signOutListeners.delete(listener)
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidSession(value) {
  if (value === null || typeof value !== 'object') return false
  const { id, token, expiresAt, user } = value
  return (
    isNonEmptyString(id) &&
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

function newSessionId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// { [sessionId]: expiresAt }, without entries that have expired (those sessions are refused anyway).
function readSignedOut() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIGNED_OUT_KEY) ?? '{}')
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([, expiresAt]) => typeof expiresAt === 'string' && Date.parse(expiresAt) > Date.now(),
      ),
    )
  } catch {
    return {}
  }
}

function writeSignedOut(entries) {
  try {
    if (Object.keys(entries).length === 0) {
      localStorage.removeItem(SIGNED_OUT_KEY)
    } else {
      localStorage.setItem(SIGNED_OUT_KEY, JSON.stringify(entries))
    }
  } catch {
    // localStorage is unavailable; the retried delete is then the only cleanup.
  }
}

function markSignedOut(session) {
  writeSignedOut({ ...readSignedOut(), [session.id]: session.expiresAt })
}

function unmarkSignedOut(id) {
  const entries = readSignedOut()
  delete entries[id]
  writeSignedOut(entries)
}

function isSignedOut(id) {
  return Object.hasOwn(readSignedOut(), id)
}

// A stored session that may be used: valid, not expired and not signed out.
function isRestorable(session) {
  return isUsable(session) && !isSignedOut(session.id)
}

// Removes the stored session only if it is still the one with this token.
function forgetStoredSession(token) {
  return deleteStoredSessionIf((stored) => stored?.token === token).catch(ignoreStorageError)
}

function retryDelay(attempt) {
  return Math.min(RETRY_BASE_MS * 2 ** attempt, RETRY_MAX_MS)
}

// Deletes the stored copy of a signed-out session, only if it is still the one with this token,
// so a newer sign-in is never removed. Until the delete is confirmed it is retried, and the
// signed-out mark stays so a reload cannot restore the session. Resolves after the first attempt.
function removeSignedOutSession(token, session, attempt = 0) {
  return deleteStoredSessionIf((stored) => stored?.token === token).then(
    () => {
      if (session) unmarkSignedOut(session.id)
      knownSessions.delete(token)
    },
    () => {
      // Failed, timed out or perhaps still committing: not confirmed, so try again later.
      const worthRetrying = session
        ? !isExpired(session.expiresAt)
        : attempt + 1 < MAX_UNTIMED_RETRIES
      if (worthRetrying) {
        setTimeout(() => removeSignedOutSession(token, session, attempt + 1), retryDelay(attempt))
      }
    },
  )
}

// Loads the stored session once, at start-up. Resolves to the public session or null; never rejects.
// Storage that fails or does not answer in time means starting signed out.
export function restoreSession() {
  restorePromise ??= readStoredSession()
    .catch(() => null)
    .then((stored) => {
      if (isRestorable(stored)) {
        // A sign-in that finished while storage was being read wins over the stored session.
        if (!cachedSession) {
          cachedSession = stored
          knownSessions.set(stored.token, stored)
        }
      } else if (stored !== null) {
        // Drop an invalid, expired or signed-out record, unless a newer sign-in has replaced it
        // meanwhile. Its signed-out mark is removed only once the record is confirmed gone.
        deleteStoredSessionIf((current) => !isRestorable(current)).then(() => {
          if (isValidSession(stored)) unmarkSignedOut(stored.id)
        }, ignoreStorageError)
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
    knownSessions.delete(expiredToken)
    // Another tab may have signed in since, so only this expired session is removed from storage.
    // An expired record is never restored, so a delete that does not finish needs no retry.
    forgetStoredSession(expiredToken)
    return null
  }
  return toPublicSession(cachedSession)
}

export function getToken() {
  return readSession() ? cachedSession.token : null
}

// Another tab signing out marks the session in localStorage, which reaches this tab as a storage
// event. The event's own value is read, because the mark is removed once the delete is confirmed.
window.addEventListener('storage', (event) => {
  if (event.key !== SIGNED_OUT_KEY || !event.newValue || !cachedSession) return
  try {
    if (!Object.hasOwn(JSON.parse(event.newValue), cachedSession.id)) return
  } catch {
    return
  }
  cachedSession = null
  signOutListeners.forEach((listener) => listener())
})

export async function saveSession(response) {
  const session = {
    id: newSessionId(),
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
  knownSessions.set(session.token, session)
  // Token and profile are stored as one record so they can never come from different sign-ins.
  // A write that fails or times out leaves the session in memory only. One that still commits
  // later is harmless: IndexedDB runs it before any delete started after it, such as a sign-out.
  await writeStoredSession(session).catch(ignoreStorageError)
  return toPublicSession(session)
}

// Signs this tab out. With a token (from a request that got 401), only that session is cleared,
// so a newer sign-in is left alone. Resolves to true when this tab's session was the one cleared.
// Waits at most for one bounded delete; if that is not confirmed, the session is still marked as
// signed out, so a reload will not restore it, and the delete is retried in the background.
export async function clearSession(token = cachedSession?.token) {
  if (!token) return false
  const wasCurrent = cachedSession?.token === token
  if (wasCurrent) cachedSession = null
  const session = knownSessions.get(token)
  if (session) markSignedOut(session)
  // Before the storage delete, so signing out never waits for storage.
  if (wasCurrent) signOutListeners.forEach((listener) => listener())
  await removeSignedOutSession(token, session)
  return wasCurrent
}
