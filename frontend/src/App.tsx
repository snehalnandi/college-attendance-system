import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AttendanceMatrixPage } from './features/attendance/AttendanceMatrixPage'
import { AuditLogsPage } from './features/audit/AuditLogsPage'
import { AuthProvider, useAuth } from './features/auth/AuthContext'
import { ChangePasswordCard } from './features/auth/ChangePasswordCard'
import { LoginPage } from './features/auth/LoginPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { AdminDashboardPage } from './features/dashboard/AdminDashboardPage'
import { AdminGatePage } from './features/gate/AdminGatePage'
import { GateMonitorPage } from './features/gate/GateMonitorPage'
import { ReportsPage } from './features/reports/ReportsPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { StudentHistoryPage } from './features/student/StudentHistoryPage'
import { StudentHomePage } from './features/student/StudentHomePage'
import { StudentProfilePage } from './features/students/StudentProfilePage'
import { StudentsPage } from './features/students/StudentsPage'
import { useTheme } from './hooks/useTheme'
import { AppShell } from './layouts/AppShell'

const ControlCentrePage = lazy(() =>
  import('./features/attendance/ControlCentrePage').then((m) => ({
    default: m.ControlCentrePage,
  })),
)

const StudentPunchPage = lazy(() =>
  import('./features/student/StudentPunchPage').then((m) => ({
    default: m.StudentPunchPage,
  })),
)

const StudentGatePage = lazy(() =>
  import('./features/student/StudentGatePage').then((m) => ({
    default: m.StudentGatePage,
  })),
)

function RouteLoader() {
  return (
    <div
      className="h-48 animate-pulse rounded-2xl border"
      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
    />
  )
}

function AdminPortal({
  theme,
  onToggleTheme,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const { user, logout } = useAuth()
  const [searchQuery, setSearchQuery] = useState('')
  if (!user) return null

  return (
    <AppShell
      title="Attendance"
      subtitle="Manage and review records · Teacher / Admin Portal"
      user={user}
      onLogout={logout}
      theme={theme}
      onToggleTheme={onToggleTheme}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <Routes>
        <Route index element={<AttendanceMatrixPage searchQuery={searchQuery} />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
        <Route
          path="control-centre"
          element={
            <Suspense fallback={<RouteLoader />}>
              <ControlCentrePage />
            </Suspense>
          }
        />
        <Route
          path="gate"
          element={<AdminGatePage searchQuery={searchQuery} />}
        />
        <Route
          path="students"
          element={<StudentsPage searchQuery={searchQuery} />}
        />
        <Route path="students/:id" element={<StudentProfilePage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route
          path="audit-logs"
          element={<AuditLogsPage searchQuery={searchQuery} />}
        />
        <Route path="settings" element={<SettingsPage />} />
      </Routes>
    </AppShell>
  )
}

function StudentPortal({
  theme,
  onToggleTheme,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const { user, logout } = useAuth()
  if (!user) return null

  return (
    <AppShell
      title="Student Portal"
      subtitle={`${user.student?.class_name ?? 'Enrolled Class'} · Roll ${user.student?.roll_number ?? '-'}`}
      user={user}
      onLogout={logout}
      theme={theme}
      onToggleTheme={onToggleTheme}
    >
      <Routes>
        <Route index element={<StudentHomePage user={user} />} />
        <Route
          path="punch"
          element={
            <Suspense fallback={<RouteLoader />}>
              <StudentPunchPage />
            </Suspense>
          }
        />
        <Route
          path="gate-punch"
          element={
            <Suspense fallback={<RouteLoader />}>
              <StudentGatePage />
            </Suspense>
          }
        />
        <Route path="history" element={<StudentHistoryPage />} />
        <Route
          path="profile"
          element={
            <div className="space-y-5">
              <div
                className="rounded-2xl border p-5 text-xs space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="text-sm font-bold">Academic Profile</div>
                <div>Name: {user.full_name}</div>
                <div>Email: {user.email}</div>
                <div>Class: {user.student?.class_name}</div>
                <div className="tabular-nums">Roll No: {user.student?.roll_number}</div>
                <div className="tabular-nums">Reg No: {user.student?.registration_number}</div>
              </div>
              <ChangePasswordCard />
            </div>
          }
        />
      </Routes>
    </AppShell>
  )
}

function isStudentHost(): boolean {
  return typeof window !== 'undefined' && window.location.port === '5174'
}

function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center p-6 text-xs"
        style={{ backgroundColor: 'var(--bg-outer)', color: 'var(--ink-muted)' }}
      >
        Loading CampusAttend...
      </div>
    )
  }
  if (!user) {
    return <Navigate to={isStudentHost() ? '/student/login' : '/admin/login'} replace />
  }
  return <Navigate to={user.role === 'admin' ? '/admin' : '/student'} replace />
}

function LoginGuard({
  portalMode,
  theme,
  onToggleTheme,
}: {
  portalMode: 'admin' | 'student'
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const { user, loading } = useAuth()
  if (!loading && user) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/student'} replace />
  }
  return <LoginPage portalMode={portalMode} theme={theme} onToggleTheme={onToggleTheme} />
}

export default function App() {
  const { theme, toggleTheme } = useTheme()

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route
            path="/login"
            element={
              <Navigate to={isStudentHost() ? '/student/login' : '/admin/login'} replace />
            }
          />
          <Route
            path="/admin/login"
            element={
              <LoginGuard portalMode="admin" theme={theme} onToggleTheme={toggleTheme} />
            }
          />
          <Route
            path="/student/login"
            element={
              <LoginGuard portalMode="student" theme={theme} onToggleTheme={toggleTheme} />
            }
          />
          <Route path="/gate" element={<GateMonitorPage />} />

          <Route element={<ProtectedRoute allowedRole="admin" />}>
            <Route
              path="/admin/*"
              element={<AdminPortal theme={theme} onToggleTheme={toggleTheme} />}
            />
          </Route>

          <Route element={<ProtectedRoute allowedRole="student" />}>
            <Route
              path="/student/*"
              element={<StudentPortal theme={theme} onToggleTheme={toggleTheme} />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
