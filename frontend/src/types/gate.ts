export type GateAction = 'entry' | 'exit'
export type GateNextAction = 'entry' | 'exit' | 'completed'

export interface GateQrResponse {
  ok: true
  device_id: number
  device_name: string
  qr_payload: string
  seconds_remaining: number
  step_seconds: number
  server_time: string
  server_date: string
}

export interface GateDeviceItem {
  id: number
  device_name: string
  is_active: boolean
  is_this_browser: boolean
  activated_by_name: string
  activated_at: string
  deactivated_by_name: string | null
  deactivated_at: string | null
}

export interface StudentGateLogItem {
  id?: number
  gate_date: string
  entry_time: string | null
  exit_time: string | null
  entry_device_name: string | null
  exit_device_name: string | null
}

export interface StudentGateStatusResponse {
  ok: true
  server_date: string
  server_time: string
  today: StudentGateLogItem
  next_action: GateNextAction
  student_pass: {
    qr_payload: string
    seconds_remaining: number
    step_seconds: number
  }
  history: StudentGateLogItem[]
}

export interface GatePunchReceipt {
  action: GateAction
  gate_date: string
  entry_time: string | null
  exit_time: string | null
  device_name: string
  next_action: GateNextAction
}

export interface AdminGateStudentRow {
  student_id: number
  roll_number: string
  registration_number: string
  full_name: string
  class_name: string
  entry_time: string | null
  exit_time: string | null
  entry_device_name: string | null
  exit_device_name: string | null
  gate_status: 'inside' | 'exited' | 'not_entered'
}

export interface AdminGateDailyLogsResponse {
  ok: true
  date: string
  server_date: string
  filter: 'all' | 'pending_exit' | 'completed' | 'not_entered'
  classes: { id: number; name: string; academic_year: string }[]
  summary: {
    total_students: number
    entered_count: number
    pending_exit_count: number
    completed_count: number
    not_entered_count: number
  }
  rows: AdminGateStudentRow[]
  devices: GateDeviceItem[]
}
