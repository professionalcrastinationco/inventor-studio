import { ArrowRightIcon, CodeIcon } from '@phosphor-icons/react'
import { Dock, Screen } from '../components/Shell'
import { Button, LinkButton } from '../components/ui'
import { href, navigate } from '../lib/router'
import { changesCode, Rich } from '../lib/text'
import type { Project } from '../lib/types'
import type { MakeRail } from '../pages/ProjectPage'

const DIFF_TONE: Record<string, string> = {
  Easy: 'bg-emerald-50 text-emerald-700',
  Medium: 'bg-sky-50 text-sky-700',
  Challenge: 'bg-orange-50 text-orange-700',
  Play: 'bg-pink-50 text-pink-700',
}

export function LevelUpTab({ project, nextProject, makeRail }: { project: Project; nextProject: Project | undefined; makeRail: MakeRail }) {
  return (
    <Screen
      rail={makeRail()}
      scroll
      testId="levelup-screen"
      dock={
        <Dock
          kick="Level Up"
          small
          line={<Rich text="Change the code, then click **Upload** again. Messed up? **Reset Code** brings back the original." />}
          actions={
            nextProject ? (
              <LinkButton href={href({ name: 'project', slug: nextProject.slug, tab: 'gather' })} variant="go" testId="next-project">
                Next Project
                <ArrowRightIcon weight="bold" />
              </LinkButton>
            ) : (
              <LinkButton href={href({ name: 'bonus' })} variant="go">
                Bonus Ideas
                <ArrowRightIcon weight="bold" />
              </LinkButton>
            )
          }
        />
      }
    >
      <ul className="grid gap-8 xl:grid-cols-3" data-testid="levelup-tab">
        {project.levelUps.map((l, i) => (
          <li key={i} className="card flex flex-col gap-3">
            <span data-badge="" className={`self-start rounded-full px-3 py-1 text-[15px] font-semibold ${DIFF_TONE[l.difficulty] ?? 'bg-slate-100 text-slate-600'}`}>
              {l.difficulty}
            </span>
            <h2 className="text-[24px] leading-tight">{l.title}</h2>
            <p>
              <Rich text={l.how} />
            </p>
            {l.needs && <p className="text-slate-500">You need: {l.needs}</p>}
            {changesCode(l.how) && (
              <Button className="mt-auto self-start" onClick={() => navigate({ name: 'project', slug: project.slug, tab: 'code' })} data-testid="open-code">
                <CodeIcon weight="bold" />
                Open Code
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Screen>
  )
}
