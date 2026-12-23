import { CheckCircle2, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { apiFetch } from '../../lib/apiClient'
import { useAuth } from './AuthContext'

export function ChangePasswordCard() {
  const { user, refresh } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }

    setSaving(true)
    try {
      const res = await apiFetch<{ ok: true; message: string }>('/api/auth/change-password.php', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })
      setSuccess(res.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      void refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="mb-4 flex items-center gap-2">
        <KeyRound className="h-4 w-4" />
        <h2 className="text-sm font-bold">Security &amp; Password Update</h2>
      </div>

      {user?.must_change_password && (
        <div
          className="mb-4 rounded-xl border p-3 text-xs"
          style={{
            backgroundColor: 'var(--status-warn-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-warn-ink)',
          }}
        >
          You signed in with an administrator-provisioned temporary password. Please set your own
          personal password now.
        </div>
      )}

      {error && (
        <div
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

      {success && (
        <div
          className="mb-4 flex items-center gap-2 rounded-xl border p-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="pw-current" className="mb-1 block text-xs font-medium">
            Current Password
          </label>
          <input
            id="pw-current"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          />
        </div>

        <div>
          <label htmlFor="pw-new" className="mb-1 block text-xs font-medium">
            New Password (8+ chars)
          </label>
          <input
            id="pw-new"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          />
        </div>

        <div>
          <label htmlFor="pw-confirm" className="mb-1 block text-xs font-medium">
            Confirm New Password
          </label>
          <input
            id="pw-confirm"
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          />
        </div>

        <div className="sm:col-span-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full px-5 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </section>
  )
}
