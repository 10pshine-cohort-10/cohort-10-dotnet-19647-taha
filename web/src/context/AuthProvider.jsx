import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  clearSession,
  onSessionChangedElsewhere,
  readSession,
  saveSession,
} from '../api/session.js'
import { AuthContext } from './authContext.js'

// setTimeout overflows above 2^31 - 1 ms (about 24.8 days)
const MAX_TIMEOUT_MS = 2_147_483_647

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readSession())

  const login = useCallback((response) => {
    setSession(saveSession(response))
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setSession(null)
  }, [])

  useEffect(() => {
    if (!session) return undefined

    const remaining = Date.parse(session.expiresAt) - Date.now()
    const timeoutId = window.setTimeout(
      () => {
        const current = readSession()
        if (current) {
          setSession({ ...current })
        } else {
          logout()
        }
      },
      Math.min(Math.max(remaining, 0), MAX_TIMEOUT_MS),
    )

    return () => window.clearTimeout(timeoutId)
  }, [session, logout])

  // Signing out (or in) in one tab does the same in every other open tab.
  useEffect(() => onSessionChangedElsewhere(setSession), [])

  const value = useMemo(() => {
    const user = session?.user ?? null
    return {
      user,
      isAuthenticated: user !== null,
      isAdmin: Array.isArray(user?.roles) && user.roles.includes('Admin'),
      login,
      logout,
    }
  }, [session, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
