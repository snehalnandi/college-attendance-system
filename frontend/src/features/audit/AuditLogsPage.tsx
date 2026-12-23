import { ClipboardList, RefreshCw, Shield } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ActionPill } from '../../components/ui/ActionPill'
import { fetchAuditLogs } from '../../services/attendanceApi'
import type { AuditLogRow } from '../../types/attendance'

export function AuditLogsPage({ searchQuery }: { searchQuery: string }) {
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [actions, setActions] = useState<string[]>([])
  const [actionFilter, setActionFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchAuditLogs({ action: actionFilter, search: searchQuery })
      setLogs(res.logs)
      setActions(res.actions)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load audit logs.')
    } finally {
      setLoading(false)
    }
  }, [actionFilter, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => {
      void loadLogs()
    }, 150)
    return () => clearTimeout(t)
  }, [loadLogs])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Append-Only Engine Protected (SQLSTATE 45000)</span>
          </span>

          <select
            aria-label="Filter audit action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-full border px-3.5 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <option value="all">All Actions</option>
            {actions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <ActionPill variant="secondary" onClick={() => void loadLogs()}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </ActionPill>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--cell-absent-bg)',
            borderColor: 'var(--cell-absent-bar)',
            color: 'var(--cell-absent-ink)',
          }}
        >
          {error}
        </div>
      )}

      <div
        className="overflow-x-auto rounded-2xl border"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <th className="py-3 px-4 font-semibold">Timestamp</th>
              <th className="py-3 px-3 font-semibold">Actor</th>
              <th className="py-3 px-3 font-semibold">Action</th>
              <th className="py-3 px-3 font-semibold">Entity</th>
              <th className="py-3 px-3 font-semibold">Reason &amp; State Diff</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td colSpan={5} className="p-3.5">
                    <div className="h-5 animate-pulse rounded-lg" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                  </td>
                </tr>
              ))
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center">
                  <ClipboardList className="mx-auto mb-2 h-6 w-6" style={{ color: 'var(--ink-muted)' }} />
                  <p className="font-semibold">No audit logs match this filter</p>
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr
                  key={log.id}
                  className="border-b last:border-b-0 align-top"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <td className="py-3 px-4 font-mono text-[11px] tabular-nums whitespace-nowrap">
                    {log.created_at}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold">{log.actor_name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {log.actor_role}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className="inline-block rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] tabular-nums">
                    {log.entity_type}
                    {log.target_id !== null ? ` #${log.target_id}` : ''}
                  </td>
                  <td className="py-3 px-3 space-y-1">
                    {log.reason && <div className="font-medium">{log.reason}</div>}
                    {(log.old_value || log.new_value) && (
                      <div
                        className="rounded-lg border p-2 font-mono text-[10px] break-all"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {log.old_value && <div>OLD: {log.old_value}</div>}
                        {log.new_value && <div>NEW: {log.new_value}</div>}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
