import { Navigate, Outlet } from 'react-router'
import useAuth from '../context/useAuth.js'

export default function GuestRoute({ children }) {
  const { isAuthenticated } = useAuth()

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  return children ?? <Outlet />
}
