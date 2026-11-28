import { Page, PageHeader } from '../components/Shell'
import { Card, CheckList, Note, SectionTitle } from '../components/ui'
import { imageUrl } from '../lib/content'
import { Rich } from '../lib/text'
import { useSite } from '../state/content'

export function Parts() {
  const site = useSite()
  return (
    <Page>
      <PageHeader title="Parts">
        <p className="mt-2 text-slate-500">Everything in your kit, and which projects use it.</p>
      </PageHeader>
      <div className="mb-8 max-w-3xl">
        <Note>These pictures are AI-made stand-ins. Your real parts can look a little different.</Note>
      </div>
      <div className="flex flex-col gap-12">
        {site.inventory.map((pg) => (
          <section key={pg.page}>
            <SectionTitle className="mb-5">{pg.page}</SectionTitle>
            <div className="flex flex-col gap-8">
              {pg.groups.map((g) => (
                <div key={g.name}>
                  <h3 className="mb-3 text-lg font-bold text-slate-500">{g.name}</h3>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                    {g.items.map((it) => {
                      const bonus = it.usedIn === 'Bonus part'
                      return (
                        <li key={it.name} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5 shadow-sm">
                          <img src={imageUrl(it.image)} alt="" loading="lazy" className="h-36 w-full object-contain" />
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-lg font-bold text-navy">{it.name}</span>
                            <span className="text-lg font-semibold whitespace-nowrap text-slate-500 tabular-nums">×{it.quantity}</span>
                          </div>
                          {bonus ? (
                            <span data-badge="" className="self-start rounded-full border-2 border-dashed border-slate-400 px-3 py-0.5 text-sm font-semibold text-slate-600">
                              Bonus part
                            </span>
                          ) : (
                            <span className="text-lg text-slate-500">{it.usedIn}</span>
                          )}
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
    </Page>
  )
}

export function DebugDetective() {
  const site = useSite()
  return (
    <Page>
      <PageHeader title="Debug Detective">
        <p className="mt-2 text-slate-500">Something not working? Find it here, then try the fix.</p>
      </PageHeader>
      <DebugTable rows={site.debugDetective} />
    </Page>
  )
}

export function DebugTable({ rows }: { rows: { problem: string; fix: string }[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      <table className="w-full text-left" data-testid="debug-table">
        <thead className="bg-slate-50">
          <tr>
            <th className="w-[38%] px-6 py-4 text-lg font-bold text-navy">If this happens…</th>
            <th className="px-6 py-4 text-lg font-bold text-navy">Try this</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line align-top">
              <td className="px-6 py-4 font-semibold">{r.problem}</td>
              <td className="px-6 py-4">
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
    <Page>
      <PageHeader title="Bonus">
        <p className="mt-2 text-slate-500">Done with the projects? These parts are waiting for your own ideas.</p>
      </PageHeader>
      <ul className="mb-10 grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-5">
        {site.bonusIdeas.map((b) => (
          <li key={b.title}>
            <Card className="flex h-full flex-col gap-3">
              <img src={imageUrl(b.image)} alt="" loading="lazy" className="h-40 w-full object-contain" />
              <h2 className="text-2xl font-bold text-navy">{b.title}</h2>
              <p>
                <Rich text={b.text} />
              </p>
            </Card>
          </li>
        ))}
      </ul>
      <Card className="max-w-4xl">
        <SectionTitle className="mb-4">Safety Rules</SectionTitle>
        <CheckList items={site.bonusRules} />
      </Card>
    </Page>
  )
}
