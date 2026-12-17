const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/

// "2026-12-13T21:20:30.8917841" to "December 2026". Only the date part is read, so any time
// format the API sends works the same in every browser.
export function formatMemberSince(value) {
  const match = typeof value === 'string' ? DATE_PREFIX.exec(value) : null
  if (!match) return 'Unknown'
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(2000, 0, 1)
  date.setFullYear(year, month - 1, day)
  return date.getMonth() === month - 1 ? monthYear.format(date) : 'Unknown'
}

// Reads a whole code point, so a name that starts outside the basic Unicode range is not cut in half.
export function initialOf(name) {
  const [first = '?'] = name?.trim() ?? ''
  return first.toUpperCase()
}

export function roleLabel(roles = []) {
  return roles.includes('Admin') ? 'Admin' : 'User'
}

export const roleDescriptions = {
  Admin: 'Can view and manage every task and user in the workspace.',
  User: 'Can view and manage tasks they created or that are assigned to them.',
}
