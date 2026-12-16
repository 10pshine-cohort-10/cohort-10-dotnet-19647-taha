import {
  deleteCurrentSession,
  deleteStoredSessionIf,
  readCurrentSession,
  readStoredSession,
  writeCurrentSession,
  writeStoredSession,
} from './sessionStore.js'

// Retries of a write or delete that was not confirmed: 2 s, 4 s, 8 s and so on, at most a minute
// apart.
const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 60000
// For a session whose expiry is unknown here.
const MAX_UNTIMED_RETRIES = 10
// A sign-in in another tab may have saved only one of its two records so far. After this long a
// stored session that is not the current one is a leftover.
const LEFTOVER_AGE_MS = 10000

// This tab's session. Storage only seeds it at start-up and keeps it across reloads.
let cachedSession = null
let restorePromise = null
// Sessions this tab saved or restored, by token, so a 401 can sign out an older one by its id.
const knownSessions = new Map()
// Called when this tab's session is cleared outside React (a 401), so the UI signs out at once.
const signOutListeners = new Set()
// Sessions signed out here, by token, that a reload might still restore.
const unconfirmedSignOuts = new Set()
const unconfirmedListeners = new Set()

// Tells other tabs the id of a session that was signed out. Ids heard here are remembered, so a tab
// that is still starting up cannot restore that session from a copy it has already read.
const signOutChannel = new BroadcastChannel('taskify-signed-out')
const signedOutIds = new Set()

signOutChannel.addEventListener('message', ({ data: id }) => {
  signedOutIds.add(id)
  if (cachedSession?.id !== id) return
  cachedSession = null
  signOutListeners.forEach((listener) => listener())
})

export function onSignedOut(listener) {
  signOutListeners.add(listener)
  return () => signOutListeners.delete(listener)
}

// Calls listener with true while a sign-out here is not confirmed in storage, and false once it is.
export function onSignOutUnconfirmed(listener) {
  unconfirmedListeners.add(listener)
  return () => unconfirmedListeners.delete(listener)
}

function setSignOutUnconfirmed(token, unconfirmed) {
  if (unconfirmed) unconfirmedSignOuts.add(token)
  else unconfirmedSignOuts.delete(token)
  unconfirmedListeners.forEach((listener) => listener(unconfirmedSignOuts.size > 0))
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidSession(value) {
  if (value === null || typeof value !== 'object') return false
  const { id, savedAt, token, expiresAt, user } = value
  return (
    isNonEmptyString(id) &&
    Number.isFinite(savedAt) &&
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

// Removes the stored session only if it is still the one with this token.
function forgetStoredSession(token) {
  return deleteStoredSessionIf((stored) => stored?.token === token).catch(ignoreStorageError)
}

function retryDelay(attempt) {
  return Math.min(RETRY_BASE_MS * 2 ** attempt, RETRY_MAX_MS)
}

// Saves the session and makes it the one a reload may restore. A reload needs both records, so when
// only one is saved it starts signed out instead of as a previous account. Whatever was not
// confirmed is retried for as long as this is still the tab's session.
async function persistSession(session, attempt = 0) {
  if (cachedSession !== session || isExpired(session.expiresAt)) return
  const results = await Promise.allSettled([
    writeCurrentSession(session),
    writeStoredSession(session),
  ])
  if (results.some(({ status }) => status === 'rejected')) {
    setTimeout(() => persistSession(session, attempt + 1), retryDelay(attempt))
  }
}

// Removes a signed-out session from storage, only if it is still the one with this token, so a
// newer sign-in is never removed. Until the delete is confirmed it is retried. Resolves after the
// first attempt, to true when a reload can no longer restore the session: either the session is
// gone or it is no longer the current one.
async function removeSignedOutSession(token, session, attempt = 0) {
  const [deleted, uncurrented] = await Promise.allSettled([
    deleteStoredSessionIf((stored) => stored?.token === token),
    session ? deleteCurrentSession(session.id) : Promise.reject(new Error('Unknown session.')),
  ])
  const isDeleted = deleted.status === 'fulfilled'
  const confirmed = isDeleted || uncurrented.status === 'fulfilled'
  const worthRetrying = session ? !isExpired(session.expiresAt) : attempt + 1 < MAX_UNTIMED_RETRIES

  // Said again for a tab that opened after the first message but read storage before this.
  if (confirmed && session) signOutChannel.postMessage(session.id)
  // An expired session is never restored, whatever is left in storage.
  setSignOutUnconfirmed(token, !confirmed && !(session && isExpired(session.expiresAt)))

  if (isDeleted) {
    knownSessions.delete(token)
  } else if (worthRetrying) {
    setTimeout(() => removeSignedOutSession(token, session, attempt + 1), retryDelay(attempt))
  }
  return confirmed
}

// Loads the stored session once, at start-up. Resolves to the public session or null; never rejects.
// Storage that fails or does not answer in time means starting signed out.
export function restoreSession() {
  restorePromise ??= Promise.all([readStoredSession(), readCurrentSession()])
    .catch(() => [null, null])
    .then(([stored, current]) => {
      if (isUsable(stored) && stored.id === current?.id && !signedOutIds.has(stored.id)) {
        // A sign-in that finished while storage was being read wins over the stored session.
        if (!cachedSession) {
          cachedSession = stored
          knownSessions.set(stored.token, stored)
        }
      } else if (stored !== null) {
        // Drop an invalid, expired or leftover record, unless a newer sign-in has replaced it.
        const isLeftover = Date.now() - stored.savedAt > LEFTOVER_AGE_MS
        deleteStoredSessionIf(
          (latest) => !isUsable(latest) || (isLeftover && latest.id === stored.id),
        ).catch(ignoreStorageError)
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

// Signs this tab in at once and saves the session in the background, so a sign-in never waits for
// storage and the token always belongs to the session returned here.
export function saveSession(response) {
  const session = {
    id: newSessionId(),
    savedAt: Date.now(),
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
  persistSession(session)
  return toPublicSession(session)
}

// Signs this tab out at once, then removes the session from storage. With a token (from a request
// that got 401), only that session is cleared, so a newer sign-in is left alone. Resolves after one
// bounded attempt: true when a reload can no longer restore the session, false when that is not
// confirmed yet (see onSignOutUnconfirmed) and is being retried.
export async function clearSession(token = cachedSession?.token) {
  if (!token) return true
  const session = knownSessions.get(token)
  if (session) signOutChannel.postMessage(session.id)
  if (cachedSession?.token === token) {
    cachedSession = null
    signOutListeners.forEach((listener) => listener())
  }
  return removeSignedOutSession(token, session)
}
