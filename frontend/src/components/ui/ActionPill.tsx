import type { ReactNode } from 'react'

interface StatusLegendPillProps {
  dotColor: string
  label: string
}

export function StatusLegendPill({ dotColor, label }: StatusLegendPillProps) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--ink-secondary)',
      }}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: dotColor }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  )
}

interface ActionPillProps {
  children: ReactNode
  variant?: 'primary' | 'secondary'
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
}

export function ActionPill({
  children,
  variant = 'primary',
  onClick,
  type = 'button',
  disabled = false,
}: ActionPillProps) {
  const isPrimary = variant === 'primary'
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      style={
        isPrimary
          ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
          : {
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--ink-primary)',
              border: '1px solid var(--border-hairline)',
            }
      }
    >
      {children}
    </button>
  )
}
