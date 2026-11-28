import { CheckIcon, FlagIcon, StarIcon, UsersThreeIcon } from '@phosphor-icons/react'
import { NextUpDock, PageFoot, PageHead, Screen } from '../components/Shell'
import { Spinner } from '../components/ui'
import { imageUrl } from '../lib/content'
import { href } from '../lib/router'
import { projectImage } from '../lib/text'
import type { Project } from '../lib/types'
import { useNotReadyProjects, useProjects, useSite } from '../state/content'
import { useProgress } from '../state/progress'

export function isNew(addedOn?: string): boolean {
  if (!addedOn) return false
  const t = Date.parse(addedOn)
  return Number.isFinite(t) && Date.now() - t < 1000 * 60 * 60 * 24 * 30
}

function Stars({ n }: { n: number }) {
  return (
    <span className="stars" aria-label={`${n} of 3 stars`}>
      {Array.from({ length: Math.max(1, Math.min(n, 3)) }, (_, i) => (
        <StarIcon key={i} weight="fill" />
      ))}
    </span>
  )
}

function ProjectCard({ p, done, next, notReady = false }: { p: Project; done: boolean; next: boolean; notReady?: boolean }) {
  const site = useSite()
  return (
    <li>
      <a
        href={href({ name: 'project', slug: p.slug, tab: 'gather' })}
        data-testid={`project-card-${p.number}`}
        data-not-ready={notReady ? '' : undefined}
        className={`pcard ${notReady ? 'notready' : done ? 'done' : next ? 'next' : ''}`}
        title={p.goal}
      >
        <div className="tile">
          {next && !notReady && (
            <span className="flag" data-badge="">
              <FlagIcon weight="fill" />
              Next Up
            </span>
          )}
          {!next && !notReady && isNew(p.addedOn) && (
            <span className="flag new" data-badge="">
              New!
            </span>
          )}
          <img src={imageUrl(projectImage(p, site.inventory))} alt="" loading="lazy" />
        </div>
        <div className="pbody">
          <div className="ptop">
            <span className="num" data-badge="">
              {done && !notReady ? <CheckIcon weight="bold" aria-label="Done" data-testid="done-check" /> : p.number}
            </span>
            <h2>{p.title}</h2>
          </div>
          {notReady ? <p className="font-semibold">Not ready for your board yet</p> : <p>{p.goal}</p>}
          {p.team && !notReady && (
            <span className="team" data-badge="">
              <UsersThreeIcon weight="bold" />
              Team-up
            </span>
          )}
        </div>
      </a>
    </li>
  )
}

export function Projects() {
  const { projects } = useProjects()
  const notReady = useNotReadyProjects()
  const progress = useProgress()
  const nextSlug = projects?.find((p) => !progress.projectsDone.includes(p.slug))?.slug

  const all = projects ? [...projects.map((p) => ({ p, notReady: false })), ...notReady.map((p) => ({ p, notReady: true }))] : []
  all.sort((a, b) => a.p.number - b.p.number)
  const levels = [...new Set(all.map((x) => x.p.level))].sort((a, b) => a - b)

  return (
    <Screen scroll dock={<NextUpDock />} testId="projects">
      <PageHead title="Projects">
        <p>Easiest first. Pick any one you like.</p>
      </PageHead>
      {!projects ? (
        <Spinner />
      ) : (
        levels.map((lvl) => (
          <section className="lvl" key={lvl}>
            <div className="lvlhead">
              <h2>Level {lvl}</h2>
              <Stars n={lvl} />
            </div>
            <ul className="pgrid">
              {all
                .filter((x) => x.p.level === lvl)
                .map(({ p, notReady: nr }) => (
                  <ProjectCard key={p.slug} p={p} notReady={nr} done={progress.projectsDone.includes(p.slug)} next={p.slug === nextSlug} />
                ))}
            </ul>
          </section>
        ))
      )}
      <PageFoot />
    </Screen>
  )
}
