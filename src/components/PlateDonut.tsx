// Тарелка-кольцо по макету «Сегодня»: доли групп и отклонение в центре.
import { GROUPS, GROUP_LABEL, TARGET } from '../domain/types'
import type { Group } from '../domain/types'

export const GROUP_COLOR: Record<Group, string> = {
  vegetables: 'var(--veg)', fruits: 'var(--fruit)', whole_grains: 'var(--grain)', protein: 'var(--protein)', outside: 'var(--outside)',
}

export function PlateDonut(props: { dist: Record<Group, number>; deviation: number | null; size?: number; caption?: boolean }) {
  const r = 60
  const c = 2 * Math.PI * r
  let offset = 0
  const label = props.deviation == null
    ? 'Тарелка пуста'
    : 'Тарелка: ' + GROUPS.map((g) => `${GROUP_LABEL[g].toLowerCase()} ${Math.round(props.dist[g])}%`).join(', ')
  return (
    <svg width={props.size ?? 132} height={props.size ?? 132} viewBox="0 0 160 160" role="img" aria-label={label}>
      <circle cx="80" cy="80" r={r} fill="none" stroke="var(--line)" strokeWidth="22" />
      <g transform="rotate(-90 80 80)" fill="none" strokeWidth="22">
        {props.deviation != null &&
          GROUPS.map((g) => {
            const len = (props.dist[g] / 100) * c
            const el = len > 0.1 ? (
              <circle key={g} cx="80" cy="80" r={r} stroke={GROUP_COLOR[g]} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />
            ) : null
            offset += len
            return el
          })}
      </g>
      {props.caption !== false && (
        <>
          <text x="80" y="78" textAnchor="middle" fontSize="24" fontWeight="700" fill="var(--ink)">
            {props.deviation == null ? '—' : Math.round(props.deviation)}
          </text>
          <text x="80" y="98" textAnchor="middle" fontSize="11" fill="var(--muted)">
            {props.deviation == null ? 'нет записей' : 'п. п. от эталона'}
          </text>
        </>
      )}
    </svg>
  )
}

export function PlateLegend(props: { dist: Record<Group, number>; empty: boolean }) {
  return (
    <div className="legend">
      <div className="legend-head"><span>Группа</span><span>факт / цель</span></div>
      {GROUPS.map((g) => (
        <div key={g} className="legend-row">
          <span className="swatch" style={{ background: GROUP_COLOR[g] }} />
          <span className="legend-name">{g === 'whole_grains' ? 'Цельнозерн.' : GROUP_LABEL[g]}</span>
          <strong>{props.empty ? '—' : Math.round(props.dist[g])} / {TARGET[g]}%</strong>
        </div>
      ))}
    </div>
  )
}
