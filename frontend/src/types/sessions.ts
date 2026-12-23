import type { ClassOption } from './students'

export interface SubjectOption {
  id: number
  class_id: number
  subject_name: string
  subject_code: string
}

export type SessionStatus = 'draft' | 'active' | 'closed' | 'cancelled'
export type QrMode = 'rotating' | 'static'

export interface TotpData {
  code: string
  seconds_remaining: number
  step_seconds: number
}

export interface AttendanceSession {
  id: number
  class_id: number
  subject_id: number
  teacher_id: number
  session_date: string
  topic: string | null
  start_time: string | null
  end_time: string | null
  status: SessionStatus
  qr_mode: QrMode
  qr_ttl_seconds: number
  created_at: string
  class_name: string
  subject_name: string
  subject_code: string
  teacher_name: string
  active_enrolled_count: number
  present_count: number
  absent_count: number
}

export interface ActiveQrData {
  session_id: number
  token: string
  manual_code: string
  qr_payload: string
  expires_at: string
  ttl_seconds: number
  rotation_count: number
  totp?: TotpData | null
}

export interface SystemSettingsSummary {
  college_name: string
  attendance_threshold_pct: number
  default_qr_rotation_seconds: number
  qr_grace_seconds: number
  require_totp_on_punch: number
  count_late_as_present: number
  excused_policy: 'exclude' | 'count_present' | 'count_absent'
}

export interface ControlBootstrapResponse {
  ok: true
  classes: ClassOption[]
  subjects: SubjectOption[]
  settings: SystemSettingsSummary
  sessions: AttendanceSession[]
}

export interface LiveRosterStudent {
  student_id: number
  roll_number: string
  full_name: string
  email: string
  record_id: number | null
  attendance_status: string | null
  punch_time: string | null
  punch_method: string | null
  remarks: string | null
}

export interface LiveSessionMonitorResponse {
  ok: true
  session: AttendanceSession
  totp: TotpData | null
  marked: LiveRosterStudent[]
  pending: LiveRosterStudent[]
}
