// Небольшие общие элементы интерфейса по вайрфреймам.
import type { ReactNode } from 'react'
import { useSpeech } from './useSpeech'

export function Segmented<T extends string>(props: {
  label: string
  value: T | null
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={props.label} className="segmented" style={{ gridTemplateColumns: `repeat(${props.options.length}, minmax(0, 1fr))` }}>
      {props.options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={props.value === o.value} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Field(props: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      {props.children}
    </label>
  )
}

export function Chip(props: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={props.pressed} onClick={props.onClick}>
      {props.pressed ? '✓ ' : ''}
      {props.children}
    </button>
  )
}

export function MicButton(props: { onText: (t: string) => void; onStart?: () => void }) {
  const s = useSpeech(props.onText, props.onStart)
  if (!s.supported) return null
  return (
    <>
      <button type="button" className="mic" aria-label={s.listening ? 'Остановить запись' : 'Говорить'} aria-pressed={s.listening} onClick={s.listening ? s.stop : s.start}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      {s.error && <div role="alert" className="error">{s.error}</div>}
    </>
  )
}

export function ErrorBox(props: { error: string | null }) {
  return props.error ? <div role="alert" className="error">{props.error}</div> : null
}
