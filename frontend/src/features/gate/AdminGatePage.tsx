import {
  AlertCircle,
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  MonitorCheck,
  PowerOff,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ActionPill } from '../../components/ui/ActionPill'
import {
  activateGateDevice,
  deactivateGateDevice,
  fetchGateDailyLogs,
} from '../../services/gateApi'
import type { AdminGateDailyLogsResponse } from '../../types/gate'
import { useAuth } from '../auth/AuthContext'

export function AdminGatePage({ searchQuery }: { searchQuery: string }) {
  const { refresh } = useAuth()
  const [data, setData] = useState<AdminGateDailyLogsResponse | null>(null)
  const [date, setDate] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending_exit' | 'completed' | 'not_entered'>('all')
  const [classId, setClassId] = useState<number>(0)

  const [deviceName, setDeviceName] = useState('Main College Gate')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const hasLoadedRef = useRef(false)

  const loadLogs = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true)
    setError(null)
    try {
      const res = await fetchGateDailyLogs({
        date,
        filter,
        classId,
        search: searchQuery,
      })
      setData(res)
      if (!date && res.date) {
        setDate(res.date)
      }
      hasLoadedRef.current = true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load daily entry/exit records.')
    } finally {
      setLoading(false)
    }
  }, [date, filter, classId, searchQuery])

  useEffect(() => {
    void loadLogs()
  }, [loadLogs])

  const handleActivate = async (e: FormEvent, signOutAfter: boolean) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await activateGateDevice(deviceName, signOutAfter)
      if (res.signed_out_admin) {
        window.location.href = '/gate'
        return
      }
      setNotice(
        `Activated "${res.device.device_name}" (#${res.device.id}). You can now open /gate on this browser.`,
      )
      await loadLogs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not activate gate monitor.')
    } finally {
      setBusy(false)
    }
  }

  const handleDeactivate = async (id: number, name: string) => {
    if (!window.confirm(`Deactivate gate monitor "${name}"? Its QR will immediately stop working.`)) {
      return
    }
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await deactivateGateDevice(id)
      setNotice(`Deactivated gate device "${name}".`)
      await loadLogs()
      void refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not deactivate gate device.')
    } finally {
      setBusy(false)
    }
  }

  const thisBrowserDevice = data?.devices.find((d) => d.is_this_browser && d.is_active)

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="underline font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Gate Kiosk Device Control Card */}
      <section
        className="rounded-[20px] border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2">
              <DoorOpen className="h-4 w-4" />
              Gate QR Monitor Activation
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
              Activate a dedicated gate monitor browser once. After activation, <code>/gate</code>{' '}
              shows only rotating QRs without any admin controls and blocks students.
            </p>
          </div>

          {thisBrowserDevice && (
            <a
              href="/gate"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Gate Monitor (/gate)</span>
            </a>
          )}
        </div>

        <form onSubmit={(e) => void handleActivate(e, false)} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="gate-device-name" className="mb-1 block text-xs font-semibold">
              Gate Device Label
            </label>
            <input
              id="gate-device-name"
              type="text"
              required
              maxLength={80}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <ActionPill
            type="button"
            variant="primary"
            disabled={busy}
            onClick={() => void handleActivate(new Event('submit') as unknown as FormEvent, true)}
          >
            <MonitorCheck className="h-3.5 w-3.5" />
            <span>{busy ? 'Working...' : 'Activate & Lock Kiosk (Sign Out Admin)'}</span>
          </ActionPill>

          <ActionPill type="submit" variant="secondary" disabled={busy}>
            <span>Activate Browser (Keep Admin Signed In)</span>
          </ActionPill>
        </form>

        {(data?.devices ?? []).length > 0 && (
          <div
            className="overflow-x-auto rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <th className="px-4 py-2.5 font-semibold">Device</th>
                  <th className="px-3 py-2.5 font-semibold">Activated</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {data?.devices.map((dev) => (
                  <tr
                    key={dev.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <td className="px-4 py-2.5 font-semibold">
                      {dev.device_name}
                      {dev.is_this_browser && (
                        <span
                          className="ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-muted)' }}
                        >
                          This browser
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {dev.activated_at} · {dev.activated_by_name}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={
                          dev.is_active
                            ? { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                            : { backgroundColor: 'var(--cell-holiday-bg)', color: 'var(--cell-holiday-ink)' }
                        }
                      >
                        {dev.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {dev.is_active ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeactivate(dev.id, dev.device_name)}
                          className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--cell-absent-bg)',
                            borderColor: 'var(--cell-absent-bar)',
                            color: 'var(--cell-absent-ink)',
                          }}
                        >
                          <PowerOff className="h-3 w-3" />
                          <span>Deactivate</span>
                        </button>
                      ) : (
                        <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {dev.deactivated_at ?? 'Closed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Summary Stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Active Students', val: data?.summary.total_students ?? 0 },
          { label: 'Entered Campus', val: data?.summary.entered_count ?? 0 },
          {
            label: "Hasn't Punched Out",
            val: data?.summary.pending_exit_count ?? 0,
            warn: (data?.summary.pending_exit_count ?? 0) > 0,
          },
          { label: 'Completed Exit', val: data?.summary.completed_count ?? 0 },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="text-[11px] font-semibold uppercase" style={{ color: 'var(--ink-muted)' }}>
              {card.label}
            </div>
            <div
              className="mt-1.5 font-mono text-2xl font-bold tabular-nums"
              style={card.warn ? { color: 'var(--cell-late-ink)' } : undefined}
            >
              {card.val}
            </div>
          </div>
        ))}
      </div>

      {/* Filters & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', `All (${data?.summary.total_students ?? 0})`],
              ['pending_exit', `Hasn't Punched Out (${data?.summary.pending_exit_count ?? 0})`],
              ['completed', `Exited (${data?.summary.completed_count ?? 0})`],
              ['not_entered', `Not Entered (${data?.summary.not_entered_count ?? 0})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className="rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums cursor-pointer"
              style={
                filter === key
                  ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)', borderColor: 'var(--cta-bg)' }
                  : { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Filter gate logs by date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-full border px-3.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          />

          <select
            aria-label="Filter gate logs by class"
            value={classId}
            onChange={(e) => setClassId(Number(e.target.value))}
            className="rounded-full border px-3.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <option value={0}>All Classes</option>
            {(data?.classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <ActionPill variant="secondary" onClick={() => void loadLogs()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </ActionPill>
        </div>
      </div>

      {/* Daily Entry & Exit Table */}
      <div
        className="overflow-x-auto rounded-2xl border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <table className="w-full min-w-[700px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <th className="px-4 py-3 font-semibold">Roll No</th>
              <th className="px-3 py-3 font-semibold">Student</th>
              <th className="px-3 py-3 font-semibold">Class</th>
              <th className="px-3 py-3 font-semibold">Entry Time</th>
              <th className="px-3 py-3 font-semibold">Exit Time</th>
              <th className="px-4 py-3 text-right font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td colSpan={6} className="p-3.5">
                    <div className="h-5 animate-pulse rounded-lg" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                  </td>
                </tr>
              ))
            ) : (data?.rows ?? []).length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                  No students match the selected date and filter.
                </td>
              </tr>
            ) : (
              data?.rows.map((row) => (
                <tr
                  key={row.student_id}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <td className="px-4 py-3 font-mono font-semibold tabular-nums">
                    {row.roll_number}
                  </td>
                  <td className="px-3 py-3 font-medium">{row.full_name}</td>
                  <td className="px-3 py-3" style={{ color: 'var(--ink-muted)' }}>
                    {row.class_name}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums">
                    {row.entry_time ?? '—'}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums">
                    {row.exit_time ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={
                        row.gate_status === 'exited'
                          ? { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                          : row.gate_status === 'inside'
                            ? { backgroundColor: 'var(--cell-late-bg)', color: 'var(--cell-late-ink)' }
                            : { backgroundColor: 'var(--cell-holiday-bg)', color: 'var(--cell-holiday-ink)' }
                      }
                    >
                      {row.gate_status === 'exited'
                        ? 'Exited'
                        : row.gate_status === 'inside'
                          ? "Hasn't Punched Out"
                          : 'Not Entered'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
