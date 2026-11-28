import { useEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands'
import { python } from '@codemirror/lang-python'
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { EditorSelection, EditorState, RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type Command,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view'

/** Tab = 4 spaces at the cursor (or indent the selected lines). Shift-Tab = out one step. */
const tabFourSpaces: Command = (view) => {
  if (view.state.readOnly) return false
  if (view.state.selection.ranges.some((r) => !r.empty)) return indentMore(view)
  view.dispatch(
    view.state.changeByRange((r) => ({ changes: { from: r.from, insert: '    ' }, range: EditorSelection.cursor(r.from + 4) })),
    { scrollIntoView: true, userEvent: 'input' },
  )
  return true
}

/** Hand-rolled indent guides: a faint line every 4 columns of leading spaces. */
const indentGuideMark = Decoration.mark({ class: 'cm-indent-guide' })
function guides(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>()
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = view.state.doc.lineAt(pos)
      const n = /^ */.exec(line.text)![0].length
      if (n >= 4 && n < line.text.length) b.add(line.from, line.from + n - (n % 4), indentGuideMark)
      pos = line.to + 1
    }
  }
  return b.finish()
}
const indentGuides = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = guides(view)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged) this.decorations = guides(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)

/** The red highlight on the line a traceback points at. */
export const setErrorLine = StateEffect.define<number | null>()
const errorLineDeco = Decoration.line({ class: 'cm-error-line' })
const errorLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes)
    for (const e of tr.effects) {
      if (!e.is(setErrorLine)) continue
      if (e.value === null || e.value < 1 || e.value > tr.state.doc.lines) deco = Decoration.none
      else deco = Decoration.set([errorLineDeco.range(tr.state.doc.line(e.value).from)])
    }
    return deco
  },
  provide: (f) => EditorView.decorations.from(f),
})

const theme = EditorView.theme({
  '&': { fontSize: '20px', height: '100%', backgroundColor: '#ffffff' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, Consolas, monospace', lineHeight: '1.4' },
  '.cm-content': { padding: '4px 0 12px' },
  '.cm-gutters': { backgroundColor: '#ffffff', color: '#94a3b8', border: 'none' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 12px' },
  '.cm-activeLine': { backgroundColor: '#f8fafc' },
  '.cm-activeLineGutter': { backgroundColor: '#f1f5f9', color: '#0f172a' },
  '&.cm-focused': { outline: 'none' },
  '.cm-indent-guide': {
    backgroundImage: 'linear-gradient(to right, #e2e8f0 1px, transparent 1px)',
    backgroundSize: '4ch 100%',
    backgroundRepeat: 'repeat-x',
  },
  '.cm-error-line': { backgroundColor: '#fee2e2', boxShadow: 'inset 4px 0 0 #dc2626' },
})

/** Code colours from design D (no purple): keywords sky, numbers orange, strings emerald, comments slate. */
const codeColors = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword, t.bool, t.null, t.self], color: '#0369a1', fontWeight: '600' },
  { tag: [t.number, t.integer, t.float], color: '#c2410c' },
  { tag: [t.string, t.special(t.string)], color: '#047857' },
  { tag: [t.comment, t.lineComment], color: '#64748b' },
  { tag: [t.function(t.definition(t.variableName)), t.function(t.variableName), t.className], fontWeight: '600', color: '#0f172a' },
])

export function editorExtensions(onChange: (text: string) => void): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    syntaxHighlighting(codeColors, { fallback: true }),
    python(),
    indentUnit.of('    '),
    EditorState.tabSize.of(4),
    keymap.of([{ key: 'Tab', run: tabFourSpaces, shift: indentLess }, ...defaultKeymap, ...historyKeymap]),
    indentGuides,
    errorLineField,
    theme,
    EditorView.contentAttributes.of({ 'aria-label': 'Code editor', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) onChange(u.state.doc.toString())
    }),
  ]
}

export interface CodeEditorProps {
  initialText: string
  onChange: (text: string) => void
  /** Line to highlight in red, or null. */
  errorLine: number | null
  onReady: (view: EditorView | null) => void
}

/** CodeMirror 6, Python mode. Uncontrolled: the parent reads view.state.doc. */
export function CodeEditor({ initialText, onChange, errorLine, onReady }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({ doc: initialText, extensions: editorExtensions((t) => onChangeRef.current(t)) }),
    })
    viewRef.current = view
    onReady(view)
    // The self-hosted mono font may arrive after the first layout: measure again.
    void document.fonts?.ready.then(() => {
      if (viewRef.current === view) view.requestMeasure()
    })
    return () => {
      onReady(null)
      view.destroy()
      viewRef.current = null
    }
    // initialText is only the starting text; the editor owns it afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const effects: StateEffect<unknown>[] = [setErrorLine.of(errorLine)]
    if (errorLine && errorLine <= view.state.doc.lines) {
      effects.push(EditorView.scrollIntoView(view.state.doc.line(errorLine).from, { y: 'center' }))
    }
    view.dispatch({ effects })
  }, [errorLine])

  // The editor is cut to a whole number of lines, so the last visible line is never half shown.
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const outer = frame.current
    const inner = host.current
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return
    const fit = () => {
      const view = viewRef.current
      const line = view?.defaultLineHeight || 28
      const top = 4 // .cm-content top padding
      const room = outer.clientHeight
      if (room <= 0) return
      inner.style.height = `${top + Math.max(1, Math.floor((room - top) / line)) * line}px`
    }
    const ro = new ResizeObserver(fit)
    ro.observe(outer)
    void document.fonts?.ready.then(fit)
    fit()
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={frame} className="h-full min-h-0">
      <div ref={host} className="h-full min-h-0" data-testid="code-view" />
    </div>
  )
}
