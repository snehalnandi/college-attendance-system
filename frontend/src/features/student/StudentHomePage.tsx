import { ArrowRight, BarChart3, CheckCircle2, Clock, QrCode, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchStudentActiveSessions } from '../../services/attendanceApi'
import { fetchStudentOverview } from '../../services/reportApi'
import type { StudentActiveSession } from '../../types/attendance'
import type { AuthUser } from '../../types/auth'
import type { StudentPortalOverviewData } from '../../types/reports'

export function StudentHomePage({ user }: { user: AuthUser }) {
  const [sessions, setSessions] = useState<StudentActiveSession[]>([])
  const [overview, setOverview] = useState<StudentPortalOverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasLoadedRef = useRef(false)

  const load = useCallback(async () => {
    if (hasLoadedRef.current) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const [activeRes, overviewRes] = await Promise.all([
        fetchStudentActiveSessions(),
        fetchStudentOverview(),
      ])
      setSessions(activeRes.sessions)
      setOverview({
        overall: overviewRes.overall,
        subjects: overviewRes.subjects,
        history: overviewRes.history,
      })
      hasLoadedRef.current = true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch live class status.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const unpunchedLive = sessions.find((s) => !s.already_punched)
  const punchedLive = sessions.find((s) => s.already_punched)

  return (
    <div className="space-y-5">
      {/* Welcome Banner */}
      <section
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Welcome, {user.full_name}</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {user.student?.class_name} · Roll{' '}
              <span className="font-mono font-semibold">{user.student?.roll_number}</span> · Reg{' '}
              <span className="font-mono font-semibold">{user.student?.registration_number}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
            <span>Check Live Classes</span>
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          {error}
        </div>
      )}

      {/* Live Attendance Callout */}
      {unpunchedLive ? (
        <section
          className="rounded-[20px] border p-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--cta-bg)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
                style={{
                  backgroundColor: 'var(--status-ok-bg)',
                  color: 'var(--status-ok-ink)',
                }}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Class Live Now
              </span>
              <h3 className="mt-2 text-lg font-bold">
                {unpunchedLive.subject_name} ({unpunchedLive.subject_code})
              </h3>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Teacher: {unpunchedLive.teacher_name}
                {unpunchedLive.topic ? ` · ${unpunchedLive.topic}` : ''}
              </p>
            </div>

            <Link
              to="/student/punch"
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
            >
              <QrCode className="h-4 w-4" />
              <span>Scan QR to Punch</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      ) : punchedLive ? (
        <section
          className="rounded-[20px] border p-5"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 shrink-0" />
            <div>
              <div className="text-sm font-bold">
                Today&apos;s Live Class Punched: {punchedLive.subject_name} ({punchedLive.subject_code})
              </div>
              <div className="mt-0.5 font-mono text-xs tabular-nums">
                Status: {punchedLive.attendance_status?.toUpperCase()} · {punchedLive.punch_time} (
                {punchedLive.punch_method})
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section
          className="rounded-[20px] border p-6 text-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <Clock className="mx-auto mb-2 h-6 w-6" style={{ color: 'var(--ink-muted)' }} />
          <h3 className="text-sm font-bold">No Active Roll Call Right Now</h3>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
            When your teacher starts an attendance session, a punch banner appears right here.
          </p>
        </section>
      )}

      {/* Overall Standing + Subject Breakdown */}
      {overview && (
        <div className="space-y-4">
          <section
            className="rounded-2xl border p-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  <BarChart3 className="h-4 w-4" />
                  <span>Overall Finalized Attendance</span>
                </div>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-mono text-3xl font-bold tabular-nums">
                    {overview.overall.pct !== null ? `${overview.overall.pct}%` : '—'}
                  </span>
                  <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {overview.overall.attended} / {overview.overall.eligible} finalized sessions
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-2">
                <span
                  className="rounded-full px-3 py-1 text-xs font-bold"
                  style={
                    overview.overall.below_threshold
                      ? { backgroundColor: 'var(--cell-absent-bg)', color: 'var(--cell-absent-ink)' }
                      : { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                  }
                >
                  {overview.overall.pct === null
                    ? `Required ≥ ${overview.overall.threshold_pct}%`
                    : overview.overall.below_threshold
                      ? `Below ${overview.overall.threshold_pct}% Threshold`
                      : `On Track (≥ ${overview.overall.threshold_pct}%)`}
                </span>
                <Link
                  to="/student/history"
                  className="inline-flex items-center gap-1 text-xs font-semibold underline"
                >
                  View Full Attendance Ledger <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>

          <section
            className="rounded-2xl border p-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <h3 className="text-sm font-bold">Subject-wise Breakdown</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {overview.subjects.map((sub) => {
                const low = sub.pct !== null && sub.pct < overview.overall.threshold_pct
                return (
                  <div
                    key={sub.subject_id}
                    className="rounded-xl border p-3.5 text-xs space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate font-semibold">
                        <span className="font-mono mr-1.5">{sub.subject_code}</span>
                        {sub.subject_name}
                      </div>
                      <span
                        className="shrink-0 font-mono font-bold tabular-nums"
                        style={
                          low
                            ? { color: 'var(--cell-absent-ink)' }
                            : undefined
                        }
                      >
                        {sub.pct !== null ? `${sub.pct}%` : '—'}
                      </span>
                    </div>

                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${sub.pct !== null ? Math.min(100, sub.pct) : 0}%`,
                          backgroundColor: low ? 'var(--cell-absent-bar)' : 'var(--cta-bg)',
                        }}
                      />
                    </div>

                    <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {sub.eligible > 0
                        ? `${sub.attended} attended / ${sub.eligible} eligible sessions`
                        : 'No closed sessions yet'}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
