import { useState } from 'react'
import { CheckIcon, PackageIcon } from '@phosphor-icons/react'
import { CheckRow, SectionTitle } from '../components/ui'
import { imageUrl } from '../lib/content'
import { matchPartImages, Rich } from '../lib/text'
import type { Project } from '../lib/types'
import { useSite } from '../state/content'

export function GatherTab({ project }: { project: Project }) {
  const site = useSite()
  const [have, setHave] = useState<Record<number, boolean>>({})
  const unplug = site.howToReadAMap[0]

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]" data-testid="gather-tab">
      <section>
        <SectionTitle className="mb-4">Gather Your Parts</SectionTitle>
        <ul className="flex flex-col gap-3">
          {project.parts.map((part, i) => {
            const imgs = matchPartImages(part, site.inventory)
            const on = !!have[i]
            return (
              <li key={i}>
                <label
                  className={`flex min-h-20 cursor-pointer items-center gap-5 rounded-2xl border-2 bg-white px-5 py-3.5 ${
                    on ? 'border-emerald-300' : 'border-line hover:border-slate-300'
                  }`}
                >
                  <input type="checkbox" className="peer sr-only" checked={on} onChange={(e) => setHave((h) => ({ ...h, [i]: e.target.checked }))} />
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg border-2 ${on ? 'border-slate-400 text-slate-500' : 'border-slate-300 text-transparent'} peer-focus-visible:outline-3 peer-focus-visible:outline-violet-600`}
                  >
                    <CheckIcon weight="bold" className="size-5" />
                  </span>
                  <span className="flex w-[176px] shrink-0 items-center gap-2">
                    {imgs.length ? (
                      imgs.map((it) => <img key={it.image} src={imageUrl(it.image)} alt="" className="h-14 w-14 shrink-0 object-contain" />)
                    ) : (
                      <PackageIcon weight="duotone" className="size-12 text-slate-300" />
                    )}
                  </span>
                  <span className={`text-xl font-semibold ${on ? 'text-slate-500' : 'text-ink'}`}>{part}</span>
                </label>
              </li>
            )
          })}
        </ul>
      </section>
      <section>
        <SectionTitle className="mb-4">Build Tips</SectionTitle>
        <ul className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-6">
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
  )
}
