import { useState } from 'react'
import confetti from 'canvas-confetti'
import { ArrowRightIcon, CheckCircleIcon, ConfettiIcon, SmileySadIcon, StarIcon } from '@phosphor-icons/react'
import { Button, LinkButton, SectionTitle } from '../components/ui'
import { href, navigate } from '../lib/router'
import { Rich } from '../lib/text'
import type { Project } from '../lib/types'
import { DebugTable } from '../pages/Simple'
import { useSite } from '../state/content'
import { markProjectDone, useProgress } from '../state/progress'

export function TestTab({ project, nextProject }: { project: Project; nextProject: Project | undefined }) {
  const site = useSite()
  const progress = useProgress()
  const [result, setResult] = useState<'worked' | 'notyet' | null>(null)
  const done = progress.projectsDone.includes(project.slug)

  const worked = () => {
    markProjectDone(project.slug)
    setResult('worked')
    try {
      confetti({ particleCount: 160, spread: 80, origin: { y: 0.7 }, disableForReducedMotion: true })
    } catch {
      /* no canvas: fine */
    }
  }

  return (
    <div className="flex max-w-5xl flex-col gap-6" data-testid="test-tab">
      <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-6 py-5">
        <h2 className="mb-1 flex items-center gap-2 text-2xl font-bold text-emerald-800">
          <CheckCircleIcon weight="fill" className="size-7 text-emerald-600" />
          What Should Happen
        </h2>
        <p className="text-xl text-emerald-950">
          <Rich text={project.whatShouldHappen} />
        </p>
      </div>
      <div className="rounded-2xl border border-line bg-white px-6 py-5">
        <SectionTitle className="mb-1">Why It Works</SectionTitle>
        <p>
          <Rich text={project.whyItWorks} />
        </p>
      </div>

      <div className="flex flex-wrap gap-4">
        <Button variant="emerald" size="xl" onClick={worked} data-testid="it-worked">
          <ConfettiIcon weight="fill" className="size-8" />
          It Worked!
        </Button>
        <Button size="xl" onClick={() => setResult('notyet')} data-testid="not-yet">
          <SmileySadIcon weight="bold" className="size-8" />
          Not Yet
        </Button>
      </div>

      {(result === 'worked' || (done && result === null)) && (
        <div className="flex flex-col gap-4 rounded-2xl border-2 border-emerald-300 bg-white px-6 py-5" data-testid="worked-panel">
          <p className="text-2xl font-bold text-emerald-700">
            {result === 'worked' ? `You did it! Project ${project.number} is done.` : `Project ${project.number} is done.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="violet" size="lg" onClick={() => navigate({ name: 'project', slug: project.slug, tab: 'levelup' })}>
              <StarIcon weight="fill" className="size-6" />
              Level Up
            </Button>
            {nextProject && (
              <LinkButton href={href({ name: 'project', slug: nextProject.slug, tab: 'gather' })} size="lg">
                Next Project
                <ArrowRightIcon weight="bold" className="size-6" />
              </LinkButton>
            )}
          </div>
        </div>
      )}

      {result === 'notyet' && (
        <div className="flex flex-col gap-5" data-testid="not-yet-panel">
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-6 py-5 text-xl">
            <Rich text={project.didntWork} />
          </div>
          <DebugTable rows={site.debugDetective.slice(0, 5)} />
          <a href={href({ name: 'debug' })} className="inline-flex min-h-12 items-center self-start text-lg font-semibold text-violet-700 underline underline-offset-4">
            See every Debug Detective tip
          </a>
          <p className="text-xl font-bold text-navy">Still stuck? The AI may have made a mistake! Ask a grown-up.</p>
        </div>
      )}
    </div>
  )
}
