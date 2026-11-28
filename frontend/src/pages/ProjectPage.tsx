import { useEffect } from 'react'
import { flushSync } from 'react-dom'
import { PrinterIcon, UsersThreeIcon } from '@phosphor-icons/react'
import { PageHeader } from '../components/Shell'
import { WiringMap } from '../components/WiringMap'
import { LinkButton, Pill, Spinner, levelTone } from '../components/ui'
import { href, type TabId } from '../lib/router'
import { isGroundWire, targetText, wireSentence, Rich } from '../lib/text'
import type { Project } from '../lib/types'
import { BuildTab } from '../project/BuildTab'
import { CodeTab } from '../project/CodeTab'
import { GatherTab } from '../project/GatherTab'
import { LevelUpTab } from '../project/LevelUpTab'
import { TestTab } from '../project/TestTab'
import { flushPendingEdits, loadEdits, useEditsVersion } from '../state/codeEdits'
import { useContentText, useProjects } from '../state/content'
import { useProfile } from '../state/profile'
import { Page } from '../components/Shell'
import { isNew } from './Projects'

const TAB_LABELS: Record<TabId, string> = {
  gather: 'Gather',
  build: 'Build',
  code: 'Code',
  test: 'Test',
  levelup: 'Level Up',
}

export function ProjectPage({ slug, tab }: { slug: string; tab: TabId }) {
  const profile = useProfile()
  const { projects } = useProjects()
  if (!projects || !profile) return <Spinner />
  const index = projects.findIndex((p) => p.slug === slug)
  const project = projects[index]
  if (!project) {
    return (
      <Page>
        <PageHeader title="Not ready for your board yet">
          <p className="mt-3 text-xl text-slate-600">This project doesn’t have a version for the {profile.name} yet.</p>
        </PageHeader>
        <LinkButton href={href({ name: 'projects' })} variant="violet" size="lg">
          See All Projects
        </LinkButton>
      </Page>
    )
  }
  const nextProject = projects[index + 1]
  const isBuild = tab === 'build'
  // Build and Code fill the screen height (map + wire step, editor + Output).
  const isFull = isBuild || tab === 'code'

  return (
    <>
      <div
        className={`no-print mx-auto flex w-full max-w-[1600px] flex-col px-6 lg:px-10 ${isFull ? 'min-h-full pt-3 pb-1.5 lg:h-full' : 'min-h-full py-6'}`}
        data-testid="project-page"
      >
        <PageHeader
          compact
          title={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span data-caption="" className="text-lg font-bold tracking-wide text-violet-700 uppercase">Project {project.number}</span>
              <span>{project.title}</span>
              <span className="flex gap-2">
                <Pill tone={levelTone(project.level)}>Level {project.level}</Pill>
                {project.team && (
                  <Pill tone="pink">
                    <UsersThreeIcon weight="bold" className="size-4" />
                    Team-up
                  </Pill>
                )}
                {isNew(project.addedOn) && <Pill tone="amber">New!</Pill>}
              </span>
            </span>
          }
        >
          <p className={`mt-0.5 text-lg text-slate-500 ${isFull ? 'truncate' : ''}`} title={project.goal}>
            {project.goal}
          </p>
        </PageHeader>

        <div className={`flex items-center gap-4 ${isFull ? 'my-1.5' : 'my-3'}`}>
          <ol className="flex flex-wrap gap-2" aria-label="Project steps" data-testid="project-tabs">
            {(Object.keys(TAB_LABELS) as TabId[]).map((t, i) => {
              const active = t === tab
              return (
                <li key={t}>
                  <a
                    href={href({ name: 'project', slug: project.slug, tab: t })}
                    aria-current={active ? 'step' : undefined}
                    className={`flex min-h-12 items-center gap-2.5 rounded-xl border-2 px-3 text-lg lg:px-4 font-semibold whitespace-nowrap no-underline ${
                      active ? 'border-violet-600 bg-violet-600 text-white' : 'border-line bg-white text-ink hover:border-slate-300'
                    }`}
                  >
                    <span
                      data-badge=""
                      className={`flex size-7 items-center justify-center rounded-full text-sm font-bold ${
                        active ? 'bg-white text-violet-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {i + 1}
                    </span>
                    {TAB_LABELS[t]}
                  </a>
                </li>
              )
            })}
          </ol>
          <button
            type="button"
            onClick={() => {
              // Typing still waiting for the auto-save goes on the paper too.
              flushSync(flushPendingEdits)
              window.print()
            }}
            className={`ml-auto flex min-h-12 items-center gap-2 rounded-xl px-3 text-lg font-semibold text-slate-600 hover:bg-slate-100 hover:text-ink`}
          >
            <PrinterIcon weight="bold" className="size-5" />
            Print
          </button>
        </div>

        {tab === 'gather' && <GatherTab project={project} />}
        {tab === 'build' && <BuildTab project={project} />}
        {tab === 'code' && <CodeTab project={project} profile={profile} />}
        {tab === 'test' && <TestTab project={project} nextProject={nextProject} />}
        {tab === 'levelup' && <LevelUpTab project={project} />}
      </div>
      <PrintSheet project={project} profileId={profile.id} />
    </>
  )
}

/** Paper version: map + wire list + code (his saved edits, else the original) + test, on one or two pages. */
function PrintSheet({ project, profileId }: { project: Project; profileId: string }) {
  const { text: original } = useContentText(project.code)
  useEditsVersion() // re-read the saved edits whenever they change
  const text = loadEdits(profileId, project.slug) ?? original
  useEffect(() => {
    // Ctrl+P skips the Print button: save pending typing before the page is printed.
    const before = () => flushSync(flushPendingEdits)
    window.addEventListener('beforeprint', before)
    return () => window.removeEventListener('beforeprint', before)
  }, [])
  return (
    <div className="print-only print-sheet p-2 text-ink">
      <h1 className="text-2xl font-extrabold">
        Project {project.number}: {project.title}
      </h1>
      <p className="mb-3">{project.goal}</p>
      <div className="print-map mb-3 aspect-[1180/600] w-full">
        <WiringMap mapPath={project.map} activeNet={null} className="h-full w-full" testId="print-map" />
      </div>
      <h2 className="text-lg font-bold">Wires</h2>
      <ol className="mb-3 list-decimal pl-6">
        {project.wires.map((w, i) => (
          <li key={i}>
            {isGroundWire(w, i, project.wires) ? `${w.from} → ${w.to.map(targetText).join(' · ')}. ${w.note ?? ''}` : wireSentence(w)}
          </li>
        ))}
      </ol>
      <h2 className="text-lg font-bold">Code</h2>
      <pre className="mb-3 rounded border border-slate-300 p-2 font-mono">{text ?? ''}</pre>
      <h2 className="text-lg font-bold">What Should Happen</h2>
      <p>
        <Rich text={project.whatShouldHappen} />
      </p>
    </div>
  )
}
