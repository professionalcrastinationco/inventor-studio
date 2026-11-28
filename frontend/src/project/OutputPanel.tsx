import { useLayoutEffect, useRef } from 'react'
import { TrashIcon } from '@phosphor-icons/react'
import { boardOutput, useBoardOutput } from '../state/boardSession'

/** Dark navy Output panel: monospace, auto-scroll, last ~500 lines, Clear. */
export function OutputPanel() {
  const { lines } = useBoardOutput()
  const box = useRef<HTMLPreElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (el) el.scrollTop = el.scrollHeight
  })
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-navy" aria-label="Output">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-700 pl-4">
        <h3 data-caption="" className="text-base font-bold tracking-wide text-slate-100">
          Output
        </h3>
        <button
          type="button"
          onClick={() => boardOutput.clear()}
          className="flex h-12 min-w-28 items-center justify-center gap-1.5 px-4 text-lg font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
          data-testid="output-clear"
        >
          <TrashIcon weight="bold" className="size-5" />
          Clear
        </button>
      </div>
      <pre
        ref={box}
        data-testid="output"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-1.5 font-mono text-base leading-snug whitespace-pre-wrap text-slate-200"
      >
        {lines.join('\n')}
      </pre>
    </section>
  )
}
