function isReturnable(from) {
  return Boolean(from?.pathname) && from.pathname !== '/login' && from.pathname !== '/signup'
}

// Where to go after signing in: the page that sent the user to sign in, or the dashboard.
export function getRedirectPath(from) {
  if (!isReturnable(from)) return '/'
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
}

// That page's router state too, such as the task list filters a task page links back to.
export function getRedirectState(from) {
  return isReturnable(from) ? from.state : undefined
}
