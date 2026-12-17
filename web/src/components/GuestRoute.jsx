import { Navigate, Outlet, useLocation } from 'react-router'
import useAuth from '../context/useAuth.js'
import { getRedirectPath, getRedirectState } from '../features/auth/redirect.js'

export default function GuestRoute({ children }) {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  // Signing in re-renders this route before the sign-in page navigates, so it must send the user
  // to the same place: the page that sent them to sign in, or the dashboard.
  if (isAuthenticated) {
    const from = location.state?.from
    return <Navigate to={getRedirectPath(from)} state={getRedirectState(from)} replace />
  }

  return children ?? <Outlet />
}
