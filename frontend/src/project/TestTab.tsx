import { useState } from 'react'
import confetti from 'canvas-confetti'
import { ArrowRightIcon, CaretRightIcon, CheckCircleIcon, ConfettiIcon, LightbulbIcon, SmileySadIcon, StarIcon } from '@phosphor-icons/react'
import { Dock, Screen } from '../components/Shell'
import { Button, LinkButton } from '../components/ui'
import { imageUrl } from '../lib/content'
import { href, navigate } from '../lib/router'
import { projectImage, Rich } from '../lib/text'
import type { Project } from '../lib/types'
import type { MakeRail } from '../pages/ProjectPage'
import { DebugTable } from '../pages/Simple'
import { useSite } from '../state/content'
import { markProjectDone, useProgress } from '../state/progress'

/** A rosette with the project's part picture and its name on a ribbon. */
function Badge({ project }: { project: Project }) {
  const site = useSite()
  const pts: string[] = []
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    const r = i % 2 ? 88 : 96
    pts.push(`${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`)
  }
  return (
    <svg className="badge" viewBox="0 0 200 250" aria-hidden="true">
      <path d={`M${pts.join(' L')} Z`} fill="#059669" stroke="#047857" strokeWidth="6" strokeLinejoin="round" />
      <circle cx="100" cy="100" r="74" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="5" />
      <image href={imageUrl(projectImage(project, site.inventory))} x="48" y="48" width="104" height="104" preserveAspectRatio="xMidYMid meet" />
      <path d="M22 206 L178 206 L166 228 L178 250 L22 250 L34 228 Z" fill="#EA580C" stroke="#9A3412" strokeWidth="4" strokeLinejoin="round" />
      <text x="100" y="236" textAnchor="middle" fontFamily="Outfit Variable, Outfit, Inter, sans-serif" fontWeight="800" fontSize={project.title.length > 14 ? 15 : 18} fill="#fff" {...(project.title.length > 14 ? { textLength: 124, lengthAdjust: 'spacingAndGlyphs' } : {})}>
        {project.title}
      </text>
    </svg>
  )
}

export function TestTab({
  project,
  nextProject,
  makeRail,
  doneCount,
  total,
}: {
  project: Project
  nextProject: Project | undefined
  makeRail: MakeRail
  doneCount: number
  total: number
}) {
  const site = useSite()
  const progress = useProgress()
  const [result, setResult] = useState<'worked' | 'notyet' | null>(null)
  const done = progress.projectsDone.includes(project.slug)
  const won = result === 'worked' || (done && result === null)

  const worked = () => {
    markProjectDone(project.slug)
    setResult('worked')
    try {
      confetti({ particleCount: 160, spread: 80, origin: { y: 0.7 }, colors: ['#FB923C', '#34D399', '#FBBF24', '#38BDF8', '#FB7185'], disableForReducedMotion: true })
    } catch {
      /* no canvas: fine */
    }
  }

  const levelUp = (
    <Button variant="go" onClick={() => navigate({ name: 'project', slug: project.slug, tab: 'levelup' })} data-testid="level-up">
      <StarIcon weight="fill" />
      Level Up
    </Button>
  )
  const nextLink = nextProject && (
    <LinkButton href={href({ name: 'project', slug: nextProject.slug, tab: 'gather' })} testId="next-project">
      Next Project
      <ArrowRightIcon weight="bold" />
    </LinkButton>
  )

  const dock = won ? (
    <Dock
      kick={`Project ${project.number} Done`}
      kickTone="ok"
      kickIcon={<CheckCircleIcon weight="fill" />}
      line="Make it even better with a Level Up!"
      actions={
        <>
          {nextLink}
          {levelUp}
        </>
      }
    />
  ) : (
    <Dock
      kick={result === 'notyet' ? 'Keep Going' : 'Your Turn'}
      line={result === 'notyet' ? 'Try the tip, then test again.' : 'Did it work?'}
      actions={
        <>
          <Button onClick={() => setResult('notyet')} data-testid="not-yet">
            <SmileySadIcon weight="bold" />
            Not Yet
          </Button>
          <Button variant="go" onClick={worked} data-testid="it-worked">
            <ConfettiIcon weight="fill" />
            It Worked!
          </Button>
        </>
      }
    />
  )

  return (
    <Screen rail={makeRail()} scroll dock={dock} testId="test-screen">
      {won ? (
        <div className="win" data-testid="worked-panel">
          <Badge project={project} />
          <div className="wtext">
            <h1>{result === 'worked' ? `You did it! Project ${project.number} is done.` : `Project ${project.number} is done.`}</h1>
            <p>
              {doneCount} of {total} projects done. Keep going, Inventor.
            </p>
          </div>
        </div>
      ) : (
        <div className="testwrap" data-testid="test-tab">
          <section className="happen">
            <h1>What Should Happen</h1>
            <p className="lead">
              <Rich text={project.whatShouldHappen} />
            </p>
          </section>
          {result !== 'notyet' ? (
            <details className="more">
              <summary>
                <CaretRightIcon weight="bold" />
                Why It Works
              </summary>
              <p>
                <Rich text={project.whyItWorks} />
              </p>
            </details>
          ) : (
            <div className="flex flex-col gap-6" data-testid="not-yet-panel">
              <section className="tip">
                <LightbulbIcon weight="fill" />
                <div>
                  <h2>Try This</h2>
                  <p>
                    <Rich text={project.didntWork} />
                  </p>
                </div>
              </section>
              <DebugTable rows={site.debugDetective.slice(0, 5)} />
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-xl font-bold text-ink">Still stuck? The AI may have made a mistake! Ask a grown-up.</p>
                <a href={href({ name: 'debug' })} className="btn btn-quiet">
                  See every Debug Detective tip
                  <ArrowRightIcon weight="bold" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </Screen>
  )
}
