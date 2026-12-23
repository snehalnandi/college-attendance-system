import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Radio,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AttendanceTrendChart } from '../../components/charts/AttendanceTrendChart'
import { fetchAdminDashboard } from '../../services/reportApi'
import type { AdminDashboardResponse } from '../../types/reports'

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasLoadedRef = useRef(false)

  const loadDashboard = useCallback(async () => {
    if (hasLoadedRef.current) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const res = await fetchAdminDashboard()
      setData(res)
      hasLoadedRef.current = true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard metrics.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-2xl border"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
          ))}
        </div>
        <div
          className="h-64 animate-pulse rounded-2xl border"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
        />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border p-5 text-xs"
        style={{
          backgroundColor: 'var(--cell-absent-bg)',
          borderColor: 'var(--cell-absent-bar)',
          color: 'var(--cell-absent-ink)',
        }}
      >
        <p className="font-semibold">{error ?? 'Dashboard data unavailable.'}</p>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="mt-3 rounded-full border px-3 py-1 font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          Retry
        </button>
      </div>
    )
  }

  const { overview, active_sessions, trend, subject_standings, at_risk_students, recent_activity } = data
  const belowGoal = overview.overall_attendance_pct < overview.threshold_pct

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{overview.college_name}</h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Live overview across finalized roll calls · Required attendance threshold:{' '}
            <span className="font-mono font-semibold tabular-nums">{overview.threshold_pct}%</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/admin/control-centre"
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Open Control Centre</span>
          </Link>
        </div>
      </div>

      {/* 4 Overview Stat Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>Enrolled Students</span>
            <Users className="h-4 w-4" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {overview.active_students}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {overview.inactive_students} inactive account{overview.inactive_students === 1 ? '' : 's'}
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>Overall Attendance</span>
            <BarChart3 className="h-4 w-4" />
          </div>
          <div
            className="mt-2 font-mono text-2xl font-bold tabular-nums"
            style={{ color: belowGoal ? 'var(--cell-absent-ink)' : 'var(--status-ok-ink)' }}
          >
            {overview.overall_attendance_pct}%
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Closed sessions · Goal ≥ {overview.threshold_pct}%
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>Today&apos;s Roll Call</span>
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {Number(overview.today_present)}{' '}
            <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
              present
            </span>
          </div>
          <div className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
            {overview.today_sessions} session{overview.today_sessions === 1 ? '' : 's'} today ·{' '}
            {Number(overview.today_absent)} absent
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>Below {overview.threshold_pct}% Threshold</span>
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div
            className="mt-2 font-mono text-2xl font-bold tabular-nums"
            style={{
              color: overview.at_risk_count > 0 ? 'var(--cell-absent-ink)' : 'var(--status-ok-ink)',
            }}
          >
            {overview.at_risk_count}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {overview.at_risk_count > 0
              ? 'Students needing attendance follow-up'
              : 'All evaluated students clear'}
          </div>
        </div>
      </div>

      {/* Active Sessions Callout */}
      {active_sessions.length > 0 && (
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-bold uppercase tracking-wide">
                {active_sessions.length} Active Session{active_sessions.length === 1 ? '' : 's'} Live
              </span>
              <span className="font-mono tabular-nums">
                {active_sessions
                  .map((s) => `${s.subject_code} (${s.present_count}/${s.enrolled_count})`)
                  .join(' · ')}
              </span>
            </div>
            <Link to="/admin/control-centre" className="inline-flex items-center gap-1 text-xs font-bold underline">
              Manage Live Roll Call <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      )}

      {/* Middle Grid: Trend Chart + Subject Standings */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section
          className="lg:col-span-2 rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold">Closed Session Attendance Trend</h3>
            <Link to="/admin/reports" className="text-xs font-semibold underline" style={{ color: 'var(--ink-muted)' }}>
              Full Reports →
            </Link>
          </div>
          <AttendanceTrendChart points={trend} thresholdPct={overview.threshold_pct} />
        </section>

        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="text-sm font-bold">Subject Standings</h3>
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Finalized attendance by course
          </p>

          <div className="mt-4 space-y-3.5">
            {subject_standings.map((sub) => {
              const hasClosed = sub.closed_sessions > 0
              const low = hasClosed && sub.attendance_pct < overview.threshold_pct
              return (
                <div key={sub.id} className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate font-semibold">
                      <span className="font-mono mr-1.5">{sub.subject_code}</span>
                      <span style={{ color: 'var(--ink-secondary)' }}>{sub.subject_name}</span>
                    </div>
                    <span className="shrink-0 font-mono font-bold tabular-nums">
                      {hasClosed ? `${sub.attendance_pct}%` : '—'}
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${hasClosed ? Math.min(100, sub.attendance_pct) : 0}%`,
                        backgroundColor: low ? 'var(--cell-absent-bar)' : 'var(--cta-bg)',
                      }}
                    />
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {sub.closed_sessions} closed session{sub.closed_sessions === 1 ? '' : 's'}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      {/* Bottom Grid: At-Risk Students + Recent Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Students Below {overview.threshold_pct}%</h3>
            <Link to="/admin/students" className="text-xs font-semibold underline" style={{ color: 'var(--ink-muted)' }}>
              Directory →
            </Link>
          </div>

          {at_risk_students.length === 0 ? (
            <p className="mt-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
              No students are currently below {overview.threshold_pct}% across finalized sessions.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {at_risk_students.map((st) => (
                <Link
                  key={st.id}
                  to={`/admin/students/${st.id}`}
                  className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold mr-2">{st.roll_number}</span>
                    <span className="font-semibold">{st.full_name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums font-mono">
                    <span style={{ color: 'var(--ink-muted)' }}>
                      {st.attended}/{st.eligible}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: 'var(--cell-absent-bg)',
                        color: 'var(--cell-absent-ink)',
                      }}
                    >
                      {st.pct}%
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Audit Activity</h3>
            <Link to="/admin/audit-logs" className="text-xs font-semibold underline" style={{ color: 'var(--ink-muted)' }}>
              Full Audit Trail →
            </Link>
          </div>

          {recent_activity.length === 0 ? (
            <p className="mt-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
              No audit log entries recorded yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {recent_activity.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold">{item.action}</span>
                    <span className="ml-2" style={{ color: 'var(--ink-muted)' }}>
                      by {item.actor_name}
                    </span>
                    {item.reason && (
                      <div className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {item.reason}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {item.created_at}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
