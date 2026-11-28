import type { ReactNode } from 'react'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, XCircleIcon } from '@phosphor-icons/react'
import { Page, PageHeader } from '../components/Shell'
import { SetupBoardCard } from '../components/SetupBoardCard'
import { Button, Card, CheckList, Note, SectionTitle, YouShouldSee } from '../components/ui'
import { contentUrl, imageUrl } from '../lib/content'
import { navigate } from '../lib/router'
import { Rich } from '../lib/text'
import type { BoardProfile, PinGroup } from '../lib/types'
import { useSite } from '../state/content'
import { useProfile } from '../state/profile'
import { markStartHereDone, useProgress } from '../state/progress'

const STEPS = ['Before You Start', 'Meet Your ESP32', 'Set Up Your Board', 'How a Breadboard Works', 'Put the ESP32 on Your Breadboards']
/** short names for the step buttons, so all five fit on one row */
const SHORT = ['Before You Start', 'Meet Your ESP32', 'Set Up', 'Breadboards', 'Placement']

const TONE: Record<string, string> = {
  ok: 'bg-emerald-50 text-emerald-800',
  power: 'bg-red-50 text-red-800',
  care: 'bg-amber-50 text-amber-900',
  off: 'bg-slate-100 text-slate-700',
}

export function PinCheatSheet({ profile }: { profile: BoardProfile }) {
  return (
    <table className="w-full border-separate border-spacing-y-1.5 text-left" data-testid="pin-cheat-sheet">
      <tbody>
        {profile.pinCheatSheet.map((g: PinGroup) => (
          <tr key={g.group}>
            <th className={`rounded-l-lg px-4 py-2.5 font-bold whitespace-nowrap ${TONE[g.tone] ?? TONE.off}`}>{g.group}</th>
            <td className="bg-white px-4 py-2.5 font-semibold">{g.pins}</td>
            <td className="rounded-r-lg bg-white px-4 py-2.5 text-slate-500">{g.notes}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function StepLayout({ picture, children, wide = false }: { picture: ReactNode; children: ReactNode; wide?: boolean }) {
  if (wide)
    return (
      <Card className="flex flex-col gap-8 p-8">
        <div className="flex justify-center">{picture}</div>
        <div className="flex max-w-4xl flex-col gap-6">{children}</div>
      </Card>
    )
  return (
    <Card className="grid gap-8 p-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
      <div className="flex items-start justify-center">{picture}</div>
    </Card>
  )
}

const Pic = ({ src, alt, wide = false }: { src: string; alt: string; wide?: boolean }) => (
  <img src={src} alt={alt} className={`${wide ? 'max-h-[420px]' : 'max-h-80'} w-full rounded-xl border border-line bg-white object-contain p-4`} />
)

export function StartHere({ step }: { step: number }) {
  const site = useSite()
  const profile = useProfile()
  const progress = useProgress()
  const go = (n: number) => navigate({ name: 'start', step: n })

  let body: ReactNode = null
  if (step === 1) {
    const b = site.beforeYouStart
    body = (
      <StepLayout picture={<Pic src={imageUrl('images/esp32.png')} alt="ESP32 board" />}>
        <div>
          <SectionTitle>For the Inventor</SectionTitle>
          <p className="mt-2">{b.forTheInventor}</p>
        </div>
        <div>
          <SectionTitle>For Grown-Ups</SectionTitle>
          <p className="mt-2">{b.forGrownUps}</p>
        </div>
        <div className="rounded-xl border-2 border-emerald-200 bg-white p-5">
          <h3 className="text-xl font-bold text-navy">{b.safety.title}</h3>
          <p className="mt-1 mb-4">{b.safety.text}</p>
          <CheckList items={b.safety.checks} />
        </div>
        <YouShouldSee>a grown-up next to you, ready to help.</YouShouldSee>
      </StepLayout>
    )
  } else if (step === 2) {
    const m = site.meetYourEsp32
    const [head, ...rows] = m.compare
    body = (
      <StepLayout picture={<Pic src={imageUrl('images/esp32.png')} alt="ESP32 board" />}>
        <p className="text-xl">{m.lead}</p>
        <table className="w-full overflow-hidden rounded-xl border border-line text-left">
          <thead className="bg-slate-50">
            <tr>
              {head?.map((h, i) => (
                <th key={i} className="px-4 py-3 font-bold whitespace-nowrap text-navy">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((c, j) => (
                  <td key={j} className={`px-4 py-3 ${j === 0 ? 'font-semibold text-slate-500' : ''}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-start gap-3 rounded-xl border-2 border-red-200 bg-red-50 px-5 py-4 text-red-800">
          <XCircleIcon weight="fill" className="mt-0.5 size-7 shrink-0 text-red-600" />
          <p className="font-bold">{m.goldenRule}</p>
        </div>
        {profile && (
          <div>
            <SectionTitle>Your Board’s Pins</SectionTitle>
            <div className="mt-3">
              <PinCheatSheet profile={profile} />
            </div>
          </div>
        )}
        {profile && <YouShouldSee>{profile.footnote}</YouShouldSee>}
      </StepLayout>
    )
  } else if (step === 3) {
    body = (
      <StepLayout picture={<Pic src={imageUrl('images/usb.png')} alt="USB-C cable" />}>
        <p className="text-xl">Plug the ESP32 into this computer with the USB-C cable. Then click the button. This puts MicroPython on your board, one time only.</p>
        <SetupBoardCard />
        <YouShouldSee>
          <strong>Your board is ready!</strong>
        </YouShouldSee>
      </StepLayout>
    )
  } else if (step === 4) {
    const b = site.breadboard
    body = (
      <StepLayout wide picture={<Pic wide src={contentUrl(b.map)} alt="How a breadboard works" />}>
        <p className="text-xl">
          <Rich text={b.ledLegs} />
        </p>
        <div className="rounded-xl border-2 border-violet-200 bg-violet-50 px-5 py-4">
          <h3 className="text-lg font-bold text-violet-800">Do This Once</h3>
          <p className="mt-1">{b.doThisOnce}</p>
        </div>
        <YouShouldSee>a blue rail joined to GND and a red rail joined to 3V3.</YouShouldSee>
      </StepLayout>
    )
  } else {
    const p = site.placement
    body = (
      <StepLayout wide picture={<Pic wide src={contentUrl(p.map)} alt="ESP32 across two breadboards" />}>
        <ol className="flex flex-col gap-3">
          {p.steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-600 font-bold text-white">{i + 1}</span>
              <span className="pt-1 text-xl">{s}</span>
            </li>
          ))}
        </ol>
        <CheckList items={p.checks} />
        <Note>{p.railRule}</Note>
        {profile?.placementNote && <Note>{profile.placementNote}</Note>}
        <p className="text-lg text-slate-500">{p.footnote}</p>
        {p.checks[0] && <YouShouldSee>{p.checks.find((c) => c.ok)?.text}</YouShouldSee>}
      </StepLayout>
    )
  }

  return (
    <Page>
      <PageHeader eyebrow="Do this once, with a grown-up" title="Start Here" />
      <ol className="mb-6 flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((label, i) => {
          const n = i + 1
          const active = n === step
          const past = n < step || progress.startHereDone
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => go(n)}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-12 items-center gap-2.5 whitespace-nowrap rounded-xl border-2 px-4 py-2 text-lg font-semibold ${
                  active ? 'border-violet-600 bg-violet-600 text-white' : 'border-line bg-white text-ink hover:border-slate-300'
                }`}
              >
                <span
                  data-badge=""
                  className={`flex size-7 items-center justify-center rounded-full text-sm font-bold ${
                    active ? 'bg-white text-violet-700' : past ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {past && !active ? <CheckIcon weight="bold" className="size-4" /> : n}
                </span>
                {SHORT[i]}
              </button>
            </li>
          )
        })}
      </ol>

      <h2 className="mb-4 text-3xl font-bold text-navy" data-testid="start-step-title">
        {step}. {STEPS[step - 1]}
      </h2>
      {body}

      <div className="mt-6 flex items-center gap-4">
        {step > 1 && (
          <Button size="lg" onClick={() => go(step - 1)}>
            <ArrowLeftIcon weight="bold" className="size-6" />
            Back
          </Button>
        )}
        {step < STEPS.length ? (
          <Button variant="violet" size="lg" onClick={() => go(step + 1)}>
            Next
            <ArrowRightIcon weight="bold" className="size-6" />
          </Button>
        ) : (
          <Button
            variant="violet"
            size="lg"
            onClick={() => {
              markStartHereDone()
              navigate({ name: 'projects' })
            }}
          >
            Next
            <ArrowRightIcon weight="bold" className="size-6" />
          </Button>
        )}
      </div>
    </Page>
  )
}
