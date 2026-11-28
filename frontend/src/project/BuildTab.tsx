import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, EyeIcon } from '@phosphor-icons/react'
import { Dock, Screen } from '../components/Shell'
import { WiringMap } from '../components/WiringMap'
import { Button } from '../components/ui'
import { navigate } from '../lib/router'
import { isGroundWire, wireLabel } from '../lib/text'
import type { Project, Wire, WireTarget } from '../lib/types'
import type { MakeRail } from '../pages/ProjectPage'
import { PrintButton, RailFoot } from '../pages/ProjectPage'
import { useSite } from '../state/content'
import { setWireDone, useProgress } from '../state/progress'

export function BuildTab({ project, makeRail }: { project: Project; makeRail: MakeRail }) {
  const site = useSite()
  const progress = useProgress()
  const wires = project.wires
  const done = progress.wiresDone[project.slug] ?? []
  const firstOpen = wires.findIndex((w) => !done.includes(String(w.net)))
  // every wire done: open on the finished view (the whole map)
  const [step, setStep] = useState(firstOpen === -1 ? wires.length : firstOpen)
  const [showAll, setShowAll] = useState(false)

  // a different project (or board profile) starts at its own first open wire
  useEffect(() => {
    const d = progress.wiresDone[project.slug] ?? []
    const i = project.wires.findIndex((w) => !d.includes(String(w.net)))
    setStep(i === -1 ? project.wires.length : i)
    setShowAll(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.slug, project.map])

  const finished = step >= wires.length
  const last = step === wires.length - 1
  const wire = wires[Math.min(step, wires.length - 1)]
  const activeNet = showAll || finished || !wire ? null : String(wire.net)
  const toCode = () => navigate({ name: 'project', slug: project.slug, tab: 'code' })

  const next = () => {
    if (wire && !finished) setWireDone(project.slug, wire.net, true)
    setShowAll(false)
    if (last || finished) toCode()
    else setStep((s) => Math.min(s + 1, wires.length))
  }
  const back = () => {
    setShowAll(false)
    setStep((s) => Math.max(s - 1, 0))
  }

  const wireList = (
    <ol className="wires" aria-label="Wires" data-testid="wire-list">
      {wires.map((w, i) => {
        const isDone = done.includes(String(w.net))
        const current = i === step && !finished
        // Indicators only (not buttons): Back / Next Wire move between wires.
        return (
          <li
            key={String(w.net)}
            className={`w ${current ? 'now' : isDone ? 'done' : ''}`}
            data-done={isDone || undefined}
            aria-current={current ? 'step' : undefined}
            title={wireLabel(w)}
          >
            <span className="wn" data-badge="">
              {isDone && !current ? <CheckIcon weight="bold" /> : i + 1}
            </span>
            <span className="wsw" style={{ background: w.color }} />
            <span className="wl">{wireLabel(w)}</span>
          </li>
        )
      })}
    </ol>
  )

  // Every ordinary wire's words sit in one grid cell, so the bar is as tall as the
  // longest one for this project and the map never moves between those wires.
  // The GND step (always the last wire) lists every part, so it gets its own height.
  const groundNow = !finished && !!wire && isGroundWire(wire, step, wires)
  const words = (
    <div className="stack" data-testid="wire-step">
      {groundNow ? (
        <WireWords wire={wire!} index={step} all={wires} current />
      ) : (
        <>
          {wires.map((w, i) =>
            isGroundWire(w, i, wires) ? null : <WireWords key={String(w.net)} wire={w} index={i} all={wires} current={!finished && i === step} />,
          )}
          <div aria-hidden={finished ? undefined : 'true'}>
            <p className="kick ok">
              <CheckIcon weight="bold" />
              All {wires.length} wires done
            </p>
            <p className="dline sm">Great wiring! Check it against the map, then go to Code.</p>
          </div>
        </>
      )}
    </div>
  )

  return (
    <Screen
      rail={makeRail({ wires: wireList, foot: <RailFoot print={false} /> })}
      testId="build-tab"
      dock={
        <Dock
          body={words}
          actions={
            <>
              <Button onClick={back} disabled={step === 0}>
                <ArrowLeftIcon weight="bold" />
                Back
              </Button>
              <Button variant="go" onClick={next} data-testid="next-wire">
                {last || finished ? 'Next: Code' : 'Next Wire'}
                <ArrowRightIcon weight="bold" />
              </Button>
            </>
          }
        />
      }
    >
      <div className={`buildgrid ${project.number === 1 ? 'with-help' : ''}`}>
        <div className="mapcard">
          <div className="maptools">
            <PrintButton />
            <Button variant="quiet" onClick={() => setShowAll((s) => !s)} aria-pressed={showAll} disabled={finished} data-testid="show-all">
              <EyeIcon weight="bold" />
              Show All
            </Button>
          </div>
          <div className="mapfit">
            <div className="mapbox">
              <WiringMap mapPath={project.map} activeNet={activeNet} className="h-full w-full" fit />
            </div>
          </div>
        </div>
        {project.number === 1 && (
          <aside className="card readmap" data-testid="how-to-read-map">
            <h3 className="text-[22px]">How to Read a Map</h3>
            <ol>
              {site.howToReadAMap.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </Screen>
  )
}

/** The GND wire's parts, grouped by the leg that goes to the rail (first-seen order). */
function groupByLeg(to: WireTarget[]): [string, string[]][] {
  const groups = new Map<string, string[]>()
  for (const t of to) groups.set(t.leg, [...(groups.get(t.leg) ?? []), t.part])
  return [...groups]
}
const joinParts = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

const NB = ' '
/** One piece of the route that never breaks inside, and whose arrow stays with the word after it. */
const Seg = ({ arrow = true, children }: { arrow?: boolean; children: ReactNode }) => (
  <span className="seg">
    {/* .seg is nowrap, so a plain space here still never breaks */}
    {arrow && <span className="to">→ </span>}
    {children}
  </span>
)

/**
 * One wire's words, from the content fields. Line 1 is the route
 * ("D13 → 220 Ω resistor → Red"), line 2 the leg ("+ leg (the long one)").
 * The GND step lists its parts grouped by leg.
 */
function WireWords({ wire, index, all, current }: { wire: Wire; index: number; all: Wire[]; current: boolean }) {
  const ground = isGroundWire(wire, index, all)
  const multi = wire.to.length > 1
  return (
    <div aria-hidden={current ? undefined : 'true'} data-current={current || undefined}>
      {ground ? (
        <>
          <div data-testid={current ? 'wire-sentence' : undefined}>
            <p className="dline sm chain">
              <span className="sw" style={{ background: wire.color }} />
              {wire.from}
            </p>
            <ul className="gndlist">
              {groupByLeg(wire.to).map(([leg, parts]) => (
                <li key={leg}>
                  <span className="to">→{NB}</span>
                  <span>
                    <strong>{joinParts(parts)}:</strong> <span className="leg">{leg}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {wire.note && (
            <p className="dsub" data-testid={current ? 'wire-note' : undefined}>
              {wire.note}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="dline chain route" data-testid={current ? 'wire-sentence' : undefined}>
            <span className="sw" style={{ background: wire.color }} />
            <Seg arrow={false}>{wire.from}</Seg>{' '}
            {wire.to.map((t, i) => (
              <Fragment key={i}>
                {i > 0 && `and${NB}`}
                {t.resistor && (
                  <>
                    <Seg arrow={i === 0}>{t.resistor}</Seg>{' '}
                  </>
                )}
                <Seg arrow={i === 0 || !!t.resistor}>{t.part}</Seg>{' '}
              </Fragment>
            ))}
          </p>
          <p className="dsub wleg" data-testid={current ? 'wire-leg' : undefined}>
            {multi ? wire.to.map((t, i) => (
              <Fragment key={i}>
                {i > 0 && <span className="to"> · </span>}
                <span className="seg">
                  {t.part}: {t.leg}
                </span>
              </Fragment>
            )) : wire.to[0]?.leg}
          </p>
        </>
      )}
    </div>
  )
}
