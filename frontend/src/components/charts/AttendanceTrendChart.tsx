import { useState } from 'react'
import type { TrendPoint } from '../../types/reports'

interface AttendanceTrendChartProps {
  points: TrendPoint[]
  thresholdPct: number
}

export function AttendanceTrendChart({ points, thresholdPct }: AttendanceTrendChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  if (points.length === 0) {
    return (
      <div
        className="flex h-52 items-center justify-center rounded-2xl border text-xs"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--ink-muted)',
        }}
      >
        No closed attendance sessions yet. Close a session in the Control Centre to populate trend metrics.
      </div>
    )
  }

  const width = 640
  const height = 210
  const padLeft = 42
  const padRight = 22
  const padTop = 18
  const padBottom = 34
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const getX = (idx: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW
  const getY = (pct: number) => padTop + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH

  const linePoints = points.map((p, idx) => `${getX(idx).toFixed(1)},${getY(p.pct).toFixed(1)}`).join(' ')
  const areaPoints = `${getX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ${linePoints} ${getX(points.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)}`
  const thresholdY = getY(thresholdPct)
  const highlighted = activeIndex !== null ? points[activeIndex] : points[points.length - 1]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--ink-muted)' }}>
          Last {points.length} finalized session{points.length === 1 ? '' : 's'}
        </span>
        {highlighted && (
          <div className="font-mono text-[11px] tabular-nums font-semibold">
            {highlighted.subject_code} · {highlighted.session_date} ·{' '}
            <span>{highlighted.pct}%</span>{' '}
            <span style={{ color: 'var(--ink-muted)' }}>
              ({highlighted.attended_count}/{highlighted.eligible_count})
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Attendance percentage trend across recent closed sessions"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick)
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border-hairline)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fontFamily="var(--font-mono)"
                fill="var(--ink-muted)"
              >
                {tick}%
              </text>
            </g>
          )
        })}

        {/* Policy minimum threshold line */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={thresholdY}
          y2={thresholdY}
          stroke="var(--cell-absent-bar)"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />
        <text
          x={width - padRight}
          y={Math.max(12, thresholdY - 5)}
          textAnchor="end"
          fontSize="10"
          fontFamily="var(--font-mono)"
          fontWeight="600"
          fill="var(--cell-absent-bar)"
        >
          {thresholdPct}% Min
        </text>

        <polygon points={areaPoints} fill="var(--cta-bg)" opacity="0.06" />
        <polyline
          fill="none"
          stroke="var(--ink-primary)"
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />

        {points.map((p, idx) => {
          const cx = getX(idx)
          const cy = getY(p.pct)
          const isSelected = activeIndex === idx
          const below = p.pct < thresholdPct
          return (
            <g
              key={p.id}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 5.5 : 4}
                fill={below ? 'var(--cell-absent-bar)' : 'var(--bg-surface)'}
                stroke="var(--ink-primary)"
                strokeWidth="2"
              />
              {(points.length <= 8 || idx === 0 || idx === points.length - 1 || idx % 2 === 0) && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {p.subject_code}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
