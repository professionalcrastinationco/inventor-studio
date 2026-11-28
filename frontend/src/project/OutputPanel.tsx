import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { TrashIcon } from '@phosphor-icons/react'
import { Button } from '../components/ui'
import { boardOutput, useBoardOutput } from '../state/boardSession'

/** Output: light monospace text, auto-scroll, last ~500 lines, Clear. Stop and Show Graph sit in its quiet footer. */
export function OutputPanel({ graph, foot }: { graph?: ReactNode; foot: ReactNode }) {
  const { lines } = useBoardOutput()
  const box = useRef<HTMLPreElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (el) el.scrollTop = el.scrollHeight
  })
  return (
    <section className="panel outpanel" aria-label="Output">
      <div className="phead">
        <h2>Output</h2>
        <Button variant="quiet" onClick={() => boardOutput.clear()} data-testid="output-clear">
          <TrashIcon weight="bold" />
          Clear
        </Button>
      </div>
      <div className="outbody">
        <pre ref={box} data-testid="output" className="outtext" data-empty="What your board prints shows up here.">
          {lines.join('\n')}
        </pre>
        {graph}
      </div>
      <div className="pfoot">{foot}</div>
    </section>
  )
}
