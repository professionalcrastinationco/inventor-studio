import { ArrowRightIcon, FlagIcon } from '@phosphor-icons/react'
import { Page, PageHeader } from '../components/Shell'
import { LinkButton, Pill, Spinner } from '../components/ui'
import { imageUrl } from '../lib/content'
import { href } from '../lib/router'
import { useProjects, useSite } from '../state/content'
import { useProgress } from '../state/progress'

export function Home() {
  const site = useSite()
  const progress = useProgress()
  const { projects } = useProjects()
  const w = site.welcome
  const doneCount = projects ? projects.filter((p) => progress.projectsDone.includes(p.slug)).length : 0
  const next = projects?.find((p) => !progress.projectsDone.includes(p.slug))

  return (
    <Page>
      <PageHeader eyebrow={w.eyebrow} title={w.title}>
        <div className="mt-4">
          <Pill tone="violet" className="px-4 py-1 text-base">
            {w.personalLine}
          </Pill>
        </div>
      </PageHeader>

      <div className="grid items-center gap-10 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <img
          src={imageUrl(w.heroImage)}
          alt="ESP32 board"
          className="mx-auto aspect-square h-auto max-h-[50vh] w-auto max-w-full rounded-3xl shadow-[0_18px_40px_-12px_rgb(15_27_61_/_0.45)]"
          data-testid="hero"
        />
        <div className="flex flex-col items-start gap-5">
          {!projects ? (
            <Spinner />
          ) : (
            <>
              <p className="text-2xl font-bold text-navy" data-testid="progress-count">
                {doneCount} of {projects.length} projects done
              </p>
              <div className="h-3 w-full max-w-md overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(doneCount / Math.max(projects.length, 1)) * 100}%` }} />
              </div>
              {!progress.startHereDone ? (
                <LinkButton href={href({ name: 'start', step: 1 })} variant="violet" size="xl">
                  <FlagIcon weight="fill" className="size-7" />
                  Start Here
                </LinkButton>
              ) : next ? (
                <LinkButton href={href({ name: 'project', slug: next.slug, tab: 'gather' })} variant="violet" size="xl">
                  Continue: Project {next.number}
                  <ArrowRightIcon weight="bold" className="size-7" />
                </LinkButton>
              ) : (
                <LinkButton href={href({ name: 'bonus' })} variant="violet" size="xl">
                  Bonus Ideas
                  <ArrowRightIcon weight="bold" className="size-7" />
                </LinkButton>
              )}
            </>
          )}
        </div>
      </div>
    </Page>
  )
}
