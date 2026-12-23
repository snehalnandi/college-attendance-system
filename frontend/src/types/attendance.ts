export interface StudentActiveSession {
  id: number
  session_date: string
  topic: string | null
  start_time: string | null
  qr_mode: 'rotating' | 'static'
  class_name: string
  subject_name: string
  subject_code: string
  teacher_name: string
  already_punched: boolean
  attendance_status: 'present' | 'absent' | 'late' | 'excused' | null
  punch_time: string | null
  punch_method: 'qr_scan' | 'manual_code' | 'manual_teacher' | 'auto_close' | null
}

export interface PunchReceipt {
  id: number
  session_id: number
  subject_name: string
  subject_code: string
  attendance_status: string
  punch_time: string
  punch_method: string
  totp_verified?: boolean
}

export interface OtpChallengeStep {
  ok: true
  step: 'otp_required'
  challenge_token: string
  expires_in_seconds: number
  max_attempts: number
  session_id: number
  subject_name: string
  subject_code: string
  punch_method: 'qr_scan' | 'manual_code'
}

export interface DirectRecordedStep {
  ok: true
  step: 'recorded'
  record: PunchReceipt
}

export type PunchStepResponse = OtpChallengeStep | DirectRecordedStep

export interface MatrixSessionCol {
  id: number
  session_date: string
  status: 'active' | 'closed' | 'cancelled'
  topic: string | null
  subject_code: string
  subject_name: string
}

export interface MatrixCellData {
  status: 'present' | 'late' | 'absent' | 'excused' | 'cancelled' | 'pending' | 'none'
  remarks: string | null
  punch_time?: string | null
  punch_method: string | null
}

export interface MatrixStudentRow {
  id: number
  roll_number: string
  full_name: string
  enrollment_status: 'active' | 'inactive'
  cells: Record<string, MatrixCellData>
}

export interface MatrixResponse {
  ok: true
  classes: { id: number; name: string; academic_year: string }[]
  selected_class_id: number
  subjects: { id: number; subject_name: string; subject_code: string }[]
  sessions: MatrixSessionCol[]
  students: MatrixStudentRow[]
  summary: {
    present_pct: number
    late_pct: number
    absent_pct: number
    cancelled_count: number
    total_records: number
  }
}

export interface AuditLogRow {
  id: number
  actor_id: number
  actor_role: string
  actor_name: string
  actor_email: string
  action: string
  entity_type: string
  target_id: number | null
  old_value: string | null
  new_value: string | null
  reason: string | null
  created_at: string
}
