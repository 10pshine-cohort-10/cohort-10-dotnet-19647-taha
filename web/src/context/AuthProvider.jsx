import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  clearSession,
  onSignedOut,
  onSignOutStatus,
  readSession,
  restoreSession,
  saveSession,
} from '../api/session.js'
import SessionRestoring from '../components/SessionRestoring.jsx'
import { AuthContext } from './authContext.js'

// setTimeout overflows above 2^31 - 1 ms (about 24.8 days)
const MAX_TIMEOUT_MS = 2_147_483_647

export default function AuthProvider({ children }) {
  const [restoring, setRestoring] = useState(true)
  const [session, setSession] = useState(null)
  // 'pending' or 'unconfirmed' until storage confirms a sign-out, otherwise null.
  const [signOutStatus, setSignOutStatus] = useState(null)

  useEffect(() => {
    let active = true
    restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
      setRestoring(false)
    })
    return () => {
      active = false
    }
  }, [])

  // A request rejected with 401 signed this tab out; the protected routes then send the user to
  // sign in, remembering the page they were on.
  useEffect(() => onSignedOut(() => setSession(null)), [])
  useEffect(() => onSignOutStatus(setSignOutStatus), [])

  // Closing or reloading the page would stop the delete and its retries, so the browser asks first.
  useEffect(() => {
    if (!signOutStatus) return undefined
    const askBeforeLeaving = (event) => event.preventDefault()
    window.addEventListener('beforeunload', askBeforeLeaving)
    return () => window.removeEventListener('beforeunload', askBeforeLeaving)
  }, [signOutStatus])

  // Resolves once this tab is signed in, or with nothing changed if options.signal cancelled the
  // save in time; rejects if the sign-in response is incomplete or the session could not be saved.
  // Reads the session back, so it always matches the token requests use.
  const login = useCallback(async (response, options) => {
    await saveSession(response, options)
    setSession(readSession())
  }, [])

  const logout = useCallback(async () => {
    setSession(null)
    await clearSession()
  }, [])

  useEffect(() => {
    if (!session) return undefined

    const remaining = Date.parse(session.expiresAt) - Date.now()
    const timeoutId = window.setTimeout(
      () => {
        // readSession clears an expired session itself, and only that session.
        const current = readSession()
        setSession(current ? { ...current } : null)
      },
      Math.min(Math.max(remaining, 0), MAX_TIMEOUT_MS),
    )

    return () => window.clearTimeout(timeoutId)
  }, [session])

  const value = useMemo(() => {
    const user = session?.user ?? null
    return {
      user,
      isAuthenticated: user !== null,
      isAdmin: Array.isArray(user?.roles) && user.roles.includes('Admin'),
      signOutUnconfirmed: signOutStatus === 'unconfirmed',
      login,
      logout,
    }
  }, [session, signOutStatus, login, logout])

  // After a sign-out, the sign-in page waits for storage to confirm it, for one attempt at most.
  if (restoring || signOutStatus === 'pending') {
    return <SessionRestoring />
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
