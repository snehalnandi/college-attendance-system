import { AlertCircle, CheckCircle2, KeyRound, QrCode, RefreshCw, ShieldCheck, Timer } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ActionPill } from '../../components/ui/ActionPill'
import {
  fetchStudentActiveSessions,
  submitManualCodePunch,
  submitQrPunch,
  verifyOtpPunch,
} from '../../services/attendanceApi'
import type { OtpChallengeStep, PunchReceipt, StudentActiveSession } from '../../types/attendance'
import { QrCameraScanner } from './QrCameraScanner'

export function StudentPunchPage() {
  const [sessions, setSessions] = useState<StudentActiveSession[]>([])
  const [totpRequired, setTotpRequired] = useState(true)
  const [selectedSessionId, setSelectedSessionId] = useState<number>(0)
  const [mode, setMode] = useState<'qr' | 'code'>('qr')
  const [manualCode, setManualCode] = useState('')

  // Step 2: 30-second Google-Authenticator TOTP Challenge state
  const [challenge, setChallenge] = useState<OtpChallengeStep | null>(null)
  const [challengeSecondsLeft, setChallengeSecondsLeft] = useState<number>(0)
  const [otpInput, setOtpInput] = useState('')

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<PunchReceipt | null>(null)

  const loadSessions = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchStudentActiveSessions()
      setSessions(res.sessions)
      setTotpRequired(res.require_totp_on_punch ?? true)
      const firstOpen = res.sessions.find((s) => !s.already_punched) ?? res.sessions[0]
      if (firstOpen) {
        setSelectedSessionId(firstOpen.id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check active sessions.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSessions()
  }, [loadSessions])

  // Strict 30-second countdown timer once challenge starts
  useEffect(() => {
    if (!challenge) return
    setChallengeSecondsLeft(challenge.expires_in_seconds)

    const timer = window.setInterval(() => {
      setChallengeSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [challenge])

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) ?? sessions[0] ?? null

  const handleStep1Response = async (res: Awaited<ReturnType<typeof submitQrPunch>>) => {
    if (res.step === 'recorded') {
      setReceipt(res.record)
      await loadSessions()
    } else {
      setOtpInput('')
      setChallenge(res)
    }
  }

  const handleQrScan = async (decodedText: string) => {
    setError(null)
    setSubmitting(true)
    try {
      const res = await submitQrPunch(decodedText)
      await handleStep1Response(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QR validation failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedSession) {
      setError('No active attendance session is selected.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const res = await submitManualCodePunch(selectedSession.id, manualCode)
      setManualCode('')
      await handleStep1Response(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Classroom code validation failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleOtpVerify = async (e: FormEvent) => {
    e.preventDefault()
    if (!challenge) return
    if (challengeSecondsLeft <= 0) {
      setError('30-second OTP window expired. Please re-scan the classroom QR.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const res = await verifyOtpPunch(challenge.challenge_token, otpInput)
      setChallenge(null)
      setOtpInput('')
      setReceipt(res.record)
      await loadSessions()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
  }

  if (receipt || selectedSession?.already_punched) {
    const shownStatus = receipt?.attendance_status ?? selectedSession?.attendance_status ?? 'present'
    const shownSubject = receipt
      ? `${receipt.subject_name} (${receipt.subject_code})`
      : `${selectedSession?.subject_name} (${selectedSession?.subject_code})`
    const shownTime = receipt?.punch_time ?? selectedSession?.punch_time ?? ''
    const shownMethod = receipt?.punch_method ?? selectedSession?.punch_method ?? ''
    const showTotpNote = receipt ? (receipt.totp_verified ?? totpRequired) : totpRequired

    return (
      <div className="mx-auto max-w-md space-y-4">
        <div
          className="rounded-[20px] border p-6 text-center"
          style={{
            backgroundColor: 'var(--status-ok-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-ok-ink)',
          }}
        >
          <CheckCircle2 className="mx-auto h-10 w-10" />
          <p className="mt-3 text-[11px] font-bold uppercase tracking-wider">
            Attendance Recorded · {shownStatus}
          </p>
          <h2 className="mt-1 text-lg font-bold">{shownSubject}</h2>
          <p className="mt-2 font-mono text-xs tabular-nums">Time: {shownTime}</p>
          <p className="mt-1 text-xs opacity-85">
            Verified via <span className="font-mono">{shownMethod}</span>
            {showTotpNote ? ' + 30s TOTP' : ''}
          </p>

          <Link
            to="/student"
            className="mt-5 inline-flex items-center justify-center rounded-full px-5 py-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            Return to Student Home
          </Link>
        </div>
      </div>
    )
  }

  // Step 2 Challenge Screen (Strict 30-second countdown)
  if (challenge) {
    const expired = challengeSecondsLeft <= 0
    const pct = Math.max(0, Math.min(100, (challengeSecondsLeft / challenge.expires_in_seconds) * 100))

    return (
      <div className="mx-auto max-w-md space-y-4">
        <div
          className="rounded-[20px] border p-6 space-y-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--cta-bg)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                color: 'var(--status-warn-ink)',
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Step 2 of 2 · Authenticator
            </span>

            <span
              className="inline-flex items-center gap-1 font-mono text-sm font-bold tabular-nums"
              style={{
                color: challengeSecondsLeft <= 7 ? 'var(--cell-absent-bar)' : 'var(--ink-primary)',
              }}
            >
              <Timer className="h-4 w-4" />
              00:{String(challengeSecondsLeft).padStart(2, '0')}
            </span>
          </div>

          <div>
            <h2 className="text-base font-bold">
              {challenge.subject_name} ({challenge.subject_code})
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
              Enter the live 6-digit classroom Authenticator OTP within 30 seconds or this punch
              fails (max {challenge.max_attempts} attempts).
            </p>
          </div>

          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--border-hairline)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${pct}%`,
                backgroundColor:
                  challengeSecondsLeft <= 7 ? 'var(--cell-absent-bar)' : 'var(--cta-bg)',
              }}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border p-3 text-xs"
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

          {expired ? (
            <div className="space-y-3 pt-1">
              <p className="text-xs font-medium" style={{ color: 'var(--cell-absent-ink)' }}>
                The 30-second verification window closed. Your attendance was not marked.
              </p>
              <button
                type="button"
                onClick={() => {
                  setChallenge(null)
                  setError(null)
                }}
                className="w-full rounded-full py-3 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
              >
                Re-scan Classroom QR
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleOtpVerify(e)} className="space-y-4">
              <div>
                <label htmlFor="totp-input" className="mb-1.5 block text-xs font-semibold">
                  6-Digit Authenticator OTP
                </label>
                <input
                  id="totp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] outline-none tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setChallenge(null)
                    setError(null)
                  }}
                  className="rounded-full border px-4 py-3 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || otpInput.length !== 6}
                  className="flex-1 rounded-full py-3 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
                >
                  {submitting ? 'Verifying OTP...' : 'Verify OTP & Punch Present'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <section
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold">
            {selectedSession ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live: {selectedSession.subject_name} ({selectedSession.subject_code})
              </span>
            ) : (
              <span>No active lecture session open right now</span>
            )}
          </div>
          <ActionPill variant="secondary" onClick={() => void loadSessions()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </ActionPill>
        </div>

        {sessions.length > 1 && (
          <div className="mt-3">
            <label htmlFor="sp-session-select" className="mb-1 block text-[11px] font-medium">
              Select Active Session
            </label>
            <select
              id="sp-session-select"
              value={selectedSession?.id ?? 0}
              onChange={(e) => setSelectedSessionId(Number(e.target.value))}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subject_code} — {s.subject_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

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

      {selectedSession ? (
        <section
          className="rounded-[20px] border p-5 space-y-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="grid grid-cols-2 gap-2 rounded-full border p-1"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <button
              type="button"
              onClick={() => setMode('qr')}
              className="inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold cursor-pointer"
              style={
                mode === 'qr'
                  ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                  : { color: 'var(--ink-muted)' }
              }
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Scan QR Code</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('code')}
              className="inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold cursor-pointer"
              style={
                mode === 'code'
                  ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                  : { color: 'var(--ink-muted)' }
              }
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>6-Char Fallback Code</span>
            </button>
          </div>

          {mode === 'qr' ? (
            <QrCameraScanner disabled={submitting} onScan={handleQrScan} />
          ) : (
            <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-4">
              <div>
                <label htmlFor="manual-punch-code" className="mb-1.5 block text-xs font-semibold">
                  Step 1: Enter 6-Character Classroom Code
                </label>
                <input
                  id="manual-punch-code"
                  type="text"
                  required
                  maxLength={8}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K7M9P2"
                  className="w-full rounded-xl border px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.25em] uppercase outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Next screen immediately starts your 30-second Authenticator OTP timer.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting || manualCode.trim().length < 4}
                className="w-full rounded-full py-3 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
              >
                {submitting ? 'Verifying...' : 'Continue to 30s OTP Verification'}
              </button>
            </form>
          )}
        </section>
      ) : (
        <div
          className="rounded-[20px] border p-8 text-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <QrCode className="mx-auto mb-2 h-8 w-8" style={{ color: 'var(--ink-muted)' }} />
          <h3 className="text-sm font-bold">Waiting for Teacher to Open Roll Call</h3>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
            Tap <strong>Refresh</strong> once your teacher starts today&apos;s class session.
          </p>
        </div>
      )}
    </div>
  )
}
