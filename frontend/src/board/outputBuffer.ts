/**
 * Output panel buffer (last ~500 lines) and the Show Graph number series
 * (numbers printed one per line, last ~200).
 */

export const DEFAULT_MAX_LINES = 500
export const DEFAULT_MAX_POINTS = 200

/** A line that is just one number, like "512", "-3", "21.5" or "1e3". */
const NUMBER_RE = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/

/** The number on this line, or null if the line is not exactly one number. */
export function extractNumber(line: string): number | null {
  const t = line.trim()
  if (!NUMBER_RE.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/**
 * Board chatter that is not the kid's program, hidden by default:
 * the soft-reboot line, the MicroPython banner, the help line and REPL prompts.
 */
export function isBoardNoise(line: string): boolean {
  const t = line.trim()
  return (
    t === 'MPY: soft reboot' ||
    t === 'soft reboot' ||
    /^MicroPython v\d+\.\d+.* on \d{4}-\d{2}-\d{2}; /.test(t) ||
    t === 'Type "help()" for more information.' ||
    t === '>>>' ||
    t === '>' ||
    t === 'raw REPL; CTRL-B to exit'
  )
}

export interface OutputBufferOptions {
  maxLines?: number
  maxPoints?: number
  /** Hide board chatter (see isBoardNoise). Default true. */
  hideBoardNoise?: boolean
}

export class OutputBuffer {
  readonly maxLines: number
  readonly maxPoints: number
  readonly hideBoardNoise: boolean
  private done: string[] = []
  private partial = ''
  private points: number[] = []
  private pendingCR = false
  private listeners = new Set<() => void>()

  constructor(opts: OutputBufferOptions = {}) {
    this.maxLines = opts.maxLines ?? DEFAULT_MAX_LINES
    this.maxPoints = opts.maxPoints ?? DEFAULT_MAX_POINTS
    this.hideBoardNoise = opts.hideBoardNoise ?? true
  }

  /** Add text from the board. Handles \r\n, \n, and chunks split anywhere. */
  append(text: string): void {
    if (!text) return
    for (const ch of text) {
      if (this.pendingCR) {
        this.pendingCR = false
        if (ch === '\n') {
          this.endLine()
          continue
        }
        // A lone \r: treat as a line break too.
        this.endLine()
      }
      if (ch === '\r') this.pendingCR = true
      else if (ch === '\n') this.endLine()
      else this.partial += ch
    }
    this.emit()
  }

  /** Add a whole line of our own (like "Stopped."). */
  appendLine(line: string): void {
    if (this.partial || this.pendingCR) {
      this.pendingCR = false
      this.endLine()
    }
    this.partial = line
    this.endLine()
    this.emit()
  }

  private endLine() {
    const line = this.partial
    this.partial = ''
    if (this.hideBoardNoise && isBoardNoise(line)) return
    this.done.push(line)
    if (this.done.length > this.maxLines) this.done.splice(0, this.done.length - this.maxLines)
    const n = extractNumber(line)
    if (n !== null) {
      this.points.push(n)
      if (this.points.length > this.maxPoints) this.points.splice(0, this.points.length - this.maxPoints)
    }
  }

  /** Lines to show, including the unfinished last line (prompts like ">>> " hidden). */
  lines(): string[] {
    const showPartial = this.partial && !(this.hideBoardNoise && isBoardNoise(this.partial))
    const all = showPartial ? [...this.done, this.partial] : [...this.done]
    return all.length > this.maxLines ? all.slice(all.length - this.maxLines) : all
  }

  /** The visible text joined with \n. */
  text(): string {
    return this.lines().join('\n')
  }

  /** Numbers for Show Graph, oldest first. */
  series(): number[] {
    return [...this.points]
  }

  clear(): void {
    this.done = []
    this.partial = ''
    this.points = []
    this.pendingCR = false
    this.emit()
  }

  /** Called after every change. Returns an unsubscribe function. */
  subscribe(cb: () => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private emit() {
    for (const cb of [...this.listeners]) cb()
  }
}
