import type { ClassOption } from './students'

export interface AdminOverviewMetrics {
  active_students: number
  inactive_students: number
  today_sessions: number
  today_present: number | string
  today_absent: number | string
  active_sessions_count: number
  overall_attendance_pct: number
  at_risk_count: number
  threshold_pct: number
  college_name: string
}

export interface ActiveSessionSummary {
  id: number
  session_date: string
  start_time: string | null
  class_name: string
  subject_code: string
  subject_name: string
  enrolled_count: number
  present_count: number
}

export interface TrendPoint {
  id: number
  session_date: string
  subject_code: string
  attended_count: number
  eligible_count: number
  pct: number
}

export interface SubjectStanding {
  id: number
  subject_code: string
  subject_name: string
  closed_sessions: number
  attended_total: number | string
  eligible_total: number | string
  attendance_pct: number
}

export interface AtRiskStudent {
  id: number
  roll_number: string
  full_name: string
  class_name: string
  attended: number
  eligible: number
  pct: number
}

export interface RecentActivityItem {
  id: number
  action: string
  entity_type: string
  target_id: number | null
  reason: string | null
  created_at: string
  actor_name: string
}

export interface AdminDashboardResponse {
  ok: true
  overview: AdminOverviewMetrics
  active_sessions: ActiveSessionSummary[]
  trend: TrendPoint[]
  subject_standings: SubjectStanding[]
  at_risk_students: AtRiskStudent[]
  recent_activity: RecentActivityItem[]
}

export interface StudentOverallSummary {
  attended: number
  eligible: number
  pct: number | null
  threshold_pct: number
  below_threshold: boolean
}

export interface StudentSubjectSummary {
  subject_id: number
  subject_code: string
  subject_name: string
  attended: number
  eligible: number
  pct: number | null
}

export interface StudentHistoryItem {
  session_id: number
  session_date: string
  topic: string | null
  session_status: 'active' | 'closed' | 'cancelled'
  subject_code: string
  subject_name: string
  attendance_status: 'present' | 'late' | 'absent' | 'excused' | null
  punch_time: string | null
  punch_method: string | null
  remarks: string | null
}

export interface StudentPortalOverviewData {
  overall: StudentOverallSummary
  subjects: StudentSubjectSummary[]
  history: StudentHistoryItem[]
}

export type ReportType = 'daily' | 'monthly' | 'subject' | 'student'

export interface ReportSubjectOption {
  id: number
  subject_code: string
  subject_name: string
}

export interface DailyReportRow {
  session_id: number
  session_date: string
  session_status: 'draft' | 'active' | 'closed' | 'cancelled'
  subject_code: string
  subject_name: string
  topic: string | null
  present_count: number | string
  late_count: number | string
  absent_count: number | string
  excused_count: number | string
}

export interface MonthlyReportRow {
  student_id: number
  roll_number: string
  registration_number: string
  full_name: string
  enrollment_status: 'active' | 'inactive'
  present_count: number | string
  late_count: number | string
  absent_count: number | string
  excused_count: number | string
  attended_sessions: number | string
  eligible_sessions: number | string
  attendance_pct: number
  below_threshold: boolean
}

export interface SubjectReportRow {
  subject_id: number
  subject_code: string
  subject_name: string
  closed_sessions: number
  cancelled_sessions: number
  attended_total: number | string
  eligible_total: number | string
  attendance_pct: number
}

export interface StudentReportRow extends MonthlyReportRow {
  email: string
}

export type AnyReportRow =
  | DailyReportRow
  | MonthlyReportRow
  | SubjectReportRow
  | StudentReportRow

export interface ReportResponse {
  ok: true
  type: ReportType
  classes: ClassOption[]
  selected_class_id: number
  subjects: ReportSubjectOption[]
  threshold_pct: number
  date: string
  month: string
  subject_id: number
  rows: AnyReportRow[]
}

export interface SystemSettings {
  college_name: string
  attendance_threshold_pct: number
  default_qr_rotation_seconds: number
  qr_grace_seconds: number
  require_totp_on_punch: number
  count_late_as_present: number
  excused_policy: 'exclude' | 'count_present' | 'count_absent'
}
