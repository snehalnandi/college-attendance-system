import { ArrowLeft, Edit2, UserCheck, UserX } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ActionPill } from '../../components/ui/ActionPill'
import { fetchStudentById, toggleStudentStatus } from '../../services/studentApi'
import type { StudentPortalOverviewData } from '../../types/reports'
import type {
  ClassOption,
  StudentAuditEntry,
  StudentRecord,
} from '../../types/students'
import { StudentFormModal } from './StudentFormModal'

export function StudentProfilePage() {
  const { id } = useParams()
  const studentId = Number(id)

  const [student, setStudent] = useState<StudentRecord | null>(null)
  const [classes, setClasses] = useState<ClassOption[]>([])
  const [auditLogs, setAuditLogs] = useState<StudentAuditEntry[]>([])
  const [attendance, setAttendance] = useState<StudentPortalOverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  const loadProfile = useCallback(async () => {
    if (!Number.isFinite(studentId) || studentId <= 0) {
      setError('Invalid student ID.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetchStudentById(studentId)
      setStudent(res.student)
      setAuditLogs(res.audit_logs)
      setClasses(res.classes)
      setAttendance(res.attendance)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load student profile.')
    } finally {
      setLoading(false)
    }
  }, [studentId])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  const handleToggle = async () => {
    if (!student) return
    const next = student.status === 'active' ? 'inactive' : 'active'
    const reason = window.prompt(
      `Enter reason to mark ${student.full_name} as ${next}:`,
      next === 'inactive' ? 'Deactivated by admin' : 'Reactivated by admin',
    )
    if (reason === null) return

    try {
      await toggleStudentStatus(student.id, next, reason)
      void loadProfile()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.')
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
        <div className="h-40 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
      </div>
    )
  }

  if (error || !student) {
    return (
      <div
        className="rounded-2xl border p-6 text-xs"
        style={{
          backgroundColor: 'var(--cell-absent-bg)',
          borderColor: 'var(--cell-absent-bar)',
          color: 'var(--cell-absent-ink)',
        }}
      >
        <p className="font-semibold">{error ?? 'Student not found.'}</p>
        <Link to="/admin/students" className="mt-3 inline-flex items-center gap-1.5 underline font-semibold">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Student Directory
        </Link>
      </div>
    )
  }

  const isActive = student.status === 'active'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/students"
          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Student Directory</span>
        </Link>

        <div className="flex flex-wrap gap-2">
          <ActionPill variant="secondary" onClick={() => setEditOpen(true)}>
            <Edit2 className="h-3.5 w-3.5" />
            <span>Edit Profile</span>
          </ActionPill>
          <ActionPill variant="primary" onClick={() => void handleToggle()}>
            {isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
            <span>{isActive ? 'Deactivate Student' : 'Reactivate Student'}</span>
          </ActionPill>
        </div>
      </div>

      <section
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{student.full_name}</h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {student.email} · {student.class_name} (Sem {student.semester})
            </p>
          </div>
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={
              isActive
                ? { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                : { backgroundColor: 'var(--cell-absent-bg)', color: 'var(--cell-absent-ink)' }
            }
          >
            {isActive ? 'Active Enrollment' : 'Inactive (Login & Punch Locked)'}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
            <div style={{ color: 'var(--ink-muted)' }}>Roll Number</div>
            <div className="mt-1 font-mono font-bold">{student.roll_number}</div>
          </div>
          <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
            <div style={{ color: 'var(--ink-muted)' }}>Registration No</div>
            <div className="mt-1 font-mono font-bold">{student.registration_number}</div>
          </div>
          <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
            <div style={{ color: 'var(--ink-muted)' }}>Enrolled On</div>
            <div className="mt-1 font-mono font-semibold">{student.enrolled_on}</div>
          </div>
          <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
            <div style={{ color: 'var(--ink-muted)' }}>Phone</div>
            <div className="mt-1 font-semibold">{student.phone ?? '—'}</div>
          </div>
        </div>
      </section>

      {attendance && (
        <section
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold">Attendance Standing</h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                Finalized sessions across enrolled subjects (Required ≥ {attendance.overall.threshold_pct}%)
              </p>
            </div>
            <div className="flex items-center gap-2.5 text-xs">
              <span className="font-mono font-bold tabular-nums text-base">
                {attendance.overall.pct !== null ? `${attendance.overall.pct}%` : '—'}
              </span>
              <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                ({attendance.overall.attended}/{attendance.overall.eligible})
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {attendance.subjects.map((sub) => (
              <div
                key={sub.subject_id}
                className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="min-w-0 truncate">
                  <span className="font-mono font-semibold mr-1.5">{sub.subject_code}</span>
                  <span>{sub.subject_name}</span>
                </div>
                <div className="shrink-0 font-mono font-semibold tabular-nums">
                  {sub.pct !== null ? `${sub.pct}% (${sub.attended}/${sub.eligible})` : '—'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <h3 className="text-sm font-bold">Student Change &amp; Audit History</h3>
        {auditLogs.length === 0 ? (
          <p className="mt-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
            No recorded administrative events for this student yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2 text-xs">
            {auditLogs.map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div>
                  <span className="font-mono font-semibold">{log.action}</span>
                  <span className="ml-2" style={{ color: 'var(--ink-muted)' }}>
                    by {log.actor_name}
                  </span>
                  {log.reason && <div className="mt-0.5 opacity-80">{log.reason}</div>}
                </div>
                <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {log.created_at}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editOpen && (
        <StudentFormModal
          classes={classes}
          editingStudent={student}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false)
            void loadProfile()
          }}
        />
      )}
    </div>
  )
}
