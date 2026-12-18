import Money from './Money'
import { percent } from '../lib/format'

/** Donut SVG ringan tanpa library chart. data: [{ key, label, value, color, emoji }] */
export default function DonutChart({ data, size = 168, thickness = 24, centerLabel = 'Total' }) {
  const items = data.filter((d) => d.value > 0)
  const total = items.reduce((s, d) => s + d.value, 0)
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  const gap = items.length > 1 ? 2 : 0
  const center = size / 2

  let offset = 0
  const arcs = items.map((d) => {
    const len = (d.value / total) * c
    const arc = (
      <circle
        key={d.key}
        cx={center}
        cy={center}
        r={r}
        fill="none"
        stroke={d.color}
        strokeWidth={thickness}
        strokeDasharray={`${Math.max(len - gap, 0.5)} ${c}`}
        strokeDashoffset={-offset}
        transform={`rotate(-90 ${center} ${center})`}
      />
    )
    offset += len
    return arc
  })

  return (
    <div className="donut">
      <div className="donut-figure" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Grafik per kategori">
          <circle cx={center} cy={center} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={thickness} />
          {total > 0 && arcs}
        </svg>
        <div className="donut-center">
          <span>{centerLabel}</span>
          <strong>
            <Money value={total} />
          </strong>
        </div>
      </div>

      {total > 0 ? (
        <ul className="legend">
          {data.map((d) => (
            <li key={d.key}>
              <span className="legend-dot" style={{ background: d.color }} />
              <span className="legend-label">
                {d.emoji} {d.label}
              </span>
              <span className="legend-pct">{percent(d.value, total)}%</span>
              <Money className="legend-val" value={d.value} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-small">Belum ada pengeluaran pada periode ini.</p>
      )}
    </div>
  )
}
