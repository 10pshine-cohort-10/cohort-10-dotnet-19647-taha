import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { parseApiError } from '../api/errors.js'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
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

  if (loading) return null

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
      </header>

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
