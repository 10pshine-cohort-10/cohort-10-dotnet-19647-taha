import { Navigate, Outlet, useLocation } from 'react-router'
import useAuth from '../context/useAuth.js'

export default function ProtectedRoute({ roles, children }) {
  const { user, isAuthenticated } = useAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (roles?.length && !roles.some((role) => user.roles.includes(role))) {
    return <Navigate to="/" replace />
  }

  return children ?? <Outlet />
}
