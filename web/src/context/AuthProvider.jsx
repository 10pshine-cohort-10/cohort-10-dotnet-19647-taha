import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  clearSession,
  onSignedOut,
  onSignOutUnconfirmed,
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
  const [signOutUnconfirmed, setSignOutUnconfirmed] = useState(false)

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
  useEffect(() => onSignOutUnconfirmed(setSignOutUnconfirmed), [])

  // Throws if the sign-in response is incomplete.
  const login = useCallback((response) => {
    setSession(saveSession(response))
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
      signOutUnconfirmed,
      login,
      logout,
    }
  }, [session, signOutUnconfirmed, login, logout])

  if (restoring) {
    return <SessionRestoring />
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
