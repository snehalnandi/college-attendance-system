import { Maximize2, Minimize2, RefreshCw, ShieldCheck, ShieldOff, Square } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import type { ActiveQrData, AttendanceSession, TotpData } from '../../types/sessions'

interface QrProjectorCardProps {
  session: AttendanceSession
  qr: ActiveQrData | null
  liveTotp: TotpData | null
  rotationIntervalSeconds: number
  busy: boolean
  onRotateNow: () => Promise<void>
  onCloseSession: () => Promise<void>
  onCancelSession: () => Promise<void>
}

export function QrProjectorCard({
  session,
  qr,
  liveTotp,
  rotationIntervalSeconds,
  busy,
  onRotateNow,
  onCloseSession,
  onCancelSession,
}: QrProjectorCardProps) {
  const [fullscreen, setFullscreen] = useState(false)
  const [countdown, setCountdown] = useState<number>(rotationIntervalSeconds || 20)

  const isRotating = session.qr_mode === 'rotating' && rotationIntervalSeconds > 0

  useEffect(() => {
    setCountdown(isRotating ? rotationIntervalSeconds : qr?.ttl_seconds ?? 3600)
  }, [qr?.token, isRotating, rotationIntervalSeconds, qr?.ttl_seconds])

  useEffect(() => {
    if (!isRotating || !qr) return
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void onRotateNow()
          return rotationIntervalSeconds
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isRotating, qr, rotationIntervalSeconds, onRotateNow])

  const totp = liveTotp ?? qr?.totp ?? null
  const totpFormatted = totp ? `${totp.code.slice(0, 3)} ${totp.code.slice(3)}` : '— — —'
  const totpPct = totp ? Math.max(0, Math.min(100, (totp.seconds_remaining / totp.step_seconds) * 100)) : 0

  const spacedManualCode = qr ? qr.manual_code.split('').join(' ') : '— — — — — —'
  const progressPct =
    session.active_enrolled_count > 0
      ? Math.min(100, Math.round((session.present_count / session.active_enrolled_count) * 100))
      : 0

  const qrContent = (
    <div
      className={`rounded-[20px] border p-5 sm:p-6 ${
        fullscreen ? 'w-full max-w-3xl shadow-2xl' : ''
      }`}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--status-ok-bg)',
                color: 'var(--status-ok-ink)',
              }}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Session #{session.id}
            </span>
            <span
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-muted)',
              }}
            >
              {session.qr_mode === 'rotating'
                ? `QR ${rotationIntervalSeconds}s · TOTP 30s`
                : 'Static QR · TOTP 30s'}
            </span>
          </div>

          <h2 className="mt-2 text-lg font-bold tracking-tight">
            {session.subject_name}{' '}
            <span className="font-mono text-sm font-medium" style={{ color: 'var(--ink-muted)' }}>
              ({session.subject_code})
            </span>
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {session.class_name} · {session.session_date}
            {session.topic ? ` · ${session.topic}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFullscreen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          <span>{fullscreen ? 'Exit Projector' : 'Projector Mode'}</span>
        </button>
      </div>

      {/* Live Headcount Bar */}
      <div
        className="mt-4 rounded-xl border p-3"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between text-xs font-semibold">
          <span>Classroom Headcount Recorded</span>
          <span className="font-mono tabular-nums">
            {session.present_count} / {session.active_enrolled_count} ({progressPct}%)
          </span>
        </div>
        <div
          className="mt-2 h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--border-hairline)' }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${progressPct}%`,
              backgroundColor: 'var(--status-ok-ink)',
            }}
          />
        </div>
      </div>

      {/* Dual Stage: White Quiet-Zone QR + Live 30s Google-Authenticator TOTP */}
      <div className="mt-5 grid gap-5 sm:grid-cols-12 items-center">
        <div className="sm:col-span-6 flex flex-col items-center">
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            {qr ? (
              <QRCodeSVG
                value={qr.qr_payload}
                size={fullscreen ? 260 : 200}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#111315"
                includeMargin={false}
              />
            ) : (
              <div className="flex h-[200px] w-[200px] items-center justify-center text-xs text-gray-500">
                Generating QR token...
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="font-mono tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {isRotating
                ? `QR flips in ${String(countdown).padStart(2, '0')}s (#${qr?.rotation_count ?? 1})`
                : `Static QR (#${qr?.rotation_count ?? 1})`}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onRotateNow()}
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
              <span>Rotate</span>
            </button>
          </div>
        </div>

        <div className="sm:col-span-6 space-y-4">
          {/* Authenticator-Style 30s TOTP Box */}
          <div
            className="rounded-2xl border p-4 text-center"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Step 2 Classroom Authenticator OTP</span>
            </div>
            <div
              className="mt-2 font-mono font-bold tracking-[0.14em] tabular-nums"
              style={{ fontSize: fullscreen ? '2.5rem' : '2rem', color: 'var(--ink-primary)' }}
            >
              {totpFormatted}
            </div>
            <div
              className="mt-3 h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--border-hairline)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${totpPct}%`,
                  backgroundColor:
                    (totp?.seconds_remaining ?? 30) <= 6
                      ? 'var(--cell-absent-bar)'
                      : 'var(--cta-bg)',
                }}
              />
            </div>
            <p className="mt-2 font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {totp
                ? `Valid for ${String(totp.seconds_remaining).padStart(2, '0')}s (30s TOTP window)`
                : 'Syncing authenticator slice...'}
            </p>
          </div>

          {/* 6-char Manual Session Fallback */}
          <div
            className="rounded-2xl border p-3.5 text-center"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              Step 1 Fallback Code (If Camera Fails)
            </div>
            <div className="mt-1 font-mono text-base font-bold tracking-[0.2em] tabular-nums">
              {spacedManualCode}
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div
        className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <button
          type="button"
          disabled={busy}
          onClick={() => void onCancelSession()}
          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          <ShieldOff className="h-3.5 w-3.5" />
          <span>Cancel Session</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void onCloseSession()}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
        >
          <Square className="h-3.5 w-3.5" />
          <span>Close Session &amp; Mark Absent</span>
        </button>
      </div>
    </div>
  )

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
        {qrContent}
      </div>
    )
  }

  return qrContent
}
