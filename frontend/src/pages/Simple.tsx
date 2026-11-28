import { NextUpDock, PageFoot, PageHead, Screen } from '../components/Shell'
import { CheckList, Note, SectionTitle } from '../components/ui'
import { imageUrl } from '../lib/content'
import { Rich } from '../lib/text'
import { useSite } from '../state/content'

export function Parts() {
  const site = useSite()
  return (
    <Screen scroll dock={<NextUpDock />} testId="parts">
      <PageHead title="Parts">
        <p>Everything in your kit, and which projects use it.</p>
      </PageHead>
      <div className="mb-10 max-w-3xl">
        <Note>These pictures are AI-made stand-ins. Your real parts can look a little different.</Note>
      </div>
      <div className="flex flex-col gap-14">
        {site.inventory.map((pg) => (
          <section key={pg.page}>
            <SectionTitle className="mb-6">{pg.page}</SectionTitle>
            <div className="flex flex-col gap-8">
              {pg.groups.map((g) => (
                <div key={g.name}>
                  <h3 className="mb-4 text-lg font-semibold !text-slate-500">{g.name}</h3>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-6">
                    {g.items.map((it) => {
                      const bonus = it.usedIn === 'Bonus part'
                      return (
                        <li key={it.name} className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgb(15_23_42/0.05),0_10px_28px_rgb(15_23_42/0.06)]">
                          <div className="grid h-36 place-items-center bg-slate-100">
                            <img src={imageUrl(it.image)} alt="" loading="lazy" className="h-28 max-w-[70%] object-contain mix-blend-multiply" />
                          </div>
                          <div className="flex flex-col gap-2 px-6 pt-4 pb-5">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="font-head text-xl font-bold text-ink">{it.name}</span>
                              <span className="font-semibold whitespace-nowrap text-slate-500 tabular-nums">×{it.quantity}</span>
                            </div>
                            {bonus ? (
                              <span data-badge="" className="self-start rounded-full border-2 border-dashed border-slate-300 px-3 py-0.5 text-[15px] font-semibold text-slate-500">
                                Bonus part
                              </span>
                            ) : (
                              <span className="text-slate-500">{it.usedIn}</span>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <PageFoot />
    </Screen>
  )
}

export function DebugDetective() {
  const site = useSite()
  return (
    <Screen scroll dock={<NextUpDock />} testId="debug">
      <PageHead title="Debug Detective">
        <p>Something not working? Find it here, then try the fix.</p>
      </PageHead>
      <DebugTable rows={site.debugDetective} />
      <PageFoot />
    </Screen>
  )
}

export function DebugTable({ rows }: { rows: { problem: string; fix: string }[] }) {
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgb(15_23_42/0.05),0_10px_28px_rgb(15_23_42/0.06)]">
      <table className="dtable" data-testid="debug-table">
        <thead>
          <tr>
            <th className="w-[38%]">If this happens…</th>
            <th>Try this</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r.problem}</td>
              <td>
                <Rich text={r.fix} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Bonus() {
  const site = useSite()
  return (
    <Screen scroll dock={<NextUpDock />} testId="bonus">
      <PageHead title="Bonus">
        <p>Done with the projects? These parts are waiting for your own ideas.</p>
      </PageHead>
      <ul className="mb-12 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-8">
        {site.bonusIdeas.map((b) => (
          <li key={b.title} className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgb(15_23_42/0.05),0_10px_28px_rgb(15_23_42/0.06)]">
            <div className="grid h-36 place-items-center bg-slate-100">
              <img src={imageUrl(b.image)} alt="" loading="lazy" className="h-28 max-w-[70%] object-contain mix-blend-multiply" />
            </div>
            <div className="flex flex-col gap-3 px-7 pt-5 pb-7">
              <h2 className="text-[23px] leading-tight">{b.title}</h2>
              <p className="text-slate-600">
                <Rich text={b.text} />
              </p>
            </div>
          </li>
        ))}
      </ul>
      <section className="card max-w-4xl">
        <SectionTitle className="mb-4">Safety Rules</SectionTitle>
        <CheckList items={site.bonusRules} />
      </section>
      <PageFoot />
    </Screen>
  )
}
