import {
  CheckCircle2,
  Edit2,
  Eye,
  Plus,
  RefreshCw,
  Upload,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ActionPill } from '../../components/ui/ActionPill'
import {
  fetchStudents,
  toggleStudentStatus,
} from '../../services/studentApi'
import type {
  ClassOption,
  StudentRecord,
  StudentsSummary,
} from '../../types/students'
import { CsvImportModal } from './CsvImportModal'
import { StudentFormModal } from './StudentFormModal'

export function StudentsPage({ searchQuery }: { searchQuery: string }) {
  const [students, setStudents] = useState<StudentRecord[]>([])
  const [classes, setClasses] = useState<ClassOption[]>([])
  const [summary, setSummary] = useState<StudentsSummary>({ total: 0, active: 0, inactive: 0 })
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [classFilter, setClassFilter] = useState<number>(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null)
  const [csvOpen, setCsvOpen] = useState(false)

  const loadStudents = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchStudents({
        search: searchQuery,
        status: statusFilter,
        classId: classFilter,
      })
      setStudents(res.students)
      setSummary(res.summary)
      setClasses(res.classes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.')
    } finally {
      setLoading(false)
    }
  }, [searchQuery, statusFilter, classFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadStudents()
    }, 150)
    return () => clearTimeout(timer)
  }, [loadStudents])

  const handleToggleStatus = async (student: StudentRecord) => {
    const nextStatus = student.status === 'active' ? 'inactive' : 'active'
    const reason =
      nextStatus === 'inactive'
        ? 'Soft-deactivated from Student Directory'
        : 'Reactivated from Student Directory'
    try {
      await toggleStudentStatus(student.id, nextStatus, reason)
      setBanner(`${student.full_name} (${student.roll_number}) is now ${nextStatus}.`)
      void loadStudents()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.')
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar matching screenshot pill controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ActionPill
            variant="primary"
            onClick={() => {
              setEditingStudent(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Student</span>
          </ActionPill>

          <ActionPill variant="secondary" onClick={() => setCsvOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            <span>Bulk CSV Import</span>
          </ActionPill>

          <select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => setClassFilter(Number(e.target.value))}
            className="rounded-full border px-3.5 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <option value={0}>All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {([
            { key: 'all', label: `All ${summary.total}`, dot: 'var(--ink-primary)' },
            { key: 'active', label: `Active ${summary.active}`, dot: 'var(--status-ok-ink)' },
            { key: 'inactive', label: `Inactive ${summary.inactive}`, dot: 'var(--cell-absent-bar)' },
          ] as const).map((pill) => {
            const active = statusFilter === pill.key
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setStatusFilter(pill.key)}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer tabular-nums"
                style={{
                  backgroundColor: active ? 'var(--cta-bg)' : 'var(--bg-surface)',
                  color: active ? 'var(--cta-ink)' : 'var(--ink-secondary)',
                  borderColor: active ? 'var(--cta-bg)' : 'var(--border-hairline)',
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? 'var(--cta-ink)' : pill.dot }}
                />
                <span>{pill.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {banner && (
        <div
          className="flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs"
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
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadStudents()}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Directory Table */}
      <div
        className="overflow-x-auto rounded-2xl border"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <th className="py-3.5 px-4 font-semibold">Student</th>
              <th className="py-3.5 px-3 font-semibold">Roll No</th>
              <th className="py-3.5 px-3 font-semibold">Reg No</th>
              <th className="py-3.5 px-3 font-semibold">Class</th>
              <th className="py-3.5 px-3 font-semibold">Status</th>
              <th className="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr
                  key={idx}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <td colSpan={6} className="p-4">
                    <div
                      className="h-5 w-full animate-pulse rounded-lg"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    />
                  </td>
                </tr>
              ))
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 px-4 text-center">
                  <Users className="mx-auto mb-2 h-6 w-6" style={{ color: 'var(--ink-muted)' }} />
                  <p className="font-semibold">No students found</p>
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Try clearing filters or import your 50-student class via CSV.
                  </p>
                </td>
              </tr>
            ) : (
              students.map((stu) => {
                const initials = stu.full_name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() ?? '')
                  .join('')
                const isActive = stu.status === 'active'
                return (
                  <tr
                    key={stu.id}
                    className="border-b last:border-b-0 transition-colors hover:bg-[var(--bg-subtle)]"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--ink-primary)',
                          }}
                        >
                          {initials}
                        </span>
                        <div>
                          <Link
                            to={`/admin/students/${stu.id}`}
                            className="font-semibold hover:underline"
                          >
                            {stu.full_name}
                          </Link>
                          <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {stu.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold tabular-nums">
                      {stu.roll_number}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                      {stu.registration_number}
                    </td>
                    <td className="py-3 px-3">{stu.class_name}</td>
                    <td className="py-3 px-3">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={
                          isActive
                            ? { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                            : { backgroundColor: 'var(--cell-absent-bg)', color: 'var(--cell-absent-ink)' }
                        }
                      >
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/admin/students/${stu.id}`}
                          className="rounded-lg border p-1.5"
                          style={{ borderColor: 'var(--border-hairline)' }}
                          title="View profile"
                          aria-label={`View ${stu.full_name}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStudent(stu)
                            setFormOpen(true)
                          }}
                          className="rounded-lg border p-1.5 cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)' }}
                          title="Edit student"
                          aria-label={`Edit ${stu.full_name}`}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(stu)}
                          className="rounded-lg border p-1.5 cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)' }}
                          title={isActive ? 'Soft-deactivate student' : 'Reactivate student'}
                          aria-label={isActive ? `Deactivate ${stu.full_name}` : `Reactivate ${stu.full_name}`}
                        >
                          {isActive ? (
                            <UserX className="h-3.5 w-3.5 text-red-600" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {formOpen && (
        <StudentFormModal
          classes={classes}
          editingStudent={editingStudent}
          onClose={() => setFormOpen(false)}
          onSaved={(genPass, name) => {
            setFormOpen(false)
            setBanner(
              genPass
                ? `Created ${name}. Temporary password (save once): ${genPass}`
                : `Saved changes for ${name}.`,
            )
            void loadStudents()
          }}
        />
      )}

      {csvOpen && (
        <CsvImportModal
          classes={classes}
          onClose={() => setCsvOpen(false)}
          onImported={() => {
            void loadStudents()
          }}
        />
      )}
    </div>
  )
}
