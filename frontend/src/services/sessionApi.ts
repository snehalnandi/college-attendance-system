import { apiFetch } from '../lib/apiClient'
import type {
  ActiveQrData,
  AttendanceSession,
  ControlBootstrapResponse,
  QrMode,
} from '../types/sessions'

export async function fetchControlBootstrap(): Promise<ControlBootstrapResponse> {
  return apiFetch<ControlBootstrapResponse>('/api/sessions/index.php')
}

export async function createSession(input: {
  class_id: number
  subject_id: number
  session_date: string
  topic: string
  qr_mode: QrMode
  start_now: boolean
}): Promise<{
  ok: true
  session: AttendanceSession
  qr: ActiveQrData | null
}> {
  return apiFetch('/api/sessions/create.php', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function startSession(sessionId: number): Promise<{
  ok: true
  session: AttendanceSession
  qr: ActiveQrData
}> {
  return apiFetch('/api/sessions/start.php', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  })
}

export async function rotateSessionQr(sessionId: number): Promise<{
  ok: true
  session: AttendanceSession
  qr: ActiveQrData
}> {
  return apiFetch('/api/sessions/rotate-qr.php', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  })
}

export async function closeSession(sessionId: number): Promise<{
  ok: true
  session: AttendanceSession
  auto_marked_absent: number
}> {
  return apiFetch('/api/sessions/close.php', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  })
}

export async function cancelSession(
  sessionId: number,
  reason: string,
): Promise<{
  ok: true
  session: AttendanceSession
}> {
  return apiFetch('/api/sessions/cancel.php', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, reason }),
  })
}
