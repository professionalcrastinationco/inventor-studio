import { CheckIcon, CpuIcon, InfoIcon, SealCheckIcon } from '@phosphor-icons/react'
import { NextUpDock, Screen } from '../components/Shell'
import { AiPill, Spinner } from '../components/ui'
import { imageUrl } from '../lib/content'
import { href } from '../lib/router'
import { openWelcome } from '../lib/welcome'
import { useProjects, useSite } from '../state/content'
import { useProgress } from '../state/progress'

export function Home() {
  const site = useSite()
  const progress = useProgress()
  const { projects } = useProjects()
  const w = site.welcome
  const doneCount = projects ? projects.filter((p) => progress.projectsDone.includes(p.slug)).length : 0
  const next = projects?.find((p) => !progress.projectsDone.includes(p.slug))
  const n = projects?.length ?? 0
  // the green line runs to the last done project in a row from the start
  let run = 0
  while (projects && run < n && progress.projectsDone.includes(projects[run]!.slug)) run++

  return (
    <Screen dock={<NextUpDock />} testId="home">
      <div className="homegrid">
        <section className="hl">
          <p className="eyebrow" data-caption="">
            {w.eyebrow}
          </p>
          <h1>{w.title}</h1>
          <p className="serial">
            <SealCheckIcon weight="fill" />
            {w.personalLine}
          </p>
          {!projects ? (
            <Spinner />
          ) : (
            <div className="trailblock">
              <p className="cap" data-testid="progress-count">
                <b>
                  {doneCount} of {n}
                </b>{' '}
                projects done
              </p>
              <div className="nodes">
                {run > 1 && <span className="fill" style={{ width: `calc((100% - 48px) * ${(run - 1) / Math.max(n - 1, 1)})` }} />}
                <ol className="contents" aria-label="Projects">
                {projects.map((p) => {
                  const done = progress.projectsDone.includes(p.slug)
                  const now = progress.startHereDone && p.slug === next?.slug
                  return (
                    <li key={p.slug} className="contents">
                      <a
                        href={href({ name: 'project', slug: p.slug, tab: 'gather' })}
                        className={`node ${done ? 'done' : now ? 'now' : ''}`}
                        title={`Project ${p.number}: ${p.title}${done ? ' (done)' : ''}`}
                        aria-label={`Project ${p.number}: ${p.title}${done ? ' (done)' : ''}`}
                      >
                        {done ? <CheckIcon weight="bold" /> : p.number}
                      </a>
                    </li>
                  )
                })}
                </ol>
              </div>
            </div>
          )}
          <div className="homequiet">
            <a href={href({ name: 'start', step: 3 })} className="btn btn-quiet" data-testid="home-setup">
              <CpuIcon weight="bold" />
              Set Up My Board
            </a>
            <button type="button" className="btn btn-quiet" onClick={openWelcome} data-testid="about-app">
              <InfoIcon weight="bold" />
              {site.welcomeDialog.aboutLink}
            </button>
            <AiPill text={site.aiNote} />
          </div>
        </section>
        <section className="hero">
          <img src={imageUrl(w.heroImage)} alt="ESP32 board" data-testid="hero" />
        </section>
      </div>
    </Screen>
  )
}
