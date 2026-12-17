import ProtectedRoute from './ProtectedRoute.jsx'

// Signed-out visitors go to /login; signed-in users without the Admin role go to the dashboard.
export default function AdminRoute() {
  return <ProtectedRoute roles={['Admin']} />
}
