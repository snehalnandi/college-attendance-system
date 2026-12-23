import { CalendarCheck2, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchStudentOverview } from '../../services/reportApi'
import type { StudentPortalOverviewData, StudentSubjectSummary } from '../../types/reports'

export function StudentHistoryPage() {
  const [data, setData] = useState<StudentPortalOverviewData | null>(null)
  const [subjectOptions, setSubjectOptions] = useState<StudentSubjectSummary[]>([])
  const [subjectId, setSubjectId] = useState(0)
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasLoadedRef = useRef(false)

  const loadHistory = useCallback(async () => {
    if (hasLoadedRef.current) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const res = await fetchStudentOverview({ subjectId, status: statusFilter })
      setData({ overall: res.overall, subjects: res.subjects, history: res.history })
      setSubjectOptions((prev) => (prev.length > 0 ? prev : res.subjects))
      hasLoadedRef.current = true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load attendance history.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [subjectId, statusFilter])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  const renderStatusPill = (sessionStatus: string, status: string | null) => {
    if (sessionStatus === 'cancelled') {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--cell-holiday-bg)', color: 'var(--cell-holiday-ink)' }}
        >
          Cancelled · Excluded
        </span>
      )
    }
    if (status === 'present') {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--cell-present-bg)', color: 'var(--cell-present-ink)' }}
        >
          On time
        </span>
      )
    }
    if (status === 'late') {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--cell-late-bg)', color: 'var(--cell-late-ink)' }}
        >
          Late
        </span>
      )
    }
    if (status === 'absent') {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--cell-absent-bg)', color: 'var(--cell-absent-ink)' }}
        >
          Absent
        </span>
      )
    }
    if (status === 'excused') {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--cell-holiday-bg)', color: 'var(--cell-holiday-ink)' }}
        >
          Excused
        </span>
      )
    }
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
        style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn-ink)' }}
      >
        Live · Pending
      </span>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header + Filters */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarCheck2 className="h-4 w-4" />
            <div>
              <h2 className="text-sm font-bold">Attendance Ledger &amp; History</h2>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {data
                  ? `Finalized standing: ${data.overall.attended}/${data.overall.eligible} (${
                      data.overall.pct !== null ? `${data.overall.pct}%` : '—'
                    }) · Required ≥ ${data.overall.threshold_pct}%`
                  : 'Loading personal attendance calculations...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter by subject"
              value={subjectId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="rounded-xl border px-3 py-1.5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <option value={0}>All Subjects</option>
              {subjectOptions.map((sub) => (
                <option key={sub.subject_id} value={sub.subject_id}>
                  {sub.subject_code} · {sub.subject_name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by attendance status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border px-3 py-1.5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="all">All Statuses</option>
              <option value="present">On time (Present)</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
              <option value="excused">Excused</option>
              <option value="cancelled">Cancelled Sessions</option>
            </select>

            <button
              type="button"
              onClick={() => void loadHistory()}
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border p-4 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          {error}
        </div>
      )}

      {loading && !data ? (
        <div
          className="h-44 animate-pulse rounded-2xl border"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
        />
      ) : data && data.history.length === 0 ? (
        <div
          className="rounded-2xl border p-6 text-center text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
        >
          No attendance sessions match your selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          {/* Mobile stacked cards (< 768px) */}
          <div className="space-y-3 md:hidden">
            {data?.history.map((row) => (
              <div
                key={row.session_id}
                className="rounded-2xl border p-4 text-xs space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {row.session_date}
                    </div>
                    <div className="mt-0.5 font-semibold">
                      <span className="font-mono mr-1.5">{row.subject_code}</span>
                      {row.subject_name}
                    </div>
                  </div>
                  <div className="shrink-0">{renderStatusPill(row.session_status, row.attendance_status)}</div>
                </div>
                {row.topic && (
                  <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Topic: {row.topic}
                  </div>
                )}
                {(row.punch_time || row.punch_method || row.remarks) && (
                  <div
                    className="rounded-xl border px-3 py-2 text-[11px] space-y-0.5"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                  >
                    {(row.punch_time || row.punch_method) && (
                      <div className="font-mono tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                        {row.punch_time ? `${row.punch_time} · ${row.punch_method ?? ''}` : row.punch_method}
                      </div>
                    )}
                    {row.remarks && <div>Remarks: {row.remarks}</div>}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop tabular ledger (>= 768px) */}
          <div
            className="hidden md:block overflow-x-auto rounded-2xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-hairline)' }}>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Subject &amp; Topic</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Punch Detail</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {data?.history.map((row) => (
                  <tr key={row.session_id} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">{row.session_date}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">
                        <span className="font-mono mr-1.5">{row.subject_code}</span>
                        {row.subject_name}
                      </div>
                      {row.topic && (
                        <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {row.topic}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {renderStatusPill(row.session_status, row.attendance_status)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {row.punch_time ? `${row.punch_time} · ${row.punch_method ?? ''}` : row.punch_method ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {row.remarks ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
