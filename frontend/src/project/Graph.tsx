import { useBoardOutput } from '../state/boardSession'

const W = 600
const H = 200
const PAD = 8

/** Show Graph: a line chart of numbers printed one per line (last ~200). Hand-rolled SVG. */
export function Graph() {
  const { series } = useBoardOutput()
  const n = series.length
  let min = n ? Math.min(...series) : 0
  let max = n ? Math.max(...series) : 1
  if (min === max) {
    min -= 1
    max += 1
  }
  const x = (i: number) => (n <= 1 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (n - 1))
  const y = (v: number) => H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD)
  const points = series.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2))
  const latest = n ? series[n - 1]! : null
  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-white"
      aria-label="Graph"
      data-testid="graph"
      data-points={n}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-4">
        <h3 data-caption="" className="text-base font-bold text-navy">Graph</h3>
        {latest !== null && <span className="font-mono text-lg font-semibold text-violet-700 tabular-nums">{fmt(latest)}</span>}
      </div>
      <div className="relative min-h-0 flex-1">
        {n === 0 ? (
          <p className="flex h-full items-center justify-center px-4 text-center text-lg text-slate-500">
            Numbers your code prints show up here.
          </p>
        ) : (
          <>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-y-2 right-3 left-[4.5rem] h-[calc(100%-16px)] w-[calc(100%-84px)]">
              <line x1={0} x2={W} y1={y(max)} y2={y(max)} stroke="#e2e8f0" vectorEffect="non-scaling-stroke" />
              <line x1={0} x2={W} y1={y(min)} y2={y(min)} stroke="#e2e8f0" vectorEffect="non-scaling-stroke" />
              <polyline
                points={points}
                fill="none"
                stroke="#7c3aed"
                strokeWidth={2.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                data-testid="graph-line"
              />
            </svg>
            <span className="absolute top-1 left-2 w-14 text-right font-mono text-lg leading-none text-slate-500 tabular-nums">{fmt(max)}</span>
            <span className="absolute bottom-1 left-2 w-14 text-right font-mono text-lg leading-none text-slate-500 tabular-nums">{fmt(min)}</span>
          </>
        )}
      </div>
    </section>
  )
}
