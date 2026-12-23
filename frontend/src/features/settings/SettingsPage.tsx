import { CheckCircle2, Save, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ActionPill } from '../../components/ui/ActionPill'
import { fetchSystemSettings, updateSystemSettings } from '../../services/reportApi'
import type { SystemSettings } from '../../types/reports'
import { ChangePasswordCard } from '../auth/ChangePasswordCard'

export function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetchSystemSettings()
        setSettings(res.settings)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load settings.')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!settings) return
    setSaving(true)
    setError(null)
    setSavedNotice(null)
    try {
      const res = await updateSystemSettings(settings)
      setSettings(res.settings)
      setSavedNotice('Settings saved and logged in the immutable audit trail.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4" />
          <div>
            <h2 className="text-sm font-bold">College Attendance &amp; Security Policy</h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Governs attendance calculation rules, QR rotation cadence, and 30-second TOTP enforcement.
            </p>
          </div>
        </div>

        {loading || !settings ? (
          <div
            className="mt-4 h-44 animate-pulse rounded-xl"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          />
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4 text-xs">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="font-semibold">College / Institution Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={settings.college_name}
                  onChange={(e) => setSettings({ ...settings, college_name: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">Minimum Attendance Threshold (%)</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={100}
                  step={0.5}
                  value={settings.attendance_threshold_pct}
                  onChange={(e) =>
                    setSettings({ ...settings, attendance_threshold_pct: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border px-3 py-2 font-mono tabular-nums"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">Default QR Rotation Interval</span>
                <select
                  value={settings.default_qr_rotation_seconds}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      default_qr_rotation_seconds: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border px-3 py-2 font-mono"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value={15}>15 seconds (High security)</option>
                  <option value={20}>20 seconds (Recommended)</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>60 seconds</option>
                  <option value={0}>0 (Static per session)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">QR Rotation Grace Overlap (seconds)</span>
                <input
                  type="number"
                  required
                  min={0}
                  max={30}
                  value={settings.qr_grace_seconds}
                  onChange={(e) =>
                    setSettings({ ...settings, qr_grace_seconds: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border px-3 py-2 font-mono tabular-nums"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                />
              </label>

              <label className="block space-y-1.5 sm:col-span-2">
                <span className="font-semibold">Excused Absence Calculation Policy</span>
                <select
                  value={settings.excused_policy}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      excused_policy: e.target.value as SystemSettings['excused_policy'],
                    })
                  }
                  className="w-full rounded-xl border px-3 py-2"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="exclude">
                    Exclude excused sessions from both numerator and denominator (Recommended)
                  </option>
                  <option value="count_present">
                    Count excused sessions as Present (numerator + denominator)
                  </option>
                  <option value="count_absent">
                    Count excused sessions as Absent (denominator only)
                  </option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              >
                <input
                  type="checkbox"
                  checked={settings.require_totp_on_punch === 1}
                  onChange={(e) =>
                    setSettings({ ...settings, require_totp_on_punch: e.target.checked ? 1 : 0 })
                  }
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold">Require 30-second Live Board TOTP</div>
                  <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Students must enter the 6-digit classroom TOTP within 30s after QR scan.
                  </div>
                </div>
              </label>

              <label
                className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              >
                <input
                  type="checkbox"
                  checked={settings.count_late_as_present === 1}
                  onChange={(e) =>
                    setSettings({ ...settings, count_late_as_present: e.target.checked ? 1 : 0 })
                  }
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold">Count Late Arrivals as Present</div>
                  <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Includes Late punches in the attendance % numerator while keeping the Late badge.
                  </div>
                </div>
              </label>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--cell-absent-bg)',
                  borderColor: 'var(--cell-absent-bar)',
                  color: 'var(--cell-absent-ink)',
                }}
              >
                {error}
              </div>
            )}

            {savedNotice && (
              <div
                className="flex items-center gap-2 rounded-xl border p-3 font-semibold"
                style={{
                  backgroundColor: 'var(--status-ok-bg)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--status-ok-ink)',
                }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            <div className="pt-1">
              <ActionPill variant="primary" type="submit" disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving Policy...' : 'Save College Settings'}</span>
              </ActionPill>
            </div>
          </form>
        )}
      </section>

      <ChangePasswordCard />
    </div>
  )
}
