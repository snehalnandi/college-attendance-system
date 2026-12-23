import { apiFetch } from '../lib/apiClient'
import type {
  AdminDashboardResponse,
  ReportResponse,
  ReportType,
  StudentPortalOverviewData,
  SystemSettings,
} from '../types/reports'

export async function fetchAdminDashboard(): Promise<AdminDashboardResponse> {
  return apiFetch<AdminDashboardResponse>('/api/admin/dashboard.php')
}

export async function fetchStudentOverview(params?: {
  subjectId?: number
  status?: string
}): Promise<{ ok: true } & StudentPortalOverviewData> {
  const qs = new URLSearchParams()
  if (params?.subjectId && params.subjectId > 0) qs.set('subject_id', String(params.subjectId))
  if (params?.status && params.status !== 'all') qs.set('status', params.status)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`/api/student/overview.php${suffix}`)
}

export async function fetchReport(params: {
  type: ReportType
  classId?: number
  date?: string
  month?: string
  subjectId?: number
}): Promise<ReportResponse> {
  const qs = new URLSearchParams()
  qs.set('type', params.type)
  if (params.classId && params.classId > 0) qs.set('class_id', String(params.classId))
  if (params.date) qs.set('date', params.date)
  if (params.month) qs.set('month', params.month)
  if (params.subjectId && params.subjectId > 0) qs.set('subject_id', String(params.subjectId))
  return apiFetch<ReportResponse>(`/api/reports/index.php?${qs.toString()}`)
}

export function buildReportCsvUrl(params: {
  type: ReportType
  classId?: number
  date?: string
  month?: string
  subjectId?: number
}): string {
  const qs = new URLSearchParams()
  qs.set('type', params.type)
  if (params.classId && params.classId > 0) qs.set('class_id', String(params.classId))
  if (params.date) qs.set('date', params.date)
  if (params.month) qs.set('month', params.month)
  if (params.subjectId && params.subjectId > 0) qs.set('subject_id', String(params.subjectId))
  return `/api/reports/export-csv.php?${qs.toString()}`
}

export async function fetchSystemSettings(): Promise<{ ok: true; settings: SystemSettings }> {
  return apiFetch('/api/settings/index.php')
}

export async function updateSystemSettings(
  payload: SystemSettings,
): Promise<{ ok: true; settings: SystemSettings }> {
  return apiFetch('/api/settings/update.php', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
