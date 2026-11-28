import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CpuIcon, HandWavingIcon, LightningIcon, PushPinIcon, SquaresFourIcon } from '@phosphor-icons/react'
import { Dock, PageFoot, Screen } from '../components/Shell'
import { SetupBoardCard } from '../components/SetupBoardCard'
import { Rail, type TrailStop } from '../components/Trail'
import { AiPill, Button, CheckList, Note, SectionTitle } from '../components/ui'
import { contentUrl, imageUrl } from '../lib/content'
import { href, navigate } from '../lib/router'
import { Rich } from '../lib/text'
import type { BoardProfile, PinGroup } from '../lib/types'
import { serialSupported } from '../state/connection'
import { useSite } from '../state/content'
import { useProfile } from '../state/profile'
import { markStartHereDone, useProgress } from '../state/progress'

const STEPS = ['Before You Start', 'Meet Your ESP32', 'Set Up Your Board', 'How a Breadboard Works', 'Put the ESP32 on Your Breadboards']
const ICONS = [<HandWavingIcon weight="fill" />, <CpuIcon weight="fill" />, <LightningIcon weight="fill" />, <SquaresFourIcon weight="fill" />, <PushPinIcon weight="fill" />]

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
            <th className={`rounded-l-xl px-4 py-2.5 font-bold whitespace-nowrap ${TONE[g.tone] ?? TONE.off}`}>{g.group}</th>
            <td className="bg-white px-4 py-2.5 font-semibold text-ink">{g.pins}</td>
            <td className="rounded-r-xl bg-white px-4 py-2.5 text-slate-500">{g.notes}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function StepLayout({ picture, children, wide = false }: { picture: ReactNode; children: ReactNode; wide?: boolean }) {
  if (wide)
    return (
      <div className="stepgrid wide">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <div className="stickpic flex justify-center">{picture}</div>
      </div>
    )
  return (
    <div className="stepgrid">
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
      <div className="flex items-start justify-center">{picture}</div>
    </div>
  )
}

const Pic = ({ src, alt, wide = false }: { src: string; alt: string; wide?: boolean }) => <img src={src} alt={alt} className={`pic ${wide ? 'big' : ''}`} />

export function StartHere({ step }: { step: number }) {
  const site = useSite()
  const profile = useProfile()
  const progress = useProgress()
  const [boardReady, setBoardReady] = useState(false)
  useEffect(() => setBoardReady(false), [step])
  const go = (n: number) => navigate({ name: 'start', step: n })

  let body: ReactNode = null
  let see: ReactNode = null
  if (step === 1) {
    const b = site.beforeYouStart
    see = 'a grown-up next to you, ready to help.'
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
        <div className="card">
          <h3 className="text-[22px]">{b.safety.title}</h3>
          <p className="mt-1 mb-4">{b.safety.text}</p>
          <CheckList items={b.safety.checks} />
        </div>
      </StepLayout>
    )
  } else if (step === 2) {
    const m = site.meetYourEsp32
    const [head, ...rows] = m.compare
    see = profile?.footnote ?? null
    // The table gets the full width; the board sits small beside the opening line.
    body = (
      <div className="flex max-w-5xl flex-col gap-6">
        <div className="leadrow">
          <p className="text-xl">{m.lead}</p>
          <img src={imageUrl('images/esp32.png')} alt="ESP32 board" className="pic small" />
        </div>
        <div className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgb(15_23_42/0.05),0_10px_28px_rgb(15_23_42/0.06)]">
          <table className="dtable compare">
            <thead>
              <tr>
                {head?.map((h, i) => (
                  <th key={i} className="whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={j === 0 ? '!text-slate-500' : '!font-normal'}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note tone="red">
          <p className="font-bold">{m.goldenRule}</p>
        </Note>
        {profile && (
          <div>
            <SectionTitle>Your Board’s Pins</SectionTitle>
            <div className="mt-3">
              <PinCheatSheet profile={profile} />
            </div>
          </div>
        )}
      </div>
    )
  } else if (step === 3) {
    see = <strong>Your board is ready!</strong>
    body = (
      <StepLayout picture={<Pic src={imageUrl('images/usb.png')} alt="USB-C cable" />}>
        <p className="text-xl">Plug the ESP32 into this computer with the <span className="whitespace-nowrap">USB-C</span> cable. Then click the button. This puts MicroPython on your board, one time only.</p>
        <SetupBoardCard onReady={setBoardReady} />
      </StepLayout>
    )
  } else if (step === 4) {
    const b = site.breadboard
    see = 'a blue rail joined to GND and a red rail joined to 3V3.'
    body = (
      <StepLayout wide picture={<Pic wide src={contentUrl(b.map)} alt="How a breadboard works" />}>
        <p className="text-xl">
          <Rich text={b.ledLegs} />
        </p>
        <div className="tip">
          <PushPinIcon weight="fill" />
          <div>
            <h2>Do This Once</h2>
            <p>{b.doThisOnce}</p>
          </div>
        </div>
      </StepLayout>
    )
  } else {
    const p = site.placement
    see = p.checks.find((c) => c.ok)?.text ?? null
    body = (
      <StepLayout wide picture={<Pic wide src={contentUrl(p.map)} alt="ESP32 across two breadboards" />}>
        <ol className="flex flex-col gap-3">
          {p.steps.map((s, i) => (
            <li key={i} className="flex items-start gap-4">
              <span className="font-head flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900 font-bold text-white">{i + 1}</span>
              <span className="pt-1 text-xl">{s}</span>
            </li>
          ))}
        </ol>
        <CheckList items={p.checks} />
        <Note>{p.railRule}</Note>
        {profile?.placementNote && <Note>{profile.placementNote}</Note>}
        <p className="text-slate-500">{p.footnote}</p>
      </StepLayout>
    )
  }

  const stops: TrailStop[] = STEPS.map((label, i) => {
    const n = i + 1
    return {
      key: label,
      label,
      href: href({ name: 'start', step: n }),
      icon: ICONS[i],
      state: n === step ? 'now' : n < step || progress.startHereDone ? 'done' : 'later',
    }
  })

  // Step 3: Set Up My Board is the orange button until the board is ready.
  const nextPrimary = step !== 3 || boardReady || !serialSupported()
  const last = step === STEPS.length
  const next = () => {
    if (last) {
      markStartHereDone()
      navigate({ name: 'projects' })
    } else go(step + 1)
  }

  return (
    <Screen
      scroll
      testId="start-here"
      rail={<Rail ariaLabel="Start Here steps" label="Do this once, with a grown-up" title="Start Here" stops={stops} foot={<AiPill text={site.aiNote} />} />}
      dock={
        <Dock
          kick="You Should See"
          kickTone="ok"
          kickIcon={<CheckIcon weight="bold" />}
          line={see}
          small
          testId="start-dock"
          actions={
            <>
              {step > 1 && (
                <Button onClick={() => go(step - 1)}>
                  <ArrowLeftIcon weight="bold" />
                  Back
                </Button>
              )}
              <Button variant={nextPrimary ? 'go' : 'plain'} onClick={next} data-testid="start-next">
                Next
                <ArrowRightIcon weight="bold" />
              </Button>
            </>
          }
        />
      }
    >
      <h1 className="mb-8 text-[36px] leading-tight font-extrabold" data-testid="start-step-title">
        {step}. {STEPS[step - 1]}
      </h1>
      {body}
      <PageFoot />
    </Screen>
  )
}
