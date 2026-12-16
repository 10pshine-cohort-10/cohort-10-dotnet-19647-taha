import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { parseApiError } from '../api/errors.js'
import AuthLayout from '../components/AuthLayout.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import useAuth from '../context/useAuth.js'
import { login as loginRequest } from '../features/auth/authApi.js'
import { getRedirectPath, getRedirectState } from '../features/auth/redirect.js'
import { hasErrors, validateLogin } from '../features/auth/validation.js'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, signOutUnconfirmed } = useAuth()
  const registeredEmail = location.state?.registeredEmail ?? ''

  const [values, setValues] = useState({ email: registeredEmail, password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const attemptRef = useRef(null)

  // Leaving the page cancels the sign-in, so a late response cannot sign the user in.
  useEffect(() => () => attemptRef.current?.abort(), [])

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const validationErrors = validateLogin(values)
    setErrors(validationErrors)
    if (hasErrors(validationErrors)) return

    attemptRef.current?.abort()
    const attempt = new AbortController()
    attemptRef.current = attempt

    setSubmitting(true)
    try {
      const response = await loginRequest(values, { signal: attempt.signal })
      if (attempt.signal.aborted) return
      await login(response, { signal: attempt.signal })
      if (attempt.signal.aborted) return
      const from = location.state?.from
      navigate(getRedirectPath(from), { replace: true, state: getRedirectState(from) })
    } catch (error) {
      if (attempt.signal.aborted) return
      const { message, fieldErrors } = parseApiError(
        error,
        ['email', 'password'],
        'Could not sign you in. Try again.',
      )
      setErrors(fieldErrors)
      setFormError(message)
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to see your tasks and your dashboard.">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {registeredEmail && !formError && (
          <p className="auth-form__notice" role="status">
            Your account has been created. Sign in to continue.
          </p>
        )}
        {signOutUnconfirmed && (
          <p className="auth-form__error" role="alert">
            <WarningCircleIcon size={18} aria-hidden="true" />
            You are signed out, but this browser has not confirmed that your saved session was
            removed. Keep this page open until this message goes away.
          </p>
        )}
        {formError && (
          <p className="auth-form__error" role="alert">
            <WarningCircleIcon size={18} aria-hidden="true" />
            {formError}
          </p>
        )}
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={values.email}
          onChange={handleChange}
          error={errors.email}
          required
        />
        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          revealable
          value={values.password}
          onChange={handleChange}
          error={errors.password}
          autoFocus={Boolean(registeredEmail)}
          required
        />
        <Button type="submit" loading={submitting}>
          {submitting ? 'Signing in' : 'Sign in'}
        </Button>
        <p className="auth-form__switch">
          New to Taskify?{' '}
          <Link
            to="/signup"
            state={location.state?.from ? { from: location.state.from } : undefined}
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
