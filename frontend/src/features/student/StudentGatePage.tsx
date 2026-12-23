import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  DoorOpen,
  History,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Smartphone,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useState } from 'react'
import { ActionPill } from '../../components/ui/ActionPill'
import { fetchStudentGateStatus, punchCollegeGate } from '../../services/gateApi'
import type { GatePunchReceipt, StudentGateStatusResponse } from '../../types/gate'
import { useAuth } from '../auth/AuthContext'
import { QrCameraScanner } from './QrCameraScanner'

export function StudentGatePage() {
  const { user } = useAuth()
  const [statusData, setStatusData] = useState<StudentGateStatusResponse | null>(null)
  const [passSecondsLeft, setPassSecondsLeft] = useState<number>(30)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<GatePunchReceipt | null>(null)
  const [copiedUrl, setCopiedUrl] = useState(false)

  const loadStatus = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchStudentGateStatus()
      setStatusData(res)
      setPassSecondsLeft(res.student_pass?.seconds_remaining ?? 30)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load today\'s Entry/Exit status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  // Auto-refresh personal 30s Student Entry/Exit ID QR at slice rollover
  useEffect(() => {
    if (!statusData?.student_pass) return
    const timer = window.setInterval(() => {
      setPassSecondsLeft((prev) => {
        if (prev <= 1) {
          void loadStatus()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [statusData?.student_pass, loadStatus])

  const handleScan = async (decodedText: string) => {
    if (!statusData || statusData.next_action === 'completed') return
    const action = statusData.next_action
    setError(null)
    setReceipt(null)
    setSubmitting(true)
    try {
      const res = await punchCollegeGate(action, decodedText)
      setReceipt(res.record)
      await loadStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gate QR verification failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const mobilePageUrl = typeof window !== 'undefined' ? window.location.href : '/student/gate-punch'
  const isLocalHostUrl =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

  const copyMobileUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobilePageUrl)
      setCopiedUrl(true)
      window.setTimeout(() => setCopiedUrl(false), 2000)
    } catch {
      // Ignore clipboard unavailability
    }
  }

  if (loading && !statusData) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="h-36 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
        <div className="h-64 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
      </div>
    )
  }

  const today = statusData?.today
  const nextAction = statusData?.next_action ?? 'entry'

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Today's Entry / Exit Summary Card */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
              <DoorOpen className="h-4 w-4" />
              <span>Today&apos;s College Gate Record · {today?.gate_date ?? statusData?.server_date}</span>
            </div>
            <h2 className="mt-1 text-base font-bold">
              {nextAction === 'entry'
                ? 'Ready to Punch Entry'
                : nextAction === 'exit'
                  ? 'Entered Campus · Ready for Exit Punch'
                  : 'Today Completed (Entry & Exit Recorded)'}
            </h2>
          </div>

          <ActionPill variant="secondary" onClick={() => void loadStatus()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </ActionPill>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div
            className="rounded-xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase" style={{ color: 'var(--ink-muted)' }}>
              <LogIn className="h-3.5 w-3.5" />
              <span>Entry Time</span>
            </div>
            <div className="mt-1.5 font-mono text-sm font-bold tabular-nums">
              {today?.entry_time ?? 'Not punched yet'}
            </div>
          </div>

          <div
            className="rounded-xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase" style={{ color: 'var(--ink-muted)' }}>
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit Time</span>
            </div>
            <div className="mt-1.5 font-mono text-sm font-bold tabular-nums">
              {today?.exit_time ?? (today?.entry_time ? 'Pending Exit Punch' : '—')}
            </div>
          </div>
        </div>
      </section>

      {receipt && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border p-4 text-xs"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              {receipt.action === 'entry'
                ? 'College Entry recorded successfully!'
                : 'College Exit recorded successfully!'}
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              {receipt.action === 'entry'
                ? `Entry: ${receipt.entry_time}`
                : `Entry: ${receipt.entry_time} · Exit: ${receipt.exit_time}`}{' '}
              ({receipt.device_name})
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Scan-Only Gate QR Action (Camera or QR Image Upload — No Typed Code) */}
      {nextAction !== 'completed' ? (
        <section
          className="rounded-[20px] border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div>
            <span
              className="inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              style={
                nextAction === 'entry'
                  ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                  : { backgroundColor: 'var(--cell-late-bg)', color: 'var(--cell-late-ink)' }
              }
            >
              {nextAction === 'entry' ? 'Step 1 · Punch Entry' : 'Step 2 · Punch Exit'}
            </span>
            <h3 className="mt-2 text-base font-bold">
              {nextAction === 'entry'
                ? 'Scan Gate QR to Punch Entry'
                : 'Scan Gate QR to Punch Exit'}
            </h3>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Scan the rotating QR on the college gate monitor using your camera or upload a QR image if testing from a computer without a webcam.
            </p>
          </div>

          <QrCameraScanner
            disabled={submitting}
            allowImageUpload
            idleHint="Tap Start Camera to scan the College Gate QR, or click Upload QR Image."
            onScan={handleScan}
          />
        </section>
      ) : (
        <section
          className="rounded-[20px] border p-6 text-center space-y-2"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <CheckCircle2 className="mx-auto h-8 w-8" />
          <h3 className="text-sm font-bold">Daily Entry &amp; Exit Complete</h3>
          <p className="text-xs">
            You have recorded both your entry and exit for today ({today?.gate_date}).
          </p>
        </section>
      )}

      {/* Helper QRs: Personal Student Entry/Exit ID QR + Open on Mobile QR */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Personal Student Entry/Exit ID QR */}
        <section
          className="rounded-2xl border p-5 flex flex-col items-center text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="w-full flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <QrCode className="h-4 w-4" />
              My Student Entry/Exit ID QR
            </span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {String(passSecondsLeft).padStart(2, '0')}s
            </span>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-3.5">
            {statusData?.student_pass?.qr_payload ? (
              <QRCodeSVG
                value={statusData.student_pass.qr_payload}
                size={168}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#111315"
                includeMargin={false}
              />
            ) : (
              <div className="flex h-[168px] w-[168px] items-center justify-center text-xs text-gray-500">
                Sign-in pass unavailable
              </div>
            )}
          </div>

          <div className="text-xs space-y-0.5">
            <div className="font-bold">{user?.full_name}</div>
            <div className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {user?.student?.roll_number} · {user?.student?.class_name}
            </div>
            <p className="pt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Rotating 30s signed Campus ID QR (no secret inside).
            </p>
          </div>
        </section>

        {/* Scan with Mobile QR (for Desktop logins) */}
        <section
          className="rounded-2xl border p-5 flex flex-col items-center text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="w-full flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Smartphone className="h-4 w-4" />
              Open on Mobile Phone
            </span>
            <button
              type="button"
              onClick={() => void copyMobileUrl()}
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Copy className="h-3 w-3" />
              <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-3.5">
            <QRCodeSVG
              value={mobilePageUrl}
              size={168}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#111315"
              includeMargin={false}
            />
          </div>

          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            Logged in on a computer? Scan this QR with your mobile phone to open College Entry /
            Exit on your phone.
            {isLocalHostUrl &&
              ' Note: mobile cameras require a hosted HTTPS domain (or localhost on the device itself).'}
          </p>
        </section>
      </div>

      {/* Personal Daily Entry / Exit History */}
      <section
        className="rounded-2xl border p-5 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <History className="h-4 w-4" style={{ color: 'var(--ink-muted)' }} />
          <h3 className="text-sm font-bold">College Entry / Exit History</h3>
        </div>

        {(statusData?.history ?? []).length === 0 ? (
          <div
            className="rounded-xl border p-6 text-center text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-muted)',
            }}
          >
            <Clock className="mx-auto mb-2 h-5 w-5" />
            No college entry/exit records yet. Scan at the gate monitor when arriving on campus.
          </div>
        ) : (
          <div
            className="overflow-x-auto rounded-xl border"
            style={{ borderColor: 'var(--border-hairline)' }}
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
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Entry Time</th>
                  <th className="px-3 py-2.5 font-semibold">Exit Time</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {statusData?.history.map((row) => {
                  const completed = row.entry_time !== null && row.exit_time !== null
                  return (
                    <tr
                      key={row.gate_date}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold tabular-nums">
                        {row.gate_date}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {row.entry_time ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {row.exit_time ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={
                            completed
                              ? { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
                              : { backgroundColor: 'var(--cell-late-bg)', color: 'var(--cell-late-ink)' }
                          }
                        >
                          {completed ? 'Completed' : 'No Exit'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
