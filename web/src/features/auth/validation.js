const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const PASSWORD_HINT =
  'At least 8 characters, with an uppercase letter, a lowercase letter and a number.'

export function hasErrors(errors) {
  return Object.values(errors).some(Boolean)
}

function validateEmail(value) {
  const email = value.trim()
  if (!email) return 'Enter your email address.'
  if (email.length > 256) return 'Email must be 256 characters or fewer.'
  if (!EMAIL_PATTERN.test(email)) return 'Enter a valid email address.'
  return undefined
}

function validateFullName(value) {
  const fullName = value.trim()
  if (!fullName) return 'Enter your full name.'
  if (fullName.length < 2) return 'Full name must be at least 2 characters.'
  if (fullName.length > 100) return 'Full name must be 100 characters or fewer.'
  return undefined
}

function validateNewPassword(value) {
  if (!value) return 'Enter a password.'
  if (value.length < 8) return 'Password must be at least 8 characters.'
  if (value.length > 100) return 'Password must be 100 characters or fewer.'
  if (!/[0-9]/.test(value)) return 'Password must contain a number.'
  if (!/[a-z]/.test(value)) return 'Password must contain a lowercase letter.'
  if (!/[A-Z]/.test(value)) return 'Password must contain an uppercase letter.'
  return undefined
}

export function validateLogin({ email, password }) {
  const errors = {
    email: validateEmail(email),
    password: password ? undefined : 'Enter your password.',
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}

export function validateSignup({ fullName, email, password }) {
  const errors = {
    fullName: validateFullName(fullName),
    email: validateEmail(email),
    password: validateNewPassword(password),
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}
