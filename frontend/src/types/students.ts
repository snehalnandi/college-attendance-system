export interface ClassOption {
  id: number
  name: string
  department: string
  semester: number
  academic_year: string
}

export interface StudentRecord {
  id: number
  user_id: number
  class_id: number
  roll_number: string
  registration_number: string
  phone: string | null
  status: 'active' | 'inactive'
  enrolled_on: string
  created_at: string
  full_name: string
  email: string
  must_change_password: boolean
  class_name: string
  department?: string
  semester?: number
  academic_year?: string
}

export interface StudentsSummary {
  total: number
  active: number
  inactive: number
}

export interface StudentAuditEntry {
  id: number
  action: string
  old_value: string | null
  new_value: string | null
  reason: string | null
  created_at: string
  actor_name: string
}

export interface ImportedCredential {
  full_name: string
  email: string
  roll_number: string
  registration_number: string
  temp_password: string
}

export interface CsvImportRowInput {
  full_name: string
  email: string
  roll_number: string
  registration_number: string
  phone?: string
  enrolled_on?: string
}
