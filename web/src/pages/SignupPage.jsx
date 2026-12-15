import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { parseApiError } from '../api/errors.js'
import AuthLayout from '../components/AuthLayout.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { register } from '../features/auth/authApi.js'
import { hasErrors, PASSWORD_HINT, validateSignup } from '../features/auth/validation.js'

const initialValues = { fullName: '', email: '', password: '' }
const fields = Object.keys(initialValues)

export default function SignupPage() {
  const navigate = useNavigate()
  const from = useLocation().state?.from
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const validationErrors = validateSignup(values)
    setErrors(validationErrors)
    if (hasErrors(validationErrors)) return

    setSubmitting(true)
    try {
      const response = await register(values)
      // The user has left signup; a late response must not move them to the sign-in page.
      if (!mountedRef.current) return
      navigate('/login', {
        state: { registeredEmail: response?.email ?? values.email.trim(), from },
      })
    } catch (error) {
      const { message, fieldErrors } = parseApiError(
        error,
        fields,
        'Could not create your account. Try again.',
      )
      setErrors(fieldErrors)
      setFormError(message)
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Sign up to start assigning and tracking tasks."
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="auth-form__error" role="alert">
            <WarningCircleIcon size={18} aria-hidden="true" />
            {formError}
          </p>
        )}
        <Input
          label="Full name"
          name="fullName"
          autoComplete="name"
          value={values.fullName}
          onChange={handleChange}
          error={errors.fullName}
          required
        />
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
          autoComplete="new-password"
          revealable
          value={values.password}
          onChange={handleChange}
          error={errors.password}
          hint={PASSWORD_HINT}
          required
        />
        <Button type="submit" loading={submitting}>
          {submitting ? 'Creating account' : 'Create account'}
        </Button>
        <p className="auth-form__switch">
          Already have an account?{' '}
          <Link to="/login" state={from ? { from } : undefined}>
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
