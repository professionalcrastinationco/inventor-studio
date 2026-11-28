import { CheckCircleIcon, UsersThreeIcon } from '@phosphor-icons/react'
import { Page, PageHeader } from '../components/Shell'
import { Pill, Spinner, levelTone } from '../components/ui'
import { href } from '../lib/router'
import { useNotReadyProjects, useProjects } from '../state/content'
import { useProgress } from '../state/progress'

export function isNew(addedOn?: string): boolean {
  if (!addedOn) return false
  const t = Date.parse(addedOn)
  return Number.isFinite(t) && Date.now() - t < 1000 * 60 * 60 * 24 * 30
}

export function Projects() {
  const { projects } = useProjects()
  const notReady = useNotReadyProjects()
  const progress = useProgress()
  const nextSlug = projects?.find((p) => !progress.projectsDone.includes(p.slug))?.slug

  return (
    <Page>
      <PageHeader title="Projects">
        <p className="mt-2 text-slate-500">Easiest first. Pick any one you like.</p>
      </PageHeader>
      {!projects ? (
        <Spinner />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {projects.map((p) => {
            const done = progress.projectsDone.includes(p.slug)
            const next = p.slug === nextSlug
            return (
              <li key={p.slug}>
                <a
                  href={href({ name: 'project', slug: p.slug, tab: 'gather' })}
                  data-testid={`project-card-${p.number}`}
                  className={`relative flex h-full flex-col gap-3 rounded-2xl border-2 bg-white px-5 py-5 no-underline shadow-sm transition-colors hover:border-violet-300 ${
                    next ? 'border-violet-500' : 'border-line'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-navy text-xl font-extrabold text-white">
                      {p.number}
                    </span>
                    <div className="flex shrink-0 gap-2">
                      <Pill tone={levelTone(p.level)}>Level {p.level}</Pill>
                      {p.team && (
                        <Pill tone="pink">
                          <UsersThreeIcon weight="bold" className="size-4" />
                          Team-up
                        </Pill>
                      )}
                      {isNew(p.addedOn) && <Pill tone="amber">New!</Pill>}
                    </div>
                    <span className="ml-auto shrink-0">
                      {done ? (
                        <CheckCircleIcon weight="fill" className="size-9 text-emerald-600" aria-label="Done" data-testid="done-check" />
                      ) : next ? (
                        <span
                          data-badge=""
                          className="absolute -top-4 right-5 rounded-full bg-violet-600 px-4 py-1 text-base font-bold whitespace-nowrap text-white shadow-sm"
                        >
                          Next up
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-navy">{p.title}</h2>
                  <p className="text-lg text-slate-500">{p.goal}</p>
                </a>
              </li>
            )
          })}
          {notReady.map((p) => (
            <li key={p.slug}>
              <a
                href={href({ name: 'project', slug: p.slug, tab: 'gather' })}
                data-testid={`project-card-${p.number}`}
                data-not-ready=""
                className="flex h-full flex-col gap-3 rounded-2xl border-2 border-dashed border-line bg-slate-50 px-5 py-5 text-slate-500 no-underline"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-slate-300 text-xl font-extrabold text-white">
                    {p.number}
                  </span>
                  <Pill tone="slate">Not ready for your board yet</Pill>
                </div>
                <h2 className="text-2xl font-bold text-slate-500">{p.title}</h2>
                <p className="text-lg">{p.goal}</p>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
