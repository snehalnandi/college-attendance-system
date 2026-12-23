import { CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react'
import Papa from 'papaparse'
import { useState, type ChangeEvent } from 'react'
import { importStudentsCsv } from '../../services/studentApi'
import type {
  ClassOption,
  CsvImportRowInput,
  ImportedCredential,
} from '../../types/students'

interface CsvImportModalProps {
  classes: ClassOption[]
  onClose: () => void
  onImported: () => void
}

const SAMPLE_FIRST_NAMES = [
  'Ananya', 'Rohan', 'Meera', 'Kabir', 'Diya', 'Arjun', 'Sneha', 'Vikram', 'Ishita', 'Soham',
  'Priya', 'Aditya', 'Riya', 'Nikhil', 'Tanvi', 'Karan', 'Puja', 'Dev', 'Neha', 'Siddharth',
  'Aisha', 'Rahul', 'Shreya', 'Pranav', 'Moumita', 'Subham', 'Tania', 'Sayak', 'Debjani', 'Ritik',
  'Poulomi', 'Sayan', 'Ankita', 'Gaurav', 'Rupsa', 'Souvik', 'Nandini', 'Abhishek', 'Swati', 'Harsh',
  'Mitali', 'Rajesh', 'Payel', 'Vivek', 'Brishti', 'Koushik', 'Madhura', 'Suman', 'Trisha',
]

const SAMPLE_LAST_NAMES = [
  'Pal', 'Sen', 'Das', 'Bose', 'Dutta', 'Chatterjee', 'Mukherjee', 'Roy', 'Banerjee', 'Ghosh',
]

function buildSynthetic49SampleCsv(): string {
  const lines = ['full_name,email,roll_number,registration_number,phone']
  for (let i = 2; i <= 50; i++) {
    const pad = String(i).padStart(3, '0')
    const first = SAMPLE_FIRST_NAMES[(i - 2) % SAMPLE_FIRST_NAMES.length]
    const last = SAMPLE_LAST_NAMES[(i - 2) % SAMPLE_LAST_NAMES.length]
    lines.push(
      `${first} ${last},student${pad}@campusattend.test,CS-${pad},REG-2026-${pad},+91-90000${pad}`,
    )
  }
  return lines.join('\n')
}

function downloadTextFile(filename: string, content: string): void {
  // UTF-8 BOM makes Microsoft Excel open Unicode names reliably
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function CsvImportModal({ classes, onClose, onImported }: CsvImportModalProps) {
  const [classId, setClassId] = useState<number>(classes[0]?.id ?? 0)
  const [rows, setRows] = useState<CsvImportRowInput[]>([])
  const [fileName, setFileName] = useState<string | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [credentials, setCredentials] = useState<ImportedCredential[] | null>(null)

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    setParseError(null)
    setSubmitError(null)
    setCredentials(null)
    if (!file) return

    setFileName(file.name)
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        if (result.errors.length > 0) {
          setParseError(`CSV parse error on row ${result.errors[0].row ?? '?'}: ${result.errors[0].message}`)
          setRows([])
          return
        }
        const mapped: CsvImportRowInput[] = result.data.map((raw) => ({
          full_name: (raw.full_name ?? '').trim(),
          email: (raw.email ?? '').trim(),
          roll_number: (raw.roll_number ?? '').trim(),
          registration_number: (raw.registration_number ?? '').trim(),
          phone: (raw.phone ?? '').trim(),
        }))
        if (mapped.length === 0) {
          setParseError('CSV contains no data rows.')
          setRows([])
          return
        }
        setRows(mapped)
      },
      error: (err) => {
        setParseError(err.message)
      },
    })
  }

  const handleImport = async () => {
    setSubmitError(null)
    setSubmitting(true)
    try {
      const res = await importStudentsCsv(classId, rows)
      setCredentials(res.credentials)
      onImported()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Bulk import failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDownloadCredentials = () => {
    if (!credentials) return
    const csv = Papa.unparse(credentials)
    downloadTextFile('campusattend_student_initial_credentials.csv', csv)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="csv-modal-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[20px] border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="csv-modal-title" className="text-base font-bold">
              Bulk CSV Import (Up to 200 Students)
            </h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Required headers: <code>full_name, email, roll_number, registration_number</code> (optional: <code>phone</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {credentials ? (
          <div className="space-y-4">
            <div
              className="rounded-2xl border p-4 text-xs"
              style={{
                backgroundColor: 'var(--status-ok-bg)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--status-ok-ink)',
              }}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="h-4 w-4" />
                <span>{credentials.length} students provisioned atomically!</span>
              </div>
              <p className="mt-1">
                Download the initial password sheet below right now. For security, plaintext passwords
                are hashed in MySQL and cannot be displayed again.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadCredentials}
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Initial Credentials CSV</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-[220px] flex-1">
                <label htmlFor="csv-class" className="mb-1 block text-xs font-semibold">
                  Target Class
                </label>
                <select
                  id="csv-class"
                  value={classId}
                  onChange={(e) => setClassId(Number(e.target.value))}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.academic_year})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadTextFile('sample_49_synthetic_students.csv', buildSynthetic49SampleCsv())
                }
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Download 49 Synthetic Sample Rows (CS-002..CS-050)</span>
              </button>
            </div>

            <label
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Upload className="mb-2 h-5 w-5" style={{ color: 'var(--ink-muted)' }} />
              <span className="text-xs font-semibold">
                {fileName ? `Selected: ${fileName}` : 'Choose CSV file to preview'}
              </span>
              <span className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                Runs full validation inside one MySQL transaction (all or nothing).
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {(parseError || submitError) && (
              <div
                role="alert"
                className="rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--cell-absent-bg)',
                  borderColor: 'var(--cell-absent-bar)',
                  color: 'var(--cell-absent-ink)',
                }}
              >
                {parseError ?? submitError}
              </div>
            )}

            {rows.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold tabular-nums">
                  Preview ({rows.length} rows ready — showing first 5):
                </div>
                <div
                  className="overflow-x-auto rounded-xl border"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr
                        className="border-b"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <th className="p-2">Roll</th>
                        <th className="p-2">Name</th>
                        <th className="p-2">Email</th>
                        <th className="p-2">Reg No</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 5).map((r, i) => (
                        <tr
                          key={`${r.roll_number}-${i}`}
                          className="border-b last:border-b-0"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <td className="p-2 font-mono">{r.roll_number}</td>
                          <td className="p-2 font-medium">{r.full_name}</td>
                          <td className="p-2">{r.email}</td>
                          <td className="p-2 font-mono">{r.registration_number}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rows.length === 0 || submitting}
                onClick={() => void handleImport()}
                className="rounded-full px-5 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
              >
                {submitting ? `Provisioning ${rows.length} students...` : `Import ${rows.length} Students`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
