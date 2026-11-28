import { useEffect, useState } from 'react'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, EyeIcon } from '@phosphor-icons/react'
import { WiringMap } from '../components/WiringMap'
import { Button } from '../components/ui'
import { navigate } from '../lib/router'
import { isGroundWire, targetText, wireSentence } from '../lib/text'
import type { Project, Wire } from '../lib/types'
import { useSite } from '../state/content'
import { setWireDone, useProgress } from '../state/progress'

const wireLabel = (w: Wire) => (String(w.net) === 'gnd' ? 'GND' : w.from.replace(/\s*\(.*\)$/, ''))

export function BuildTab({ project }: { project: Project }) {
  const site = useSite()
  const progress = useProgress()
  const wires = project.wires
  const done = progress.wiresDone[project.slug] ?? []
  const firstOpen = wires.findIndex((w) => !done.includes(String(w.net)))
  const [step, setStep] = useState(firstOpen === -1 ? 0 : firstOpen)
  const [showAll, setShowAll] = useState(false)

  // a different project (or board profile) starts at its own first open wire
  useEffect(() => {
    const d = progress.wiresDone[project.slug] ?? []
    const i = project.wires.findIndex((w) => !d.includes(String(w.net)))
    setStep(i === -1 ? 0 : i)
    setShowAll(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.slug, project.map])

  const finished = step >= wires.length
  const wire = wires[Math.min(step, wires.length - 1)]
  const activeNet = showAll || finished || !wire ? null : String(wire.net)

  const next = () => {
    if (wire && !finished) setWireDone(project.slug, wire.net, true)
    setShowAll(false)
    setStep((s) => Math.min(s + 1, wires.length))
  }
  const back = () => {
    setShowAll(false)
    setStep((s) => Math.max(s - 1, 0))
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="build-tab">
      <div className="flex min-h-[55vh] flex-1 flex-col gap-5 lg:min-h-0 lg:flex-row">
        <WiringMap
          mapPath={project.map}
          activeNet={activeNet}
          className="min-h-[55vh] min-w-0 flex-1 rounded-2xl border border-line bg-paper lg:min-h-0"
        />
        {project.number === 1 && (
          <aside className="w-full shrink-0 rounded-2xl border border-line bg-white px-5 py-4 text-lg leading-snug lg:w-[400px]" data-testid="how-to-read-map">
            <h3 className="mb-2 text-lg font-bold text-navy">How to Read a Map</h3>
            <ol className="flex list-decimal flex-col gap-1.5 pl-5">
              {site.howToReadAMap.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          </aside>
        )}
      </div>

      <section
        className="flex shrink-0 flex-col justify-between gap-2 lg:h-[200px] rounded-2xl border-2 border-violet-200 bg-white px-5 py-3.5"
        data-testid="wire-step"
        aria-live="polite"
      >
        {finished ? (
          <div className="flex flex-col gap-1">
            <p data-caption="" className="text-sm font-bold tracking-wide text-emerald-700 uppercase">All {wires.length} wires done</p>
            <p className="text-2xl font-bold text-navy">Great wiring! Check it against the map, then go to Code.</p>
          </div>
        ) : wire ? (
          <WireStep wire={wire} index={step} all={wires} />
        ) : null}

        <div className="flex flex-wrap items-end gap-4">
          <ol className="flex min-w-0 flex-1 flex-wrap content-end gap-1" aria-label="Wires" data-testid="wire-list">
            {wires.map((w, i) => {
              const isDone = done.includes(String(w.net))
              const current = i === step && !finished
              return (
                <li key={String(w.net)}>
                  {/* Indicators only (not buttons): Back / Next Wire move between wires. */}
                  <span
                    data-badge=""
                    data-done={isDone || undefined}
                    aria-current={current ? 'step' : undefined}
                    className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-sm font-semibold whitespace-nowrap ${
                      current
                        ? 'border-violet-600 bg-violet-600 text-white'
                        : isDone
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    {isDone && <CheckIcon weight="bold" className="size-3.5" />}
                    {wireLabel(w)}
                  </span>
                </li>
              )
            })}
          </ol>
          <div className="flex shrink-0 items-center gap-3">
            <Button onClick={back} disabled={step === 0}>
              <ArrowLeftIcon weight="bold" className="size-5" />
              Back
            </Button>
            {finished ? (
              <Button variant="violet" onClick={() => navigate({ name: 'project', slug: project.slug, tab: 'code' })}>
                Go to Code
                <ArrowRightIcon weight="bold" className="size-5" />
              </Button>
            ) : (
              <Button variant="violet" onClick={next}>
                Next Wire
                <ArrowRightIcon weight="bold" className="size-5" />
              </Button>
            )}
            <Button onClick={() => setShowAll((s) => !s)} aria-pressed={showAll} disabled={finished} className={showAll ? 'border-violet-500! text-violet-700!' : ''}>
              <EyeIcon weight="bold" className="size-5" />
              Show All
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}

function WireStep({ wire, index, all }: { wire: Wire; index: number; all: Wire[] }) {
  const ground = isGroundWire(wire, index, all)
  return (
    <div className="flex min-h-0 flex-col gap-1">
      <p className="flex items-center gap-2">
        <span className="inline-block size-3.5 shrink-0 rounded-full" style={{ background: wire.color }} />
        <span data-caption="" className="text-sm font-bold tracking-wide whitespace-nowrap text-violet-700 uppercase">
          Wire {index + 1} of {all.length}
        </span>
        {ground && wire.note && (
          <span className="ml-2 truncate text-lg text-slate-600" data-testid="wire-note">
            {wire.note}
          </span>
        )}
      </p>
      {ground ? (
        <>
          <p className="text-lg leading-snug font-bold text-navy" data-testid="wire-sentence">
            {wire.from} →{' '}
            {wire.to.map((t, i) => (
              <span key={i}>
                {i > 0 && <span className="font-normal text-slate-400"> · </span>}
                <span className="whitespace-nowrap">{targetText(t)}</span>
              </span>
            ))}
          </p>
        </>
      ) : (
        <p className="text-2xl leading-snug font-bold text-navy" data-testid="wire-sentence">
          {wireSentence(wire)}
        </p>
      )}
    </div>
  )
}
