import { apiFetch } from '../lib/apiClient'
import type {
  AuditLogRow,
  MatrixResponse,
  PunchReceipt,
  PunchStepResponse,
  StudentActiveSession,
} from '../types/attendance'
import type { LiveSessionMonitorResponse } from '../types/sessions'

export async function fetchStudentActiveSessions(): Promise<{
  ok: true
  require_totp_on_punch?: boolean
  sessions: StudentActiveSession[]
}> {
  return apiFetch('/api/student/active-sessions.php')
}

export async function submitQrPunch(qrPayload: string): Promise<PunchStepResponse> {
  return apiFetch('/api/attendance/punch.php', {
    method: 'POST',
    body: JSON.stringify({
      method: 'qr_scan',
      qr_payload: qrPayload,
    }),
  })
}

export async function submitManualCodePunch(
  sessionId: number,
  secret: string,
): Promise<PunchStepResponse> {
  return apiFetch('/api/attendance/punch.php', {
    method: 'POST',
    body: JSON.stringify({
      method: 'manual_code',
      session_id: sessionId,
      secret,
    }),
  })
}

export async function verifyOtpPunch(
  challengeToken: string,
  otp: string,
): Promise<{ ok: true; record: PunchReceipt }> {
  return apiFetch('/api/attendance/verify-otp.php', {
    method: 'POST',
    body: JSON.stringify({
      challenge_token: challengeToken,
      otp,
    }),
  })
}

export async function fetchLiveSessionMonitor(
  sessionId: number,
): Promise<LiveSessionMonitorResponse> {
  return apiFetch(`/api/sessions/live-status.php?session_id=${sessionId}`)
}

export async function markManualFallback(
  sessionId: number,
  studentId: number,
  reason: string,
): Promise<{ ok: true; record_id: number }> {
  return apiFetch('/api/attendance/manual-fallback.php', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, student_id: studentId, reason }),
  })
}

export async function fetchAttendanceMatrix(params: {
  classId?: number
  subjectId?: number
  search?: string
}): Promise<MatrixResponse> {
  const qs = new URLSearchParams()
  if (params.classId && params.classId > 0) qs.set('class_id', String(params.classId))
  if (params.subjectId && params.subjectId > 0) qs.set('subject_id', String(params.subjectId))
  if (params.search) qs.set('search', params.search)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`/api/attendance/matrix.php${suffix}`)
}

export async function correctAttendanceRecord(input: {
  session_id: number
  student_id: number
  attendance_status: 'present' | 'late' | 'absent' | 'excused'
  reason: string
}): Promise<{ ok: true }> {
  return apiFetch('/api/attendance/correct.php', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function fetchAuditLogs(params: {
  action?: string
  search?: string
}): Promise<{ ok: true; logs: AuditLogRow[]; actions: string[] }> {
  const qs = new URLSearchParams()
  if (params.action && params.action !== 'all') qs.set('action', params.action)
  if (params.search) qs.set('search', params.search)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`/api/audit-logs/index.php${suffix}`)
}
