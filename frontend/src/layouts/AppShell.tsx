import {
  Activity,
  BarChart3,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  DoorOpen,
  History,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Plus,
  QrCode,
  Search,
  Settings,
  Sun,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import type { ThemeMode } from '../hooks/useTheme'
import type { AuthUser } from '../types/auth'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Attendance', icon: CalendarCheck, end: true },
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutGrid },
  { to: '/admin/control-centre', label: 'Control Centre', icon: QrCode },
  { to: '/admin/gate', label: 'Gate Entry / Exit', icon: DoorOpen },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ClipboardList },
]

const STUDENT_NAV: NavItem[] = [
  { to: '/student', label: 'Home', icon: Home, end: true },
  { to: '/student/punch', label: 'Punch Attendance', icon: QrCode },
  { to: '/student/gate-punch', label: 'College Entry / Exit', icon: DoorOpen },
  { to: '/student/history', label: 'History', icon: History },
  { to: '/student/profile', label: 'Profile', icon: User },
]

interface AppShellProps {
  title: string
  subtitle: string
  user: AuthUser
  onLogout: () => Promise<void>
  theme: ThemeMode
  onToggleTheme: () => void
  searchQuery?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  children: ReactNode
}

export function AppShell({
  title,
  subtitle,
  user,
  onLogout,
  theme,
  onToggleTheme,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Search student or roll...',
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const navItems = user.role === 'admin' ? ADMIN_NAV : STUDENT_NAV
  const initials = user.full_name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && onSearchChange) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onSearchChange])

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <div className="mb-7 flex items-center justify-between">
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
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p
          className="mb-3 px-2 text-[11px] font-medium uppercase tracking-wider"
          style={{ color: 'var(--ink-muted)' }}
        >
          {user.role === 'admin' ? 'Main Menu' : 'Student Portal'}
        </p>

        <nav className="space-y-1" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors"
              style={({ isActive }) => ({
                color: isActive ? 'var(--ink-primary)' : 'var(--ink-muted)',
                fontWeight: isActive ? 600 : 500,
                backgroundColor: isActive ? 'var(--bg-subtle)' : 'transparent',
              })}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div
          className="mt-6 rounded-2xl p-4 text-center border"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {user.role === 'admin' ? (
            <>
              <div className="mb-2.5 flex justify-center -space-x-2">
                {['AR', 'PS', 'KR'].map((tag, idx) => (
                  <span
                    key={tag}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 text-[11px] font-semibold"
                    style={{
                      borderColor: 'var(--bg-surface)',
                      backgroundColor: idx === 1 ? 'var(--cta-bg)' : 'var(--bg-surface)',
                      color: idx === 1 ? 'var(--cta-ink)' : 'var(--ink-primary)',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <p className="text-xs font-semibold leading-snug">
                Quick Start Live
                <br />
                Attendance Session
              </p>
              <NavLink
                to="/admin/control-centre"
                onClick={() => setMobileOpen(false)}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Open Session</span>
              </NavLink>
            </>
          ) : (
            <>
              <p className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                {user.student?.roll_number ?? 'Student'}
              </p>
              <p className="mt-1 text-xs font-semibold leading-snug">
                Ready to punch
                <br />
                today&apos;s lecture?
              </p>
              <NavLink
                to="/student/punch"
                onClick={() => setMobileOpen(false)}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Scan QR</span>
              </NavLink>
            </>
          )}
        </div>
      </div>

      <div
        className="space-y-1 pt-4 border-t"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        {user.role === 'admin' && (
          <NavLink
            to="/admin/settings"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium"
            style={({ isActive }) => ({
              color: isActive ? 'var(--ink-primary)' : 'var(--ink-muted)',
              backgroundColor: isActive ? 'var(--bg-subtle)' : 'transparent',
            })}
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </NavLink>
        )}

        <button
          type="button"
          onClick={() => void onLogout()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors cursor-pointer hover:opacity-80"
          style={{ color: 'var(--ink-muted)' }}
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div
      className="min-h-screen p-2 sm:p-4 lg:p-5 pb-20 md:pb-5"
      style={{ backgroundColor: 'var(--bg-outer)' }}
    >
      <div className="mx-auto flex max-w-[1440px] gap-4">
        <aside
          className="hidden lg:block w-[238px] shrink-0 rounded-[20px] border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {sidebarContent}
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside
              className="relative z-10 w-[260px] max-w-[85vw] h-full overflow-y-auto"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              {sidebarContent}
            </aside>
          </div>
        )}

        <main
          className="min-w-0 flex-1 rounded-[20px] border p-4 sm:p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-xl border p-2 shrink-0"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">{title}</h1>
                <p className="text-xs truncate" style={{ color: 'var(--ink-muted)' }}>
                  {subtitle}
                </p>
              </div>
            </div>

            {onSearchChange && (
              <div
                className="order-3 w-full md:order-2 md:w-auto md:min-w-[290px] lg:min-w-[340px] flex items-center gap-2 rounded-full px-3.5 py-2 border"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                <input
                  ref={searchRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[color:var(--ink-muted)]"
                  aria-label={searchPlaceholder}
                />
                <kbd
                  className="hidden sm:inline-flex shrink-0 whitespace-nowrap items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium tabular-nums border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  Ctrl K
                </kbd>
              </div>
            )}

            <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
                aria-label="Toggle Light/Dark theme"
              >
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>

              <div
                className="flex items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-3"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
                >
                  {initials || 'U'}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold">{user.full_name}</div>
                  <div className="text-[10px] capitalize" style={{ color: 'var(--ink-muted)' }}>
                    {user.role === 'admin'
                      ? 'Teacher / Admin'
                      : `${user.student?.roll_number ?? 'Student'}`}
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
              </div>

              <button
                type="button"
                onClick={() => void onLogout()}
                className="flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-85 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
                aria-label="Log Out"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>Log Out</span>
              </button>
            </div>
          </header>

          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar for Student Portal */}
      {user.role === 'student' && (
        <nav
          aria-label="Student mobile navigation"
          className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t py-1.5 md:hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {STUDENT_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium"
              style={({ isActive }) => ({
                color: isActive ? 'var(--ink-primary)' : 'var(--ink-muted)',
                fontWeight: isActive ? 700 : 500,
              })}
            >
              <Icon className="h-4 w-4" />
              <span>
                {label === 'Punch Attendance'
                  ? 'Class QR'
                  : label === 'College Entry / Exit'
                    ? 'Entry/Exit'
                    : label}
              </span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
