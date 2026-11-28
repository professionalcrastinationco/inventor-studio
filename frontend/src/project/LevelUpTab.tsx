import { CodeIcon } from '@phosphor-icons/react'
import { Button, Pill, type PillTone } from '../components/ui'
import { navigate } from '../lib/router'
import { changesCode, Rich } from '../lib/text'
import type { Project } from '../lib/types'

const DIFF_TONE: Record<string, PillTone> = { Easy: 'emerald', Medium: 'sky', Challenge: 'orange', Play: 'pink' }

export function LevelUpTab({ project }: { project: Project }) {
  return (
    <div className="flex flex-col gap-6" data-testid="levelup-tab">
      <p className="text-xl">
        <Rich text="Change the code, then click **Upload** again. Messed up? **Reset Code** brings back the original." />
      </p>
      <ul className="grid gap-5 xl:grid-cols-3">
        {project.levelUps.map((l, i) => (
          <li key={i} className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-6 py-5 shadow-sm">
            <Pill tone={DIFF_TONE[l.difficulty] ?? 'slate'} className="self-start">
              {l.difficulty}
            </Pill>
            <h2 className="text-2xl font-bold text-navy">{l.title}</h2>
            <p className="text-lg">
              <Rich text={l.how} />
            </p>
            {l.needs && <p className="text-lg text-slate-500">You need: {l.needs}</p>}
            {changesCode(l.how) && (
              <Button
                variant="violet"
                className="mt-auto self-start"
                onClick={() => navigate({ name: 'project', slug: project.slug, tab: 'code' })}
                data-testid="open-code"
              >
                <CodeIcon weight="bold" className="size-5" />
                Open Code
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
