import { deleteStoredSessionIf, readStoredSession, writeStoredSession } from './sessionStore.js'

// Storage holds one session record. A sign-in replaces it and a sign-out deletes it, each in one
// transaction, so the last one to commit decides what a reload restores.

// Retries of a delete that was not confirmed: 2 s, 4 s, 8 s and so on, at most a minute apart.
const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 60000

// This tab's session. Storage only seeds it at start-up and keeps it across reloads.
let cachedSession = null
let restorePromise = null
// Sessions this tab saved or restored, by token, so a 401 can sign out an older one by its id.
const knownSessions = new Map()
// Called when this tab's session is cleared outside React (a 401), so the UI signs out at once.
const signOutListeners = new Set()

// Sign-outs that storage has not confirmed yet, by token: 'pending' during the first attempt to
// delete this tab's session, then 'unconfirmed' while the delete is retried.
const openSignOuts = new Map()
const signOutStatusListeners = new Set()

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

// Calls listener with 'pending' or 'unconfirmed' while a reload might still restore a session that
// was signed out here, and with null once it cannot.
export function onSignOutStatus(listener) {
  signOutStatusListeners.add(listener)
  return () => signOutStatusListeners.delete(listener)
}

function publishSignOutStatus() {
  const statuses = [...openSignOuts.values()]
  const status = statuses.includes('pending') ? 'pending' : (statuses[0] ?? null)
  signOutStatusListeners.forEach((listener) => listener(status))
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
  // Only for clean-up of records that are never restored anyway (expired or signed out).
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

// Deletes a signed-out session from storage, only if it is still the stored one, so a newer sign-in
// is never removed. Until the delete is confirmed it is retried. Resolves after the first attempt.
async function deleteSignedOutSession(session, attempt = 0) {
  const { token, id, expiresAt } = session
  // Sent on every attempt, also when a newer sign-in has replaced the record: another tab may still
  // be using this session, or starting up with a copy it has already read.
  signOutChannel.postMessage(id)
  try {
    await deleteStoredSessionIf((stored) => {
      // Sent again inside the transaction, also when nothing is stored any more: a tab that read
      // the record did so before this, so it is already listening, and the delete cannot commit
      // without the message having been sent.
      signOutChannel.postMessage(id)
      return stored?.token === token
    })
  } catch {
    // A sign-in saved meanwhile has replaced the record, so there is nothing left to delete.
    if (!openSignOuts.has(token)) return
    // Failed, timed out or perhaps still committing. An expired session is never restored.
    if (!isExpired(expiresAt)) {
      openSignOuts.set(token, 'unconfirmed')
      publishSignOutStatus()
      setTimeout(() => {
        if (openSignOuts.has(token)) deleteSignedOutSession(session, attempt + 1)
      }, retryDelay(attempt))
      return
    }
  }
  knownSessions.delete(token)
  openSignOuts.delete(token)
  publishSignOutStatus()
}

// Loads the stored session once, at start-up. Resolves to the public session or null; never
// rejects. Storage that fails or does not answer in time means starting signed out.
export function restoreSession() {
  restorePromise ??= readStoredSession()
    .catch(() => null)
    .then((stored) => {
      const isRestorable = (session) => isUsable(session) && !signedOutIds.has(session.id)
      if (isRestorable(stored)) {
        cachedSession = stored
        knownSessions.set(stored.token, stored)
      } else if (stored !== null) {
        // Drop an invalid, expired or signed-out record, unless a sign-in has since replaced it.
        deleteStoredSessionIf((latest) => !isRestorable(latest)).catch(ignoreStorageError)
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

const EXPIRED_SIGN_IN = 'This sign-in had already expired. Try again.'

// Saves the session, then signs this tab in. Saving replaces the stored session, so once this tab
// is signed in a reload cannot restore an earlier account. If it cannot be saved the sign-in fails,
// and if signal is aborted meanwhile (the user left the sign-in page) the save is cancelled. Either
// way the stored session stays as it was. A save that was already committing can no longer be
// cancelled, so it completes the sign-in: a stored session always belongs to a signed-in tab.
export async function saveSession(response, { signal } = {}) {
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
  // Checked before saving, so an unusable sign-in never replaces a session another tab saved.
  if (isExpired(session.expiresAt)) {
    throw new Error(EXPIRED_SIGN_IN)
  }

  try {
    // Token and profile are stored as one record so they can never come from different sign-ins.
    await writeStoredSession(session, { signal })
  } catch {
    if (signal?.aborted) return
    throw new Error(
      'Your browser could not save this sign-in, so you are not signed in. Try again.',
    )
  }

  // The record of any earlier session was replaced, so its sign-out is complete and its retries
  // stop. They also told other tabs that it was signed out, so that is said once more here: a tab
  // that read it before this save is already listening.
  for (const token of openSignOuts.keys()) {
    const signedOut = knownSessions.get(token)
    if (signedOut) signOutChannel.postMessage(signedOut.id)
  }
  openSignOuts.clear()
  knownSessions.set(session.token, session)

  // Another tab can read the record as soon as it commits, and may have signed it out before this
  // tab heard that the save was done. Like start-up, this tab then refuses the session, and it is
  // removed from storage as any signed-out session is.
  const expired = isExpired(session.expiresAt)
  if (expired || signedOutIds.has(session.id)) {
    openSignOuts.set(session.token, 'unconfirmed')
    publishSignOutStatus()
    deleteSignedOutSession(session)
    throw new Error(
      expired ? EXPIRED_SIGN_IN : 'This sign-in was signed out before it finished. Sign in again.',
    )
  }

  cachedSession = session
  publishSignOutStatus()
}

// Signs this tab out at once, then deletes the session from storage. With a token (from a request
// that got 401), only that session is cleared, so a newer sign-in is left alone. Resolves after the
// first bounded attempt; onSignOutStatus reports whether storage has confirmed it.
export async function clearSession(token = cachedSession?.token) {
  const session = knownSessions.get(token)
  if (!session || openSignOuts.has(token)) return

  const isCurrent = cachedSession?.token === token
  openSignOuts.set(token, isCurrent ? 'pending' : 'unconfirmed')
  publishSignOutStatus()
  if (isCurrent) {
    cachedSession = null
    signOutListeners.forEach((listener) => listener())
  }
  await deleteSignedOutSession(session)
}
