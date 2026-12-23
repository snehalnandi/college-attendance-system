import { Calendar, CheckCircle2, Edit2, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ActionPill, StatusLegendPill } from '../../components/ui/ActionPill'
import {
  correctAttendanceRecord,
  fetchAttendanceMatrix,
} from '../../services/attendanceApi'
import type {
  MatrixCellData,
  MatrixResponse,
  MatrixSessionCol,
  MatrixStudentRow,
} from '../../types/attendance'

interface CorrectionTarget {
  student: MatrixStudentRow
  session: MatrixSessionCol
  cell: MatrixCellData
}

function cellAppearance(status: MatrixCellData['status']) {
  switch (status) {
    case 'present':
      return {
        label: 'On time',
        style: { backgroundColor: 'var(--cell-present-bg)', color: 'var(--cell-present-ink)' },
      }
    case 'late':
      return {
        label: 'Late',
        style: {
          backgroundColor: 'var(--cell-late-bg)',
          color: 'var(--cell-late-ink)',
          borderLeft: '3px solid var(--cell-late-bar)',
        },
      }
    case 'absent':
      return {
        label: 'Absent',
        style: {
          backgroundColor: 'var(--cell-absent-bg)',
          color: 'var(--cell-absent-ink)',
          borderLeft: '3px solid var(--cell-absent-bar)',
        },
      }
    case 'excused':
      return {
        label: 'Excused',
        style: { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' },
      }
    case 'cancelled':
      return {
        label: 'Cancelled',
        style: { backgroundColor: 'var(--cell-holiday-bg)', color: 'var(--cell-holiday-ink)' },
      }
    case 'pending':
      return {
        label: 'Pending',
        style: { backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-muted)' },
      }
    default:
      return {
        label: '—',
        style: { backgroundColor: 'transparent', color: 'var(--ink-muted)' },
      }
  }
}

export function AttendanceMatrixPage({ searchQuery }: { searchQuery: string }) {
  const [data, setData] = useState<MatrixResponse | null>(null)
  const [classId, setClassId] = useState<number>(0)
  const [subjectId, setSubjectId] = useState<number>(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)

  const [target, setTarget] = useState<CorrectionTarget | null>(null)
  const [newStatus, setNewStatus] = useState<'present' | 'late' | 'absent' | 'excused'>('present')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const hasLoadedRef = useRef(false)

  const loadMatrix = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true)
    setError(null)
    try {
      const res = await fetchAttendanceMatrix({
        classId,
        subjectId,
        search: searchQuery,
      })
      setData(res)
      hasLoadedRef.current = true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load attendance matrix.')
    } finally {
      setLoading(false)
    }
  }, [classId, subjectId, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => {
      void loadMatrix()
    }, 150)
    return () => clearTimeout(t)
  }, [loadMatrix])

  const openCorrection = (
    student: MatrixStudentRow,
    session: MatrixSessionCol,
    cell: MatrixCellData,
  ) => {
    if (session.status === 'cancelled') return
    setTarget({ student, session, cell })
    const initial =
      cell.status === 'present' || cell.status === 'late' || cell.status === 'absent' || cell.status === 'excused'
        ? cell.status
        : 'present'
    setNewStatus(initial)
    setReason(cell.remarks ?? '')
    setModalError(null)
  }

  const handleSaveCorrection = async (e: FormEvent) => {
    e.preventDefault()
    if (!target) return
    setModalError(null)
    setSaving(true)
    try {
      await correctAttendanceRecord({
        session_id: target.session.id,
        student_id: target.student.id,
        attendance_status: newStatus,
        reason,
      })
      setBanner(
        `Updated ${target.student.full_name} (${target.student.roll_number}) on ${target.session.subject_code} to '${newStatus}' (Audit logged).`,
      )
      setTarget(null)
      await loadMatrix()
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Correction failed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Signature Toolbar matching uploaded reference screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ActionPill variant="primary" onClick={() => void loadMatrix()}>
            <Calendar className="h-3.5 w-3.5" />
            <span className="tabular-nums">
              {data?.sessions.length
                ? `Latest ${data.sessions.length} Session(s)`
                : 'No Sessions Yet'}
            </span>
          </ActionPill>

          <select
            aria-label="Filter matrix by class"
            value={classId || data?.selected_class_id || 0}
            onChange={(e) => {
              setClassId(Number(e.target.value))
              setSubjectId(0)
            }}
            className="rounded-full border px-3.5 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {(data?.classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter matrix by subject"
            value={subjectId}
            onChange={(e) => setSubjectId(Number(e.target.value))}
            className="rounded-full border px-3.5 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <option value={0}>All Subjects</option>
            {(data?.subjects ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.subject_code} · {s.subject_name}
              </option>
            ))}
          </select>
        </div>

        {/* Real DB-backed Status Summary Legend Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <StatusLegendPill
            dotColor="var(--dot-holiday)"
            label={`Cancelled ${data?.summary.cancelled_count ?? 0}`}
          />
          <StatusLegendPill
            dotColor="var(--dot-present)"
            label={`Present ${data?.summary.present_pct ?? 0}%`}
          />
          <StatusLegendPill
            dotColor="var(--dot-late)"
            label={`Late ${data?.summary.late_pct ?? 0}%`}
          />
          <StatusLegendPill
            dotColor="var(--dot-absent)"
            label={`Absent ${data?.summary.absent_pct ?? 0}%`}
          />
        </div>
      </div>

      {banner && (
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="underline font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadMatrix()}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
        Click any student cell in an active or closed session to manually correct attendance (requires audit reason).
      </p>

      {/* Live MySQL Matrix Grid */}
      <div
        className="overflow-x-auto rounded-2xl border"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
              <th className="py-3.5 px-4 font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Student Profile
              </th>
              {(data?.sessions ?? []).length === 0 ? (
                <th className="py-3.5 px-4 text-center font-normal" style={{ color: 'var(--ink-muted)' }}>
                  Open Control Centre to run your first session
                </th>
              ) : (
                data?.sessions.map((sess) => (
                  <th
                    key={sess.id}
                    className="py-3 px-3 text-center font-semibold"
                    style={
                      sess.status === 'cancelled'
                        ? { backgroundColor: 'var(--cell-holiday-bg)' }
                        : undefined
                    }
                  >
                    <div className="font-mono text-xs font-bold tabular-nums">
                      {sess.session_date.slice(5)} · {sess.subject_code}
                    </div>
                    <div className="text-[10px] font-normal uppercase" style={{ color: 'var(--ink-muted)' }}>
                      #{sess.id} · {sess.status}
                    </div>
                  </th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td colSpan={Math.max(2, (data?.sessions.length ?? 0) + 1)} className="p-3.5">
                    <div className="h-5 animate-pulse rounded-lg" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                  </td>
                </tr>
              ))
            ) : (data?.students ?? []).length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(2, (data?.sessions.length ?? 0) + 1)}
                  className="py-10 text-center text-xs"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  No students match your search filter.
                </td>
              </tr>
            ) : (
              data?.students.map((stu) => {
                const initials = stu.full_name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((n) => n[0]?.toUpperCase() ?? '')
                  .join('')
                return (
                  <tr
                    key={stu.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--ink-primary)',
                          }}
                        >
                          {initials}
                        </span>
                        <div>
                          <div className="font-semibold">{stu.full_name}</div>
                          <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                            {stu.roll_number}
                            {stu.enrollment_status === 'inactive' ? ' · Inactive' : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    {data.sessions.length === 0 ? (
                      <td className="py-3 px-4 text-center" style={{ color: 'var(--ink-muted)' }}>
                        —
                      </td>
                    ) : (
                      data.sessions.map((sess) => {
                        const cell = stu.cells[String(sess.id)] ?? {
                          status: 'none',
                          remarks: null,
                          punch_method: null,
                        }
                        const app = cellAppearance(cell.status)
                        const clickable = sess.status !== 'cancelled'
                        return (
                          <td
                            key={`${stu.id}-${sess.id}`}
                            className="border-l p-0"
                            style={{
                              borderLeftColor: 'var(--bg-surface)',
                              ...app.style,
                            }}
                          >
                            <button
                              type="button"
                              disabled={!clickable}
                              onClick={() => openCorrection(stu, sess, cell)}
                              className={`group w-full py-2.5 px-2 text-center transition-opacity ${
                                clickable ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                              }`}
                              title={clickable ? 'Click to correct attendance' : 'Cancelled session'}
                            >
                              <div className="inline-flex items-center gap-1 font-medium leading-tight">
                                <span>{app.label}</span>
                                {clickable && (
                                  <Edit2 className="h-2.5 w-2.5 opacity-0 group-hover:opacity-70" />
                                )}
                              </div>
                              {cell.remarks && (
                                <div className="mt-0.5 truncate max-w-[125px] mx-auto text-[10px] opacity-80">
                                  ({cell.remarks})
                                </div>
                              )}
                            </button>
                          </td>
                        )
                      })
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Manual Attendance Correction Modal */}
      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="corr-modal-title"
            className="w-full max-w-md rounded-[20px] border p-6"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 id="corr-modal-title" className="text-base font-bold">
                  Correct Attendance Record
                </h2>
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {target.student.full_name} ({target.student.roll_number}) · {target.session.subject_code} (
                  {target.session.session_date})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTarget(null)}
                className="rounded-full p-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--cell-absent-bg)',
                  borderColor: 'var(--cell-absent-bar)',
                  color: 'var(--cell-absent-ink)',
                }}
              >
                {modalError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveCorrection(e)} className="space-y-4">
              <div>
                <label htmlFor="corr-status" className="mb-1 block text-xs font-semibold">
                  Updated Attendance Status
                </label>
                <select
                  id="corr-status"
                  value={newStatus}
                  onChange={(e) =>
                    setNewStatus(e.target.value as 'present' | 'late' | 'absent' | 'excused')
                  }
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <option value="present">Present (On time)</option>
                  <option value="late">Late</option>
                  <option value="excused">Excused (Medical / Official Duty)</option>
                  <option value="absent">Absent</option>
                </select>
              </div>

              <div>
                <label htmlFor="corr-reason" className="mb-1 block text-xs font-semibold">
                  Mandatory Audit Reason (min 5 characters)
                </label>
                <textarea
                  id="corr-reason"
                  rows={3}
                  required
                  minLength={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Medical leave note verified / Phone failed in class"
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full px-5 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
                >
                  {saving ? 'Saving...' : 'Save & Log Audit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
