import { Navigate, Outlet } from 'react-router-dom'
import type { UserRole } from '../../types/auth'
import { useAuth } from './AuthContext'

export function ProtectedRoute({ allowedRole }: { allowedRole: UserRole }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center p-6 text-xs font-medium"
        style={{ backgroundColor: 'var(--bg-outer)', color: 'var(--ink-muted)' }}
      >
        Verifying session...
      </div>
    )
  }

  if (!user) {
    return <Navigate to={allowedRole === 'admin' ? '/admin/login' : '/student/login'} replace />
  }

  if (user.role !== allowedRole) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/student'} replace />
  }

  return <Outlet />
}
