import { useEffect, useMemo, useRef } from 'react'
import { prepareSvg } from '../lib/svg'
import { useContentText } from '../state/content'

/**
 * Fetches a project's wiring map and inlines it, so CSS can highlight one net.
 * activeNet = null shows every wire at full strength.
 */
export function WiringMap({
  mapPath,
  activeNet,
  className = '',
  testId = 'wiremap',
  fit = false,
}: {
  mapPath: string
  activeNet: string | null
  className?: string
  testId?: string
  /** Crop the drawing to what is actually drawn, so a small map fills its panel. */
  fit?: boolean
}) {
  const { text, error } = useContentText(mapPath)
  const host = useRef<HTMLDivElement>(null)
  const svg = useMemo(() => (text ? prepareSvg(text, mapPath) : null), [text, mapPath])

  useEffect(() => {
    const el = host.current
    if (!el) return
    el.replaceChildren()
    if (!svg) return
    el.appendChild(svg)
    if (fit) {
      try {
        const b = svg.getBBox()
        const pad = 12
        if (b.width > 0 && b.height > 0) svg.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}`)
      } catch {
        /* not rendered yet: keep the file's own viewBox */
      }
    }
  }, [svg, fit])

  useEffect(() => {
    if (!svg) return
    svg.querySelectorAll<SVGElement>('[data-net]').forEach((n) => {
      if (activeNet !== null && n.getAttribute('data-net') === activeNet) n.setAttribute('data-state', 'active')
      else n.removeAttribute('data-state')
    })
  }, [svg, activeNet])

  return (
    <div
      className={`wiremap relative ${className}`}
      data-testid={testId}
      data-mode={activeNet === null ? 'all' : 'step'}
      data-active-net={activeNet ?? ''}
    >
      <div ref={host} className="h-full w-full" />
      {error && <p className="absolute inset-0 flex items-center justify-center text-red-700">Could not load the map.</p>}
      {!svg && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="size-10 animate-spin rounded-full border-4 border-slate-200 border-t-orange-600" />
        </div>
      )}
    </div>
  )
}
