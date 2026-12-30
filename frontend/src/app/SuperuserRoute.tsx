import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'

/** Nested inside ProtectedRoute, so the session is already resolved. The API enforces the same rule. */
export function SuperuserRoute() {
  const { user } = useAuth()
  if (!user?.isSuperuser) return <Navigate to="/documents/new" replace />
  return <Outlet />
}
