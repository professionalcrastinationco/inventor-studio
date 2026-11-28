import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { CodeIcon, FlaskIcon, PackageIcon, PlugsConnectedIcon, PrinterIcon, RocketLaunchIcon, SmileyMehIcon } from '@phosphor-icons/react'
import { Screen } from '../components/Shell'
import { Rail, type StopState, type TrailStop } from '../components/Trail'
import { WiringMap } from '../components/WiringMap'
import { AiPill, Button, LinkButton, Spinner } from '../components/ui'
import { href, type TabId } from '../lib/router'
import { isGroundWire, targetText, wireSentence, Rich } from '../lib/text'
import type { Project } from '../lib/types'
import { BuildTab } from '../project/BuildTab'
import { CodeTab } from '../project/CodeTab'
import { GatherTab } from '../project/GatherTab'
import { LevelUpTab } from '../project/LevelUpTab'
import { TestTab } from '../project/TestTab'
import { useBoard } from '../state/boardSession'
import { flushPendingEdits, loadEdits, useEditsVersion } from '../state/codeEdits'
import { useContentText, useProjects, useSite } from '../state/content'
import { useProfile } from '../state/profile'
import { useProgress } from '../state/progress'

const STEPS: { tab: TabId; label: string; icon: ReactNode }[] = [
  { tab: 'gather', label: 'Gather', icon: <PackageIcon weight="fill" /> },
  { tab: 'build', label: 'Build', icon: <PlugsConnectedIcon weight="fill" /> },
  { tab: 'code', label: 'Code', icon: <CodeIcon weight="bold" /> },
  { tab: 'test', label: 'Test', icon: <FlaskIcon weight="fill" /> },
  { tab: 'levelup', label: 'Level Up', icon: <RocketLaunchIcon weight="fill" /> },
]

/** Print: saves typing still waiting for the auto-save first, so it goes on the paper too. */
export function printProject() {
  flushSync(flushPendingEdits)
  window.print()
}

export function PrintButton() {
  return (
    <Button variant="quiet" onClick={printProject} data-testid="print">
      <PrinterIcon weight="bold" />
      Print
    </Button>
  )
}

/** The rail's quiet footer: Print and the AI pill. */
export function RailFoot({ print = true }: { print?: boolean }) {
  const site = useSite()
  return (
    <>
      {print && <PrintButton />}
      <AiPill text={site.aiNote} />
    </>
  )
}

const WIDE_CODE = '(min-width: 1800px)'
function useMatch(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => true,
  )
}

/** What each tab gets to draw the rail with its own extras (the wire list, the footer). */
export type MakeRail = (opts?: { wires?: ReactNode; foot?: ReactNode; slim?: boolean }) => ReactNode

export function ProjectPage({ slug, tab }: { slug: string; tab: TabId }) {
  const profile = useProfile()
  const { projects } = useProjects()
  const progress = useProgress()
  const board = useBoard()
  // The Code step needs the width for the editor: below 1800px its rail shows icons only.
  const wideCode = useMatch(WIDE_CODE)

  if (!projects || !profile) return <Spinner />
  const index = projects.findIndex((p) => p.slug === slug)
  const project = projects[index]
  if (!project) return <NotReady boardName={profile.name} />
  const nextProject = projects[index + 1]

  const projectDone = progress.projectsDone.includes(project.slug)
  const wiresDone = progress.wiresDone[project.slug] ?? []
  const allWires = project.wires.length > 0 && project.wires.every((w) => wiresDone.includes(String(w.net)))
  const uploaded = board.uploadKey === `${profile.id}/${project.slug}` && (board.upload === 'uploaded' || board.upload === 'stopped')
  const isDone: Record<TabId, boolean> = {
    gather: projectDone || wiresDone.length > 0,
    build: projectDone || allWires,
    code: projectDone || uploaded,
    test: projectDone,
    levelup: false,
  }

  const makeRail: MakeRail = (opts = {}) => {
    const stops: TrailStop[] = STEPS.map((s) => {
      const state: StopState = s.tab === tab ? 'now' : isDone[s.tab] ? 'done' : 'later'
      return {
        key: s.tab,
        label: s.label,
        href: href({ name: 'project', slug: project.slug, tab: s.tab }),
        icon: s.icon,
        state,
        children: s.tab === 'build' && tab === 'build' ? opts.wires : undefined,
      }
    })
    return (
      <Rail
        ariaLabel={`Project ${project.number} steps`}
        label={`Project ${project.number}`}
        title={project.title}
        short={project.number}
        stops={stops}
        slim={opts.slim}
        foot={opts.foot ?? <RailFoot />}
      />
    )
  }

  const slimCode = tab === 'code' && !wideCode
  return (
    <>
      <div className="contents" data-testid="project-page">
        {tab === 'gather' && <GatherTab project={project} makeRail={makeRail} />}
        {tab === 'build' && <BuildTab project={project} makeRail={makeRail} />}
        {tab === 'code' && <CodeTab project={project} profile={profile} makeRail={makeRail} slim={slimCode} />}
        {tab === 'test' && <TestTab project={project} nextProject={nextProject} makeRail={makeRail} doneCount={progress.projectsDone.length} total={projects.length} />}
        {tab === 'levelup' && <LevelUpTab project={project} nextProject={nextProject} makeRail={makeRail} />}
      </div>
      {createPortal(<PrintSheet project={project} profileId={profile.id} />, document.body)}
    </>
  )
}

function NotReadyPill() {
  const site = useSite()
  return <AiPill text={site.aiNote} />
}

function NotReady({ boardName }: { boardName: string }) {
  return (
    <Screen testId="not-ready">
      <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
        <SmileyMehIcon weight="duotone" className="size-24 text-slate-400" />
        <h1 className="text-[40px] leading-tight font-extrabold">Not ready for your board yet</h1>
        <p className="max-w-[46ch] text-xl text-slate-600">This project doesn’t have a version for the {boardName} yet.</p>
        <LinkButton href={href({ name: 'projects' })} variant="go">
          See All Projects
        </LinkButton>
        <NotReadyPill />
      </div>
    </Screen>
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
      <pre className="mb-3 rounded border border-slate-300 p-2">{text ?? ''}</pre>
      <h2 className="text-lg font-bold">What Should Happen</h2>
      <p>
        <Rich text={project.whatShouldHappen} />
      </p>
    </div>
  )
}
