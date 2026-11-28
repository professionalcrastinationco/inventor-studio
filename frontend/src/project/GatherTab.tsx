import { useState } from 'react'
import { ArrowRightIcon, CheckIcon, PackageIcon } from '@phosphor-icons/react'
import { Dock, Screen } from '../components/Shell'
import { CheckRow, LinkButton, SectionTitle } from '../components/ui'
import { imageUrl } from '../lib/content'
import { href } from '../lib/router'
import { keepTogether, matchPartImages, Rich } from '../lib/text'
import type { Project } from '../lib/types'
import type { MakeRail } from '../pages/ProjectPage'
import { useSite } from '../state/content'

export function GatherTab({ project, makeRail }: { project: Project; makeRail: MakeRail }) {
  const site = useSite()
  const [have, setHave] = useState<Record<number, boolean>>({})
  const unplug = site.howToReadAMap[0]
  const got = project.parts.filter((_, i) => have[i]).length

  return (
    <Screen
      rail={makeRail()}
      scroll
      testId="gather-screen"
      dock={
        <Dock
          kick={`${got} of ${project.parts.length} parts found`}
          line={project.goal}
          small
          actions={
            <LinkButton href={href({ name: 'project', slug: project.slug, tab: 'build' })} variant="go">
              Next: Build
              <ArrowRightIcon weight="bold" />
            </LinkButton>
          }
        />
      }
    >
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" data-testid="gather-tab">
        <section>
          <SectionTitle className="mb-5">Gather Your Parts</SectionTitle>
          {/* one shared column grid: the picture column is as wide as this project's widest
              set of pictures, and every name starts at the same spot */}
          <ul className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-y-3">
            {project.parts.map((part, i) => {
              const imgs = matchPartImages(part, site.inventory)
              const on = !!have[i]
              return (
                <li key={i} className="col-span-3 grid grid-cols-subgrid">
                  <label
                    className={`col-span-3 grid min-h-20 cursor-pointer grid-cols-subgrid items-center gap-x-5 rounded-[20px] bg-white px-5 py-3 shadow-[0_1px_2px_rgb(15_23_42/0.05),0_6px_18px_rgb(15_23_42/0.05)] ${
                      on ? 'opacity-100' : ''
                    }`}
                  >
                    <input type="checkbox" className="peer sr-only" checked={on} onChange={(e) => setHave((h) => ({ ...h, [i]: e.target.checked }))} />
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-orange-400 ${
                        on ? 'border-slate-400 text-slate-500' : 'border-slate-300 text-transparent'
                      }`}
                    >
                      <CheckIcon weight="bold" className="size-5" />
                    </span>
                    <span className="flex items-center gap-1">
                      {imgs.length ? (
                        imgs.map((it) => <img key={it.image} src={imageUrl(it.image)} alt="" className="size-12 shrink-0 object-contain" />)
                      ) : (
                        <PackageIcon weight="duotone" className="size-12 text-slate-300" />
                      )}
                    </span>
                    <span className={`text-xl font-semibold text-balance ${on ? 'text-slate-500 line-through decoration-slate-300' : 'text-ink'}`}>
                      {keepTogether(part)}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </section>
        <section>
          <SectionTitle className="mb-5">Build Tips</SectionTitle>
          <ul className="checks card">
            {unplug && (
              <CheckRow ok>
                <strong>{unplug}</strong>
              </CheckRow>
            )}
            {project.buildTips.map((t, i) => (
              <CheckRow key={i} ok={!t.warning}>
                <Rich text={t.text} />
              </CheckRow>
            ))}
          </ul>
        </section>
      </div>
    </Screen>
  )
}
