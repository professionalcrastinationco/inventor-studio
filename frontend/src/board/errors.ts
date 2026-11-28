/**
 * Kid-friendly error messages from MicroPython output.
 *
 * Shapes confirmed from real MicroPython v1.29 output (see
 * testing/unit/fixtures/README.md):
 *
 *   Compile time (no ", in ..."):          Run time:
 *   Traceback (most recent call last):     Traceback (most recent call last):
 *     File "main.py", line 3                 File "main.py", line 4, in <module>
 *   IndentationError: unexpected indent      File "main.py", line 3, in go
 *                                            File "/lib/x.py", line 2, in show
 *                                          NameError: name 'Led' isn't defined
 *
 * A missing indent after `if x:` is reported as `SyntaxError: invalid syntax`.
 * OSError prints as `OSError: [Errno 19] ENODEV` or as `OSError: 116` (no name).
 * KeyboardInterrupt prints as `KeyboardInterrupt: ` (trailing space).
 */

import { knownHelper } from './helpers'

export type ErrorKind = 'indentation' | 'syntax' | 'name' | 'import' | 'part-not-answering' | 'stopped' | 'other'

/** Where the banner's extra link goes. Every banner also links to Debug Detective. */
export type ErrorLink = 'debug-detective' | 'build'

export interface FriendlyError {
  /** Line in main.py to highlight (the LAST main.py frame), or null. */
  line: number | null
  kind: ErrorKind
  /** Plain-English text for the red banner. */
  friendly: string
  /** The real error, for the small text under the banner (the whole traceback). */
  raw: string
  link: ErrorLink
  /** Exception type, e.g. "NameError". */
  type: string
  /** Text after "Type: ". */
  message: string
  /** NameError: the unknown name. ImportError: the module name. */
  name?: string
  /** ImportError of a helper we bundle: copy it and retry automatically. */
  helper?: string
  /** OSError number, when there is one. */
  errno?: number
}

export const UNPLUGGED_MESSAGE = 'Board unplugged. Plug it back in and click Connect.'
export const PORT_BUSY_MESSAGE = 'Another tab is using the board. Close it, then click Connect.'
export const BOOT_BUTTON_MESSAGE = 'Hold the BOOT button on the board and try again.'
export const STOPPED_MESSAGE = 'Stopped.'
export const NO_WEB_SERIAL_MESSAGE = 'Use Chrome or Edge on a laptop, desktop or Chromebook to talk to your board.'
export const SUPPORTED_BOARDS_TEXT = 'ESP32, ESP32-S3, ESP32-C3 and ESP32-C6'

/** Set Up My Board refused an unknown chip. */
export function unknownChipMessage(chip: string): string {
  return `This guide works with ${SUPPORTED_BOARDS_TEXT} boards. This one is a ${chip}.`
}

export const friendlyText = {
  indentation: (n: number) => `Python cares about spaces. Line up line ${n} with the lines around it: 4 spaces for each step in.`,
  syntax: (n: number) => `Check line ${n} AND the line above it: a missing ), " or a : after if, while or def.`,
  name: (x: string) => `Python doesn't know '${x}'. Check spelling and capitals: led is not Led.`,
  import: (x: string) => `Python can't find '${x}'.`,
  partNotAnswering: "A part isn't answering. Check its wires, one at a time.",
  stopped: STOPPED_MESSAGE,
  /** Not in the brief: used for errors it does not list (TypeError, ValueError...). */
  otherWithLine: (n: number) => `Something went wrong on line ${n}. The real error is below.`,
  other: 'Something went wrong. The real error is below.',
}

const TRACEBACK = 'Traceback (most recent call last):'
const FRAME_RE = /^\s+File "([^"]*)", line (\d+)(?:, in (.*))?$/
const ERROR_LINE_RE = /^([A-Za-z_][\w.]*)(?::\s?(.*))?$/

const ENODEV = 19
const ETIMEDOUT_ESP32 = 116
const ETIMEDOUT_LINUX = 110

/**
 * Find the last complete traceback in `output` and explain it.
 * Returns null when there is no traceback, or it has not finished arriving yet.
 */
export function parseError(output: string, opts: { mainFile?: string } = {}): FriendlyError | null {
  const mainFile = opts.mainFile ?? 'main.py'
  const start = output.lastIndexOf(TRACEBACK)
  if (start < 0) return null
  const rest = output.slice(start + TRACEBACK.length)
  // Only complete lines (the error line must have its newline).
  const lastNl = rest.lastIndexOf('\n')
  if (lastNl < 0) return null
  const lines = rest.slice(0, lastNl).split('\n').map((l) => l.replace(/\r$/, ''))

  let line: number | null = null
  let errorLine: string | null = null
  let rawEnd = 0
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!
    if (i === 0 && l === '') continue
    const f = FRAME_RE.exec(l)
    if (f) {
      if (f[1] === mainFile || f[1] === '/' + mainFile) line = Number(f[2])
      continue
    }
    if (l.trim() === '') continue
    errorLine = l
    rawEnd = i
    break
  }
  if (errorLine === null) return null
  const m = ERROR_LINE_RE.exec(errorLine.trim())
  const raw = [TRACEBACK, ...lines.slice(lines[0] === '' ? 1 : 0, rawEnd + 1)].join('\n')
  const type = m ? m[1]! : errorLine.trim()
  const message = m ? (m[2] ?? '').trim() : ''
  const base = { line, raw, type, message }
  const generic = (): FriendlyError => ({
    ...base,
    kind: 'other',
    friendly: line !== null ? friendlyText.otherWithLine(line) : friendlyText.other,
    link: 'debug-detective',
  })

  switch (type) {
    case 'IndentationError':
      if (line === null) return generic()
      return { ...base, kind: 'indentation', friendly: friendlyText.indentation(line), link: 'debug-detective' }
    case 'SyntaxError':
      if (line === null) return generic()
      return { ...base, kind: 'syntax', friendly: friendlyText.syntax(line), link: 'debug-detective' }
    case 'NameError': {
      const n = /name '([^']*)'/.exec(message)
      const name = n ? n[1]! : message
      return { ...base, kind: 'name', name, friendly: friendlyText.name(name), link: 'debug-detective' }
    }
    case 'ImportError': {
      // "no module named 'ssd1306'", "no module named 'ir_rx.nec'", "can't import name sleepy"
      const q = /no module named '([^']*)'/.exec(message)
      const c = /can't import name (\S+)/.exec(message)
      const name = q ? q[1]! : c ? c[1]! : message
      const helper = q ? knownHelper(name) : null
      return {
        ...base,
        kind: 'import',
        name,
        ...(helper ? { helper } : {}),
        friendly: friendlyText.import(name),
        link: 'debug-detective',
      }
    }
    case 'OSError': {
      const e = /^\[Errno (\d+)\]\s*(\S*)/.exec(message) ?? /^(\d+)\b/.exec(message)
      const errno = e ? Number(e[1]) : undefined
      const sym = e?.[2] ?? ''
      const partGone =
        errno === ENODEV || errno === ETIMEDOUT_ESP32 || sym === 'ENODEV' || sym === 'ETIMEDOUT' || (errno === ETIMEDOUT_LINUX && sym === 'ETIMEDOUT')
      if (partGone) {
        return { ...base, kind: 'part-not-answering', errno, friendly: friendlyText.partNotAnswering, link: 'build' }
      }
      return { ...generic(), ...(errno !== undefined ? { errno } : {}) }
    }
    case 'KeyboardInterrupt':
      return { ...base, kind: 'stopped', friendly: friendlyText.stopped, link: 'debug-detective' }
    default:
      return generic()
  }
}
