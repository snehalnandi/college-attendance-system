import { DoorOpen, Lock, QrCode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { fetchGateQr } from '../../services/gateApi'
import type { GateQrResponse } from '../../types/gate'
import { useAuth } from '../auth/AuthContext'

/**
 * Full-screen Gate QR Monitor placed in front of students.
 * Uses only the activated gate device cookie — zero admin controls or menus.
 */
export function GateMonitorPage() {
  const { user, loading: authLoading } = useAuth()
  const [qrData, setQrData] = useState<GateQrResponse | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number>(30)
  const [loading, setLoading] = useState(true)
  const [inactiveMessage, setInactiveMessage] = useState<string | null>(null)
  const fetchingRef = useRef(false)

  const syncQr = useCallback(async () => {
    if (fetchingRef.current) return
    fetchingRef.current = true
    try {
      const res = await fetchGateQr()
      setQrData(res)
      setSecondsLeft(res.seconds_remaining)
      setInactiveMessage(null)
    } catch (err) {
      setQrData(null)
      setInactiveMessage(
        err instanceof Error
          ? err.message
          : 'Gate monitor is not activated. Ask an administrator to activate this device.',
      )
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (user?.role === 'student') return
    void syncQr()
  }, [authLoading, user?.role, syncQr])

  // Countdown tick aligned to 30-second server slices + immediate refresh on boundary
  useEffect(() => {
    if (!qrData) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void syncQr()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [qrData, syncQr])

  // Periodic background poll so remote admin deactivation clears QR promptly
  useEffect(() => {
    if (authLoading || user?.role === 'student') return
    const poller = window.setInterval(() => {
      void syncQr()
    }, 12000)
    return () => window.clearInterval(poller)
  }, [authLoading, user?.role, syncQr])

  // Students cannot open the Gate QR screen from their own login.
  if (!authLoading && user?.role === 'student') {
    return <Navigate to="/student" replace />
  }

  const pct = qrData
    ? Math.max(0, Math.min(100, (secondsLeft / qrData.step_seconds) * 100))
    : 0

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 sm:p-8"
      style={{ backgroundColor: 'var(--bg-outer)' }}
    >
      <main className="w-full max-w-xl">
        {loading || authLoading ? (
          <div
            className="rounded-[24px] border p-10 text-center text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-muted)',
            }}
          >
            <div
              className="mx-auto mb-3 h-72 w-72 animate-pulse rounded-2xl"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
            Connecting to Gate QR service...
          </div>
        ) : inactiveMessage || !qrData ? (
          <div
            className="rounded-[24px] border p-8 sm:p-10 text-center space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--cell-absent-bg)',
                color: 'var(--cell-absent-ink)',
              }}
            >
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Gate Monitor Not Active</h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {inactiveMessage ??
                'This display has not been activated or was deactivated by an administrator.'}
            </p>
          </div>
        ) : (
          <div
            className="rounded-[24px] border p-6 sm:p-10 text-center space-y-6"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold"
                style={{
                  backgroundColor: 'var(--status-ok-bg)',
                  color: 'var(--status-ok-ink)',
                }}
              >
                <DoorOpen className="h-3.5 w-3.5" />
                <span>{qrData.device_name}</span>
              </span>

              <span className="font-mono tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                {qrData.server_time} IST
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight">College Entry / Exit</h1>
              <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                Open <strong>College Entry / Exit</strong> in your Student Portal and scan this QR.
              </p>
            </div>

            {/* High-Contrast Black-on-White QR Stage */}
            <div className="flex justify-center">
              <div className="rounded-2xl border border-gray-200 bg-white p-5">
                <QRCodeSVG
                  value={qrData.qr_payload}
                  size={280}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#000000"
                  includeMargin={false}
                />
              </div>
            </div>

            <div className="mx-auto max-w-xs space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                  <QrCode className="h-3.5 w-3.5" />
                  Rotating Gate QR
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {String(secondsLeft).padStart(2, '0')}s
                </span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${pct}%`,
                    backgroundColor:
                      secondsLeft <= 5 ? 'var(--cell-absent-bar)' : 'var(--cta-bg)',
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
