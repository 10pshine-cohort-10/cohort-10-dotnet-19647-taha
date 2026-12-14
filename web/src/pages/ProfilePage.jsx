import { SignOutIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { parseApiError } from '../api/errors.js'
import InlineConfirm from '../components/InlineConfirm.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import useAuth from '../context/useAuth.js'
import { getProfile } from '../features/users/usersApi.js'
import {
  formatMemberSince,
  initialOf,
  roleDescriptions,
  roleLabel,
} from '../features/users/userFormat.js'
import './ProfilePage.css'

export default function ProfilePage() {
  // The attempt it belongs to, so a retry never shows the previous attempt's result.
  const [result, setResult] = useState({ attempt: 0, profile: null, error: null })
  const [attempt, setAttempt] = useState(0)
  const [confirmingLogout, setConfirmingLogout] = useState(false)
  const logoutButtonRef = useRef(null)
  const returnFocusRef = useRef(false)
  const { logout } = useAuth()
  const navigate = useNavigate()

  // After "Stay signed in", focus goes back to Log out, which is enabled again by then.
  useEffect(() => {
    if (confirmingLogout || !returnFocusRef.current) return
    returnFocusRef.current = false
    logoutButtonRef.current?.focus()
  }, [confirmingLogout])

  useEffect(() => {
    const controller = new AbortController()

    getProfile({ signal: controller.signal })
      .then((profile) => setResult({ attempt, profile, error: null }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({
            attempt,
            profile: null,
            error: parseApiError(error, [], 'We could not load your profile. Try again.').message,
          })
        }
      })

    return () => controller.abort()
  }, [attempt])

  // Clears the token and user from storage, then leaves the protected pages.
  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  function cancelLogout() {
    returnFocusRef.current = true
    setConfirmingLogout(false)
  }

  const loading = result.attempt !== attempt || (!result.profile && !result.error)

  if (!loading && result.error) {
    return (
      <section>
        <h1>Profile</h1>
        <div className="profile-error" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <span>{result.error}</span>
          <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      </section>
    )
  }

  if (loading) {
    return (
      <section className="profile" aria-busy="true">
        <p className="visually-hidden" role="status">
          Loading your profile
        </p>
        <div className="profile-identity">
          <Skeleton width="4.5rem" height="4.5rem" className="profile-skeleton__avatar" />
          <div className="profile-identity__text">
            <Skeleton width="3.5rem" height="1.25rem" />
            <Skeleton width="16rem" height="2.75rem" className="profile-skeleton__gap" />
            <Skeleton width="12rem" height="1rem" className="profile-skeleton__gap" />
          </div>
        </div>
        <div className="profile-details">
          <Skeleton width="11rem" height="1.75rem" />
          <dl>
            {['Full name', 'Email', 'Role', 'Member since'].map((label) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <Skeleton width="14rem" height="1.25rem" />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    )
  }

  const { profile } = result
  const role = roleLabel(profile.roles)

  return (
    <section className="profile">
      <header className="profile-identity">
        <span className="profile-identity__avatar" aria-hidden="true">
          {initialOf(profile.fullName)}
        </span>
        <div className="profile-identity__text">
          <Badge tone={role === 'Admin' ? 'brass' : 'neutral'}>{role}</Badge>
          <h1>{profile.fullName}</h1>
          <p>{profile.email}</p>
        </div>
        <Button
          ref={logoutButtonRef}
          variant="secondary"
          onClick={() => setConfirmingLogout(true)}
          disabled={confirmingLogout}
        >
          <SignOutIcon size={18} aria-hidden="true" />
          Log out
        </Button>
      </header>

      {confirmingLogout ? (
        <InlineConfirm
          title="Log out on this device?"
          confirmLabel="Log out"
          cancelLabel="Stay signed in"
          onConfirm={handleLogout}
          onCancel={cancelLogout}
        >
          <p>You will need your email and password to sign in again.</p>
        </InlineConfirm>
      ) : null}

      <section className="profile-details" aria-labelledby="account-details-title">
        <h2 id="account-details-title">Account details</h2>
        <dl>
          <div>
            <dt>Full name</dt>
            <dd>{profile.fullName}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{profile.email}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>
              {role}
              <span className="profile-details__hint">{roleDescriptions[role]}</span>
            </dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{formatMemberSince(profile.createdAt)}</dd>
          </div>
        </dl>
      </section>
    </section>
  )
}
