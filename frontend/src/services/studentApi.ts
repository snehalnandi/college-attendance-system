import { apiFetch } from '../lib/apiClient'
import type { StudentPortalOverviewData } from '../types/reports'
import type {
  ClassOption,
  CsvImportRowInput,
  ImportedCredential,
  StudentAuditEntry,
  StudentRecord,
  StudentsSummary,
} from '../types/students'

export interface ListStudentsResponse {
  ok: true
  students: StudentRecord[]
  summary: StudentsSummary
  classes: ClassOption[]
}

export interface ShowStudentResponse {
  ok: true
  student: StudentRecord
  audit_logs: StudentAuditEntry[]
  classes: ClassOption[]
  attendance: StudentPortalOverviewData
}

export interface StudentFormInput {
  id?: number
  full_name: string
  email: string
  roll_number: string
  registration_number: string
  class_id: number
  phone: string
  enrolled_on: string
  password?: string
}

export async function fetchStudents(params: {
  search?: string
  status?: string
  classId?: number
}): Promise<ListStudentsResponse> {
  const qs = new URLSearchParams()
  if (params.search) qs.set('search', params.search)
  if (params.status && params.status !== 'all') qs.set('status', params.status)
  if (params.classId && params.classId > 0) qs.set('class_id', String(params.classId))

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<ListStudentsResponse>(`/api/students/index.php${suffix}`)
}

export async function fetchStudentById(id: number): Promise<ShowStudentResponse> {
  return apiFetch<ShowStudentResponse>(`/api/students/show.php?id=${id}`)
}

export async function createStudent(input: StudentFormInput): Promise<{
  ok: true
  student: StudentRecord
  generated_password: string | null
}> {
  return apiFetch('/api/students/create.php', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateStudent(input: StudentFormInput): Promise<{
  ok: true
  student: StudentRecord
}> {
  return apiFetch('/api/students/update.php', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function toggleStudentStatus(
  id: number,
  status: 'active' | 'inactive',
  reason: string,
): Promise<{ ok: true; student: StudentRecord }> {
  return apiFetch('/api/students/toggle-status.php', {
    method: 'POST',
    body: JSON.stringify({ id, status, reason }),
  })
}

export async function importStudentsCsv(
  classId: number,
  rows: CsvImportRowInput[],
): Promise<{
  ok: true
  imported_count: number
  credentials: ImportedCredential[]
}> {
  return apiFetch('/api/students/import-csv.php', {
    method: 'POST',
    body: JSON.stringify({ class_id: classId, rows }),
  })
}
