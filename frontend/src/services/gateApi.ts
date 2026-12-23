import { apiFetch } from '../lib/apiClient'
import type {
  AdminGateDailyLogsResponse,
  GateAction,
  GateDeviceItem,
  GatePunchReceipt,
  GateQrResponse,
  StudentGateStatusResponse,
} from '../types/gate'

export async function fetchGateQr(): Promise<GateQrResponse> {
  return apiFetch('/api/gate/qr.php')
}

export async function activateGateDevice(
  deviceName: string,
  signOutAdmin = false,
): Promise<{ ok: true; device: GateDeviceItem; signed_out_admin: boolean }> {
  return apiFetch('/api/gate/activate.php', {
    method: 'POST',
    body: JSON.stringify({
      device_name: deviceName,
      sign_out_admin: signOutAdmin,
    }),
  })
}

export async function deactivateGateDevice(
  deviceId: number,
): Promise<{ ok: true; device: { id: number; device_name: string; is_active: boolean } }> {
  return apiFetch('/api/gate/deactivate.php', {
    method: 'POST',
    body: JSON.stringify({ device_id: deviceId }),
  })
}

export async function fetchStudentGateStatus(): Promise<StudentGateStatusResponse> {
  return apiFetch('/api/gate/status.php')
}

export async function punchCollegeGate(
  action: GateAction,
  qrPayload: string,
): Promise<{ ok: true; record: GatePunchReceipt }> {
  return apiFetch('/api/gate/punch.php', {
    method: 'POST',
    body: JSON.stringify({ action, qr_payload: qrPayload }),
  })
}

export async function fetchGateDailyLogs(params: {
  date?: string
  filter?: string
  classId?: number
  search?: string
}): Promise<AdminGateDailyLogsResponse> {
  const qs = new URLSearchParams()
  if (params.date) qs.set('date', params.date)
  if (params.filter) qs.set('filter', params.filter)
  if (params.classId && params.classId > 0) qs.set('class_id', String(params.classId))
  if (params.search) qs.set('search', params.search)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`/api/gate/daily-logs.php${suffix}`)
}
