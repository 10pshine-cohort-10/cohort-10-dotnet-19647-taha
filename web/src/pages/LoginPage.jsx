import { WarningCircleIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { parseApiError } from '../api/errors.js'
import AuthLayout from '../components/AuthLayout.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import useAuth from '../context/useAuth.js'
import { login as loginRequest } from '../features/auth/authApi.js'
import { hasErrors, validateLogin } from '../features/auth/validation.js'

function getRedirectPath(from) {
  if (!from?.pathname || from.pathname === '/login' || from.pathname === '/signup') return '/'
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const registeredEmail = location.state?.registeredEmail ?? ''

  const [values, setValues] = useState({ email: registeredEmail, password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const validationErrors = validateLogin(values)
    setErrors(validationErrors)
    if (hasErrors(validationErrors)) return

    setSubmitting(true)
    try {
      const response = await loginRequest(values)
      login(response)
      navigate(getRedirectPath(location.state?.from), { replace: true })
    } catch (error) {
      const { message, fieldErrors } = parseApiError(
        error,
        ['email', 'password'],
        'Could not log you in. Try again.',
      )
      setErrors(fieldErrors)
      setFormError(message)
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Log in" subtitle="Welcome back. Enter your details to continue.">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {registeredEmail && !formError && (
          <p className="auth-form__notice" role="status">
            Your account has been created. Log in to continue.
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
          value={values.password}
          onChange={handleChange}
          error={errors.password}
          autoFocus={Boolean(registeredEmail)}
          required
        />
        <Button type="submit" loading={submitting}>
          {submitting ? 'Logging in' : 'Log in'}
        </Button>
        <p className="auth-form__switch">
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </form>
    </AuthLayout>
  )
}
