import { CheckCircle2, Play, QrCode, RefreshCw, UserCheck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ActionPill } from '../../components/ui/ActionPill'
import { fetchLiveSessionMonitor, markManualFallback } from '../../services/attendanceApi'
import {
  cancelSession,
  closeSession,
  createSession,
  fetchControlBootstrap,
  rotateSessionQr,
  startSession,
} from '../../services/sessionApi'
import type {
  ActiveQrData,
  AttendanceSession,
  LiveRosterStudent,
  QrMode,
  SubjectOption,
  SystemSettingsSummary,
  TotpData,
} from '../../types/sessions'
import type { ClassOption } from '../../types/students'
import { QrProjectorCard } from './QrProjectorCard'

function statusBadgeStyle(status: AttendanceSession['status']) {
  switch (status) {
    case 'active':
      return { backgroundColor: 'var(--status-ok-bg)', color: 'var(--status-ok-ink)' }
    case 'draft':
      return { backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn-ink)' }
    case 'closed':
      return { backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }
    case 'cancelled':
      return { backgroundColor: 'var(--cell-holiday-bg)', color: 'var(--cell-holiday-ink)' }
  }
}

export function ControlCentrePage() {
  const [classes, setClasses] = useState<ClassOption[]>([])
  const [subjects, setSubjects] = useState<SubjectOption[]>([])
  const [settings, setSettings] = useState<SystemSettingsSummary | null>(null)
  const [sessions, setSessions] = useState<AttendanceSession[]>([])

  const [classId, setClassId] = useState<number>(0)
  const [subjectId, setSubjectId] = useState<number>(0)
  const [sessionDate, setSessionDate] = useState<string>(() => new Date().toISOString().slice(0, 10))
  const [topic, setTopic] = useState<string>('')
  const [qrMode, setQrMode] = useState<QrMode>('rotating')

  const [activeQr, setActiveQr] = useState<ActiveQrData | null>(null)
  const [liveTotp, setLiveTotp] = useState<TotpData | null>(null)
  const [focusedSessionId, setFocusedSessionId] = useState<number | null>(null)
  const [markedStudents, setMarkedStudents] = useState<LiveRosterStudent[]>([])
  const [pendingStudents, setPendingStudents] = useState<LiveRosterStudent[]>([])
  const [rosterTab, setRosterTab] = useState<'pending' | 'marked'>('pending')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const syncLiveMonitor = useCallback(async (sessionId: number) => {
    try {
      const live = await fetchLiveSessionMonitor(sessionId)
      setLiveTotp(live.totp)
      setMarkedStudents(live.marked)
      setPendingStudents(live.pending)
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? live.session : s)))
    } catch {
      // Ignore transient poll errors; next tick retries cleanly
    }
  }, [])

  const loadBootstrap = useCallback(async (hydrateActiveQr = true) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchControlBootstrap()
      setClasses(res.classes)
      setSubjects(res.subjects)
      setSettings(res.settings)
      setSessions(res.sessions)

      setClassId((prevClassId) => {
        if (prevClassId !== 0 || res.classes.length === 0) return prevClassId
        const firstClassId = res.classes[0].id
        const matchingSub = res.subjects.find((s) => s.class_id === firstClassId)
        if (matchingSub) setSubjectId(matchingSub.id)
        return firstClassId
      })

      if (hydrateActiveQr) {
        const liveSession = res.sessions.find((s) => s.status === 'active')
        if (liveSession) {
          setFocusedSessionId(liveSession.id)
          const rotated = await rotateSessionQr(liveSession.id)
          setActiveQr(rotated.qr)
          setLiveTotp(rotated.qr.totp ?? null)
          await syncLiveMonitor(liveSession.id)
        } else {
          setFocusedSessionId(null)
          setActiveQr(null)
          setLiveTotp(null)
          setMarkedStudents([])
          setPendingStudents([])
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Control Centre.')
    } finally {
      setLoading(false)
    }
  }, [syncLiveMonitor])

  useEffect(() => {
    void loadBootstrap(true)
  }, [loadBootstrap])

  const focusedSession =
    sessions.find((s) => s.id === focusedSessionId && s.status === 'active') ??
    sessions.find((s) => s.status === 'active') ??
    null

  // 2-second live polling for TOTP sync + real-time student punches
  useEffect(() => {
    if (!focusedSession) return
    void syncLiveMonitor(focusedSession.id)
    const timer = window.setInterval(() => {
      void syncLiveMonitor(focusedSession.id)
    }, 2000)
    return () => window.clearInterval(timer)
  }, [focusedSession?.id, syncLiveMonitor])

  const filteredSubjects = subjects.filter((s) => s.class_id === classId)

  const handleClassChange = (nextClassId: number) => {
    setClassId(nextClassId)
    const firstMatch = subjects.find((s) => s.class_id === nextClassId)
    setSubjectId(firstMatch ? firstMatch.id : 0)
  }

  const handleCreate = async (e: FormEvent, startNow: boolean) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await createSession({
        class_id: classId,
        subject_id: subjectId,
        session_date: sessionDate,
        topic,
        qr_mode: qrMode,
        start_now: startNow,
      })
      setTopic('')
      if (res.qr) {
        setActiveQr(res.qr)
        setLiveTotp(res.qr.totp ?? null)
        setFocusedSessionId(res.session.id)
        setNotice(`Session #${res.session.id} (${res.session.subject_code}) is LIVE with QR + 30s TOTP!`)
        await loadBootstrap(false)
        await syncLiveMonitor(res.session.id)
      } else {
        setNotice(`Draft Session #${res.session.id} created.`)
        await loadBootstrap(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create session.')
    } finally {
      setBusy(false)
    }
  }

  const handleStartDraft = async (id: number) => {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await startSession(id)
      setActiveQr(res.qr)
      setLiveTotp(res.qr.totp ?? null)
      setFocusedSessionId(res.session.id)
      setNotice(`Session #${res.session.id} is now LIVE!`)
      await loadBootstrap(false)
      await syncLiveMonitor(res.session.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start session.')
    } finally {
      setBusy(false)
    }
  }

  const handleRotateNow = useCallback(async (sessionId: number) => {
    try {
      const res = await rotateSessionQr(sessionId)
      setActiveQr(res.qr)
      if (res.qr.totp) setLiveTotp(res.qr.totp)
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? res.session : s)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QR rotation failed.')
    }
  }, [])

  const handleClose = async (sessionId: number) => {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await closeSession(sessionId)
      setActiveQr(null)
      setLiveTotp(null)
      setFocusedSessionId(null)
      setMarkedStudents([])
      setPendingStudents([])
      setNotice(
        `Session #${sessionId} closed. ${res.auto_marked_absent} unpunched student(s) marked absent automatically.`,
      )
      await loadBootstrap(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to close session.')
    } finally {
      setBusy(false)
    }
  }

  const handleCancel = async (sessionId: number) => {
    const reason = window.prompt(
      'Enter cancellation reason (excluded from attendance %):',
      'Lecture cancelled / rescheduled',
    )
    if (reason === null) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await cancelSession(sessionId, reason)
      setActiveQr(null)
      setLiveTotp(null)
      setFocusedSessionId(null)
      setMarkedStudents([])
      setPendingStudents([])
      setNotice(`Session #${sessionId} cancelled.`)
      await loadBootstrap(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel session.')
    } finally {
      setBusy(false)
    }
  }

  const handleManualFallback = async (student: LiveRosterStudent) => {
    if (!focusedSession) return
    const reason = window.prompt(
      `Manual fallback for ${student.full_name} (${student.roll_number}). Reason:`,
      'Phone battery dead / no mobile internet in class',
    )
    if (reason === null) return

    setError(null)
    try {
      await markManualFallback(focusedSession.id, student.student_id, reason)
      setNotice(`Manually marked ${student.full_name} (${student.roll_number}) Present (Audit logged).`)
      await syncLiveMonitor(focusedSession.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual fallback failed.')
    }
  }

  if (loading) {
    return (
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
        <div className="h-72 animate-pulse rounded-2xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs"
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
          className="flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          <span>{error}</span>
          <button type="button" onClick={() => void loadBootstrap(true)} className="inline-flex items-center gap-1 underline font-semibold cursor-pointer">
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>
      )}

      {/* Top Grid: Create Form + Active QR/TOTP Projector */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <section
          className="lg:col-span-5 rounded-[20px] border p-5"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <h2 className="text-sm font-bold">Prepare Attendance Session</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            Select class &amp; subject, then launch QR + 30-second Authenticator OTP roll call.
          </p>

          <form onSubmit={(e) => void handleCreate(e, true)} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="cc-class" className="mb-1 block text-xs font-semibold">
                Class
              </label>
              <select
                id="cc-class"
                value={classId}
                onChange={(e) => handleClassChange(Number(e.target.value))}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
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
              <label htmlFor="cc-subject" className="mb-1 block text-xs font-semibold">
                Subject
              </label>
              <select
                id="cc-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(Number(e.target.value))}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {filteredSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subject_code} — {s.subject_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cc-date" className="mb-1 block text-xs font-semibold">
                  Session Date
                </label>
                <input
                  id="cc-date"
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>

              <div>
                <label htmlFor="cc-mode" className="mb-1 block text-xs font-semibold">
                  QR Security Mode
                </label>
                <select
                  id="cc-mode"
                  value={qrMode}
                  onChange={(e) => setQrMode(e.target.value === 'static' ? 'static' : 'rotating')}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <option value="rotating">
                    Rotating ({settings?.default_qr_rotation_seconds ?? 20}s + 30s TOTP)
                  </option>
                  <option value="static">Static QR (1h) + 30s TOTP</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cc-topic" className="mb-1 block text-xs font-semibold">
                Lecture Topic (Optional)
              </label>
              <input
                id="cc-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. B+ Trees & Indexing"
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <ActionPill type="submit" variant="primary">
                <Play className="h-3.5 w-3.5" />
                <span>{busy ? 'Working...' : 'Create & Start QR'}</span>
              </ActionPill>

              <ActionPill
                type="button"
                variant="secondary"
                onClick={() => void handleCreate(new Event('submit') as unknown as FormEvent, false)}
              >
                <span>Save as Draft</span>
              </ActionPill>
            </div>
          </form>
        </section>

        <section className="lg:col-span-7">
          {focusedSession ? (
            <QrProjectorCard
              session={focusedSession}
              qr={activeQr}
              liveTotp={liveTotp}
              rotationIntervalSeconds={settings?.default_qr_rotation_seconds ?? 20}
              busy={busy}
              onRotateNow={() => handleRotateNow(focusedSession.id)}
              onCloseSession={() => handleClose(focusedSession.id)}
              onCancelSession={() => handleCancel(focusedSession.id)}
            />
          ) : (
            <div
              className="flex min-h-[320px] flex-col items-center justify-center rounded-[20px] border p-8 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div
                className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <QrCode className="h-6 w-6" style={{ color: 'var(--ink-muted)' }} />
              </div>
              <h3 className="text-sm font-bold">No Active QR Session Right Now</h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                Pick a class and subject on the left and click <strong>Create &amp; Start QR</strong>{' '}
                to launch the classroom QR + 30-second Google-Authenticator TOTP projector.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Live Attendance Roster Monitor & Manual Fallback (Visible during Active Session) */}
      {focusedSession && (
        <section
          className="rounded-[20px] border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">
                Live Attendance Monitor · {focusedSession.subject_code}
              </h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Auto-syncs every 2 seconds. Use Manual Fallback for students with dead phones or lost signal.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRosterTab('pending')}
                className="rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums cursor-pointer"
                style={
                  rosterTab === 'pending'
                    ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)', borderColor: 'var(--cta-bg)' }
                    : { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }
                }
              >
                Pending ({pendingStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setRosterTab('marked')}
                className="rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums cursor-pointer"
                style={
                  rosterTab === 'marked'
                    ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)', borderColor: 'var(--cta-bg)' }
                    : { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }
                }
              >
                Marked Present ({markedStudents.length})
              </button>
            </div>
          </div>

          <div
            className="max-h-72 overflow-y-auto rounded-xl border"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {rosterTab === 'pending' ? (
              pendingStudents.length === 0 ? (
                <div className="p-6 text-center text-xs" style={{ color: 'var(--status-ok-ink)' }}>
                  All active students have punched in for this session!
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <tbody>
                    {pendingStudents.map((stu) => (
                      <tr
                        key={stu.student_id}
                        className="border-b last:border-b-0"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <td className="py-2.5 px-4 font-mono font-semibold tabular-nums">
                          {stu.roll_number}
                        </td>
                        <td className="py-2.5 px-3 font-medium">{stu.full_name}</td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleManualFallback(stu)}
                            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          >
                            <UserCheck className="h-3 w-3" />
                            <span>Mark Present (Manual)</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : markedStudents.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                No student punches recorded yet.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <tbody>
                  {markedStudents.map((stu) => (
                    <tr
                      key={stu.student_id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold tabular-nums">
                        {stu.roll_number}
                      </td>
                      <td className="py-2.5 px-3 font-medium">{stu.full_name}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {stu.punch_time}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                          style={{
                            backgroundColor: 'var(--status-ok-bg)',
                            color: 'var(--status-ok-ink)',
                          }}
                        >
                          {stu.punch_method}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* Sessions Ledger */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Session History &amp; Drafts</h2>
          <span className="text-xs tabular-nums" style={{ color: 'var(--ink-muted)' }}>
            {sessions.length} recent session(s)
          </span>
        </div>

        <div
          className="overflow-x-auto rounded-2xl border"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-3 font-semibold">Subject &amp; Topic</th>
                <th className="py-3 px-3 font-semibold">Mode</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-3 font-semibold">Present / Absent</th>
                <th className="py-3 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                    No attendance sessions created yet.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums">{s.session_date}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold">
                        {s.subject_code} · {s.subject_name}
                      </div>
                      {s.topic && (
                        <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {s.topic}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 capitalize">{s.qr_mode}</td>
                    <td className="py-3 px-3">
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                        style={statusBadgeStyle(s.status)}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">
                      {s.present_count} Present · {s.absent_count} Absent
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {s.status === 'draft' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleStartDraft(s.id)}
                              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
                              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
                            >
                              <Play className="h-3 w-3" />
                              Start
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancel(s.id)}
                              className="rounded-full border p-1 cursor-pointer"
                              style={{ borderColor: 'var(--border-hairline)' }}
                              title="Cancel draft"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {s.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedSessionId(s.id)
                              void handleRotateNow(s.id)
                            }}
                            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          >
                            <QrCode className="h-3 w-3" />
                            Show QR
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
