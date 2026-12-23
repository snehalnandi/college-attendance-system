import { Download, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { buildReportCsvUrl, fetchReport } from '../../services/reportApi'
import type {
  DailyReportRow,
  MonthlyReportRow,
  ReportResponse,
  ReportType,
  StudentReportRow,
  SubjectReportRow,
} from '../../types/reports'

const REPORT_TABS: Array<{ id: ReportType; label: string }> = [
  { id: 'student', label: 'Student-wise Overall' },
  { id: 'monthly', label: 'Monthly Report' },
  { id: 'subject', label: 'Subject-wise Summary' },
  { id: 'daily', label: 'Daily Sessions' },
]

export function ReportsPage() {
  const todayStr = new Date().toISOString().slice(0, 10)
  const monthStr = todayStr.slice(0, 7)

  const [reportType, setReportType] = useState<ReportType>('student')
  const [classId, setClassId] = useState<number>(0)
  const [date, setDate] = useState<string>(todayStr)
  const [month, setMonth] = useState<string>(monthStr)
  const [subjectId, setSubjectId] = useState<number>(0)

  const [report, setReport] = useState<ReportResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasLoadedRef = useRef(false)

  const loadReport = useCallback(async () => {
    if (hasLoadedRef.current) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const res = await fetchReport({
        type: reportType,
        classId,
        date,
        month,
        subjectId,
      })
      setReport(res)
      if (classId === 0 && res.selected_class_id > 0) {
        setClassId(res.selected_class_id)
      }
      hasLoadedRef.current = true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [reportType, classId, date, month, subjectId])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const csvUrl = buildReportCsvUrl({
    type: reportType,
    classId: classId || report?.selected_class_id,
    date,
    month,
    subjectId,
  })

  return (
    <div className="space-y-5">
      {/* Header + Export Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Attendance Reports &amp; Exports</h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Calculated strictly from finalized closed sessions · Excel-safe UTF-8 CSV export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReport()}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <a
            href={csvUrl}
            download
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV (Excel)</span>
          </a>
        </div>
      </div>

      {/* Report Tabs + Contextual Filters */}
      <section
        className="rounded-2xl border p-4 space-y-3"
        style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {REPORT_TABS.map((tab) => {
            const active = reportType === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportType(tab.id)}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                style={
                  active
                    ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--ink-secondary)',
                        border: '1px solid var(--border-hairline)',
                      }
                }
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {report && report.classes.length > 0 && (
            <select
              aria-label="Select Class"
              value={classId || report.selected_class_id}
              onChange={(e) => {
                setClassId(Number(e.target.value))
                setSubjectId(0)
              }}
              className="rounded-xl border px-3 py-1.5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              {report.classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.academic_year})
                </option>
              ))}
            </select>
          )}

          {reportType === 'daily' && (
            <input
              type="date"
              aria-label="Report Date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border px-3 py-1.5 font-mono"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            />
          )}

          {reportType === 'monthly' && (
            <>
              <input
                type="month"
                aria-label="Report Month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-xl border px-3 py-1.5 font-mono"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              />
              <select
                aria-label="Subject Filter"
                value={subjectId}
                onChange={(e) => setSubjectId(Number(e.target.value))}
                className="rounded-xl border px-3 py-1.5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <option value={0}>All Subjects</option>
                {report?.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.subject_code} · {sub.subject_name}
                  </option>
                ))}
              </select>
            </>
          )}

          {report && (
            <span className="ml-auto font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {report.rows.length} row{report.rows.length === 1 ? '' : 's'} · Threshold {report.threshold_pct}%
            </span>
          )}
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

      {loading && !report ? (
        <div
          className="h-56 animate-pulse rounded-2xl border"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
        />
      ) : report && report.rows.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-muted)',
          }}
        >
          <FileSpreadsheet className="mx-auto mb-2 h-6 w-6" />
          No records available for the chosen filters.
        </div>
      ) : (
        <div
          className="overflow-x-auto rounded-2xl border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          {report?.type === 'daily' && (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-hairline)' }}>
                  <th className="px-4 py-3 font-semibold">Session</th>
                  <th className="px-4 py-3 font-semibold">Subject &amp; Topic</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Present</th>
                  <th className="px-4 py-3 font-semibold text-right">Late</th>
                  <th className="px-4 py-3 font-semibold text-right">Absent</th>
                  <th className="px-4 py-3 font-semibold text-right">Excused</th>
                </tr>
              </thead>
              <tbody>
                {(report.rows as DailyReportRow[]).map((row) => (
                  <tr key={row.session_id} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-mono tabular-nums">#{row.session_id} · {row.session_date}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold mr-1.5">{row.subject_code}</span>
                      {row.subject_name}
                      {row.topic && (
                        <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{row.topic}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-[11px]">{row.session_status}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.present_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.late_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.absent_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.excused_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {report?.type === 'subject' && (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-hairline)' }}>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold text-right">Closed Sessions</th>
                  <th className="px-4 py-3 font-semibold text-right">Cancelled</th>
                  <th className="px-4 py-3 font-semibold text-right">Attended Total</th>
                  <th className="px-4 py-3 font-semibold text-right">Eligible Total</th>
                  <th className="px-4 py-3 font-semibold text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody>
                {(report.rows as SubjectReportRow[]).map((row) => (
                  <tr key={row.subject_id} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-mono font-semibold">{row.subject_code}</td>
                    <td className="px-4 py-3 font-semibold">{row.subject_name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.closed_sessions}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.cancelled_sessions}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.attended_total)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.eligible_total)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {row.attendance_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(report?.type === 'monthly' || report?.type === 'student') && (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-hairline)' }}>
                  <th className="px-4 py-3 font-semibold">Roll No</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold text-right">Present</th>
                  <th className="px-4 py-3 font-semibold text-right">Late</th>
                  <th className="px-4 py-3 font-semibold text-right">Absent</th>
                  <th className="px-4 py-3 font-semibold text-right">Excused</th>
                  <th className="px-4 py-3 font-semibold text-right">Attended / Eligible</th>
                  <th className="px-4 py-3 font-semibold text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody>
                {(report.rows as Array<MonthlyReportRow | StudentReportRow>).map((row) => (
                  <tr key={row.student_id} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-mono font-semibold tabular-nums">{row.roll_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{row.full_name}</div>
                      <div className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {row.registration_number}
                        {row.enrollment_status === 'inactive' ? ' · Inactive' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.present_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.late_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.absent_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(row.excused_count)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {Number(row.attended_sessions)} / {Number(row.eligible_sessions)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <span
                        className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={
                          row.below_threshold
                            ? { backgroundColor: 'var(--cell-absent-bg)', color: 'var(--cell-absent-ink)' }
                            : { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                        }
                      >
                        {row.attendance_pct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
