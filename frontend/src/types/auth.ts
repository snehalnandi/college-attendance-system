export type UserRole = 'admin' | 'student'

export interface StudentSummary {
  id: number
  roll_number: string
  registration_number: string
  class_id: number
  class_name: string
  status: 'active' | 'inactive'
}

export interface AuthUser {
  id: number
  full_name: string
  email: string
  role: UserRole
  must_change_password: boolean
  is_active: boolean
  student: StudentSummary | null
}

export interface MeResponse {
  ok: true
  authenticated: boolean
  db_configured: boolean
  user: AuthUser | null
  csrf_token: string | null
}

export interface LoginResponse {
  ok: true
  user: AuthUser
  csrf_token: string
}
