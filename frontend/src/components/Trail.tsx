import type { ReactNode } from 'react'
import { CheckIcon } from '@phosphor-icons/react'

export type StopState = 'done' | 'now' | 'later'

export interface TrailStop {
  key: string
  label: string
  href: string
  icon: ReactNode
  state: StopState
  /** shown under the stop (the wire list under Build) */
  children?: ReactNode
}

/**
 * The trail rail: a label, a title and the steps as a vertical trail.
 * done = emerald check, now = orange (the step on screen), later = slate.
 * slim = icons only (the Code step, so the editor gets the width).
 */
export function Rail({
  label,
  title,
  short,
  stops,
  foot,
  slim = false,
  ariaLabel,
}: {
  label: ReactNode
  title: ReactNode
  /** what the slim rail shows instead of the title (the project number) */
  short?: ReactNode
  stops: TrailStop[]
  foot?: ReactNode
  slim?: boolean
  ariaLabel: string
}) {
  return (
    <aside className={`rail ${slim ? 'slim' : ''}`} aria-label={ariaLabel} data-testid="rail">
      <div className="plabel" data-caption="">
        {label}
      </div>
      <h2 className="ptitle">{title}</h2>
      {short !== undefined && (
        <div className="snum" title={typeof title === 'string' ? title : undefined}>
          {short}
        </div>
      )}
      <ol className="trail" data-testid="trail">
        {stops.map((s) => (
          <li key={s.key} className={`stop ${s.state}`} data-state={s.state}>
            <a href={s.href} aria-current={s.state === 'now' ? 'step' : undefined} aria-label={slim ? s.label : undefined} title={slim ? s.label : undefined}>
              <span className="sdot">{s.state === 'done' ? <CheckIcon weight="bold" /> : s.icon}</span>
              <span className="slabel">{s.label}</span>
            </a>
            {s.children}
          </li>
        ))}
      </ol>
      {foot && <div className="railfoot">{foot}</div>}
    </aside>
  )
}
