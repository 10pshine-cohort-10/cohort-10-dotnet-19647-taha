// Where to go after signing in: the page that sent the user to sign in, or the dashboard.
export function getRedirectPath(from) {
  if (!from?.pathname || from.pathname === '/login' || from.pathname === '/signup') return '/'
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
}
