import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { createStudent, updateStudent } from '../../services/studentApi'
import type { ClassOption, StudentRecord } from '../../types/students'

interface StudentFormModalProps {
  classes: ClassOption[]
  editingStudent: StudentRecord | null
  onClose: () => void
  onSaved: (generatedPassword: string | null, studentName: string) => void
}

export function StudentFormModal({
  classes,
  editingStudent,
  onClose,
  onSaved,
}: StudentFormModalProps) {
  const isEdit = editingStudent !== null
  const [fullName, setFullName] = useState(editingStudent?.full_name ?? '')
  const [email, setEmail] = useState(editingStudent?.email ?? '')
  const [rollNumber, setRollNumber] = useState(editingStudent?.roll_number ?? '')
  const [regNumber, setRegNumber] = useState(editingStudent?.registration_number ?? '')
  const [classId, setClassId] = useState<number>(
    editingStudent?.class_id ?? classes[0]?.id ?? 0,
  )
  const [phone, setPhone] = useState(editingStudent?.phone ?? '')
  const [enrolledOn, setEnrolledOn] = useState(
    editingStudent?.enrolled_on ?? new Date().toISOString().slice(0, 10),
  )
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      if (isEdit) {
        const res = await updateStudent({
          id: editingStudent.id,
          full_name: fullName,
          email,
          roll_number: rollNumber,
          registration_number: regNumber,
          class_id: classId,
          phone,
          enrolled_on: enrolledOn,
        })
        onSaved(null, res.student.full_name)
      } else {
        const res = await createStudent({
          full_name: fullName,
          email,
          roll_number: rollNumber,
          registration_number: regNumber,
          class_id: classId,
          phone,
          enrolled_on: enrolledOn,
          ...(password.trim() !== '' ? { password } : {}),
        })
        onSaved(res.generated_password, res.student.full_name)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-modal-title"
        className="w-full max-w-lg rounded-[20px] border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="student-modal-title" className="text-base font-bold">
              {isEdit ? 'Edit Student Profile' : 'Add New Student'}
            </h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {isEdit
                ? 'Updates user identity and student enrollment.'
                : 'Creates login credentials and student enrollment atomically.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border p-3 text-xs"
            style={{
              backgroundColor: 'var(--cell-absent-bg)',
              borderColor: 'var(--cell-absent-bar)',
              color: 'var(--cell-absent-ink)',
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="sf-name" className="mb-1 block text-xs font-semibold">
              Full Name
            </label>
            <input
              id="sf-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ananya Pal"
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="sf-email" className="mb-1 block text-xs font-semibold">
              Institute Email
            </label>
            <input
              id="sf-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. cs002@college.edu"
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div>
            <label htmlFor="sf-roll" className="mb-1 block text-xs font-semibold">
              Roll Number
            </label>
            <input
              id="sf-roll"
              type="text"
              required
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g. CS-002"
              className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div>
            <label htmlFor="sf-reg" className="mb-1 block text-xs font-semibold">
              Registration Number
            </label>
            <input
              id="sf-reg"
              type="text"
              required
              value={regNumber}
              onChange={(e) => setRegNumber(e.target.value)}
              placeholder="e.g. REG-2026-002"
              className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div>
            <label htmlFor="sf-class" className="mb-1 block text-xs font-semibold">
              Class / Cohort
            </label>
            <select
              id="sf-class"
              value={classId}
              onChange={(e) => setClassId(Number(e.target.value))}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.academic_year})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sf-phone" className="mb-1 block text-xs font-semibold">
              Phone (Optional)
            </label>
            <input
              id="sf-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +91-9000000002"
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div>
            <label htmlFor="sf-enrolled" className="mb-1 block text-xs font-semibold">
              Enrolled Date
            </label>
            <input
              id="sf-enrolled"
              type="date"
              required
              value={enrolledOn}
              onChange={(e) => setEnrolledOn(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          {!isEdit && (
            <div>
              <label htmlFor="sf-pass" className="mb-1 block text-xs font-semibold">
                Initial Password (Optional)
              </label>
              <input
                id="sf-pass"
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Blank = auto-generate"
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>
          )}

          <div className="sm:col-span-2 mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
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
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
