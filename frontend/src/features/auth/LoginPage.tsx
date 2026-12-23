import {
  Activity,
  AlertCircle,
  Database,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ThemeMode } from '../../hooks/useTheme'
import { ApiRequestError } from '../../lib/apiClient'
import { useAuth } from './AuthContext'

interface LoginPageProps {
  portalMode: 'admin' | 'student'
  theme: ThemeMode
  onToggleTheme: () => void
}

export function LoginPage({ portalMode, theme, onToggleTheme }: LoginPageProps) {
  const { login, dbConfigured, authError } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wrongTabTarget, setWrongTabTarget] = useState<'admin' | 'student' | null>(null)

  useEffect(() => {
    setError(null)
    setWrongTabTarget(null)
  }, [portalMode])

  const isStudent = portalMode === 'student'

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setWrongTabTarget(null)
    setSubmitting(true)
    try {
      const user = await login(email, password, portalMode)
      navigate(user.role === 'admin' ? '/admin' : '/student', { replace: true })
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'WRONG_LOGIN_TAB') {
        setWrongTabTarget(isStudent ? 'admin' : 'student')
      }
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col justify-between p-4 sm:p-6"
      style={{ backgroundColor: 'var(--bg-outer)' }}
    >
      <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            <Activity className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight">CampusAttend</span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
          aria-label="Toggle Light/Dark theme"
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto my-8 w-full max-w-[440px]">
        <div
          className="rounded-[24px] border p-6 sm:p-8"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl border p-1.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
            role="navigation"
            aria-label="Select login portal"
          >
            <Link
              to="/student/login"
              className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors"
              style={
                isStudent
                  ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                  : { color: 'var(--ink-muted)' }
              }
            >
              <GraduationCap className="h-3.5 w-3.5 shrink-0" />
              <span>Student</span>
            </Link>
            <Link
              to="/admin/login"
              className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors"
              style={
                !isStudent
                  ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                  : { color: 'var(--ink-muted)' }
              }
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Administration / Teacher</span>
            </Link>
          </div>

          <div className="mb-6">
            <span
              className="inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--ink-muted)',
              }}
            >
              {isStudent ? 'Student Attendance Portal' : 'Administration / Teacher Console'}
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight">
              {isStudent ? 'Student Sign In' : 'Teacher & Admin Sign In'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {isStudent
                ? 'Sign in with your institute student email to punch QR attendance and track your records.'
                : 'Sign in with your faculty or administrator credentials to manage sessions, students, and reports.'}
            </p>
          </div>

          {!dbConfigured && (
            <div
              className="mb-5 rounded-xl border p-3.5 text-xs"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--status-warn-ink)',
              }}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Database className="h-4 w-4 shrink-0" />
                <span>MySQL Database Setup Required</span>
              </div>
              <p className="mt-1 leading-relaxed opacity-90">
                Run <code className="font-mono font-semibold">php backend/scripts/setup_local.php</code>{' '}
                in your terminal with your MySQL root password to create the tables, admin user,
                and <code className="font-mono">backend/.env</code>.
              </p>
            </div>
          )}

          {(error || authError) && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2 rounded-xl border p-3 text-xs"
              style={{
                backgroundColor: 'var(--cell-absent-bg)',
                borderColor: 'var(--cell-absent-bar)',
                color: 'var(--cell-absent-ink)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>{error ?? authError}</p>
                {wrongTabTarget && (
                  <Link
                    to={wrongTabTarget === 'admin' ? '/admin/login' : '/student/login'}
                    className="inline-block font-semibold underline"
                  >
                    {wrongTabTarget === 'admin'
                      ? 'Go to Administration / Teacher Login'
                      : 'Go to Student Login'}
                  </Link>
                )}
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold">
                {isStudent ? 'Student Email Address' : 'Teacher / Admin Email Address'}
              </label>
              <div
                className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Mail className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isStudent ? 'student01@campusattend.local' : 'admin@campusattend.local'}
                  className="w-full bg-transparent text-sm outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold">
                Password
              </label>
              <div
                className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Lock className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full bg-transparent text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="shrink-0 p-0.5 cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full py-3 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
            >
              {submitting
                ? 'Signing in...'
                : isStudent
                  ? 'Sign In to Student Portal'
                  : 'Sign In to Administration / Teacher'}
            </button>
          </form>

          <p
            className="mt-5 border-t pt-4 text-[11px] leading-relaxed"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
          >
            Accounts are provisioned securely by your college administrator. Public signup is
            disabled to protect attendance integrity.
          </p>
        </div>
      </div>

      <footer className="text-center text-[11px]" style={{ color: 'var(--ink-muted)' }}>
        CampusAttend · Teacher Host: <code className="font-mono">127.0.0.1:5173/admin/login</code> ·
        Student Host: <code className="font-mono">localhost:5174/student/login</code>
      </footer>
    </div>
  )
}
