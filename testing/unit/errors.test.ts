import { describe, expect, it } from 'vitest'
import {
  BOOT_BUTTON_MESSAGE,
  PORT_BUSY_MESSAGE,
  UNPLUGGED_MESSAGE,
  parseError,
  unknownChipMessage,
  type FriendlyError,
} from '../../frontend/src/board/errors'
import { fixture, toCRLF, wasmTranscript } from './support'

type Expect = Partial<FriendlyError>

// REAL fixtures: MicroPython v1.29.0 unix port (see fixtures/README.md).
const REAL: Record<string, Expect> = {
  indent_unexpected: {
    kind: 'indentation',
    line: 3,
    friendly: 'Python cares about spaces. Line up line 3 with the lines around it: 4 spaces for each step in.',
  },
  indent_unindent: { kind: 'indentation', line: 2 },
  // A missing indent after "if True:" is a SyntaxError in MicroPython.
  indent_expected: {
    kind: 'syntax',
    line: 2,
    friendly: 'Check line 2 AND the line above it: a missing ), " or a : after if, while or def.',
  },
  syntax_paren: { kind: 'syntax', line: 3 },
  syntax_colon: { kind: 'syntax', line: 2 },
  syntax_quote: { kind: 'syntax', line: 1 },
  name_error: {
    kind: 'name',
    line: 3,
    name: 'Led',
    friendly: "Python doesn't know 'Led'. Check spelling and capitals: led is not Led.",
  },
  name_error_in_func: { kind: 'name', line: 2, name: 'leds' },
  import_ssd1306: { kind: 'import', line: 1, name: 'ssd1306', helper: 'ssd1306', friendly: "Python can't find 'ssd1306'." },
  import_from_ir_rx: { kind: 'import', name: 'ir_rx', helper: 'ir_rx' },
  import_ir_rx: { kind: 'import', name: 'ir_rx', helper: 'ir_rx' },
  import_ir_rx_nec_missing: { kind: 'import', name: 'ir_rx.nec', helper: 'ir_rx' },
  import_from_name: { kind: 'import', name: 'sleepy', friendly: "Python can't find 'sleepy'." },
  oserror_19: {
    kind: 'part-not-answering',
    line: 3,
    errno: 19,
    link: 'build',
    friendly: "A part isn't answering. Check its wires, one at a time.",
  },
  // Linux numbers ETIMEDOUT as 110 (ESP32 uses 116); matched by name.
  oserror_110: { kind: 'part-not-answering', errno: 110, link: 'build' },
  // The bare-number shape "OSError: 116".
  oserror_116_plain: { kind: 'part-not-answering', errno: 116, link: 'build' },
  error_in_other_module: { kind: 'other', line: 3, type: 'AttributeError', friendly: 'Something went wrong on line 3. The real error is below.' },
  keyboard_interrupt: { kind: 'stopped', line: 4, friendly: 'Stopped.' },
}

describe('error parser, real MicroPython tracebacks', () => {
  for (const [name, want] of Object.entries(REAL)) {
    for (const ending of ['LF (as captured)', 'CRLF (as serial sends it)']) {
      it(`${name} [${ending}]`, () => {
        const text = fixture(`tracebacks/${name}.txt`)
        const got = parseError(ending.startsWith('LF') ? text : toCRLF(text))
        expect(got).not.toBeNull()
        expect(got).toMatchObject(want)
        if (want.helper === undefined) expect(got!.helper).toBeUndefined()
        expect(got!.raw.startsWith('Traceback (most recent call last):')).toBe(true)
        expect(got!.raw).not.toContain('\r')
      })
    }
  }

  it('the raw text keeps the real error line', () => {
    expect(parseError(fixture('tracebacks/name_error.txt'))!.raw).toBe(
      "Traceback (most recent call last):\n  File \"main.py\", line 3, in <module>\nNameError: name 'Led' isn't defined",
    )
  })

  it('a raw-REPL traceback (File "<stdin>") has no main.py line', () => {
    const t = wasmTranscript()
    const stderr = t['exec name']!.got
    const got = parseError(stderr)!
    expect(got.kind).toBe('name')
    expect(got.line).toBeNull()
    expect(got.name).toBe('nope')
  })

  it('a SyntaxError outside main.py gets the generic text (no line to point at)', () => {
    const got = parseError(wasmTranscript()['exec syntax']!.got)!
    expect(got.kind).toBe('other')
    expect(got.line).toBeNull()
    expect(got.friendly).toBe('Something went wrong. The real error is below.')
  })
})

describe('error parser, hand-built ESP32 sessions', () => {
  it('ETIMEDOUT 116 inside a helper: last main.py frame, Build link', () => {
    const got = parseError(fixture('hand-built/esp32-run-oserror-116.txt'))!
    expect(got).toMatchObject({ kind: 'part-not-answering', line: 30, errno: 116, link: 'build' })
  })

  it('ENODEV from deep in ssd1306.py points at the main.py line', () => {
    const got = parseError(fixture('hand-built/esp32-run-ssd1306-enodev.txt'))!
    expect(got).toMatchObject({ kind: 'part-not-answering', line: 7, errno: 19 })
  })

  it('KeyboardInterrupt after Stop is just "Stopped."', () => {
    expect(parseError(fixture('hand-built/esp32-run-stopped.txt'))).toMatchObject({ kind: 'stopped', friendly: 'Stopped.' })
  })
})

describe('error parser edge cases', () => {
  it('no traceback -> null', () => {
    expect(parseError('hello\r\n12\r\n')).toBeNull()
  })

  it('an unfinished traceback -> null until the error line arrives', () => {
    const full = toCRLF(fixture('tracebacks/name_error.txt'))
    const cut = full.slice(0, full.indexOf('NameError') + 5)
    expect(parseError(cut)).toBeNull()
    expect(parseError(full)).not.toBeNull()
  })

  it('uses the LAST traceback in the output', () => {
    const text = toCRLF(fixture('tracebacks/name_error.txt') + 'more\n' + fixture('tracebacks/syntax_paren.txt'))
    expect(parseError(text)).toMatchObject({ kind: 'syntax', line: 3 })
  })

  it('other OSError numbers are generic', () => {
    const got = parseError('Traceback (most recent call last):\r\n  File "main.py", line 5, in <module>\r\nOSError: [Errno 12] ENOMEM\r\n')!
    expect(got).toMatchObject({ kind: 'other', errno: 12, line: 5, link: 'debug-detective' })
  })

  it('a NameError name containing an apostrophe-free word stops at the quote', () => {
    const got = parseError("Traceback (most recent call last):\n  File \"main.py\", line 1, in <module>\nNameError: name 'x' isn't defined\n")!
    expect(got.name).toBe('x')
  })
})

describe('fixed messages', () => {
  it('match the brief word for word', () => {
    expect(UNPLUGGED_MESSAGE).toBe('Board unplugged. Plug it back in and click Connect.')
    expect(PORT_BUSY_MESSAGE).toBe('Another tab is using the board. Close it, then click Connect.')
    expect(BOOT_BUTTON_MESSAGE).toBe('Hold the BOOT button on the board and try again.')
    expect(unknownChipMessage('ESP32-S2')).toBe('This guide works with ESP32, ESP32-S3, ESP32-C3 and ESP32-C6 boards. This one is a ESP32-S2.')
  })

  it('no em or en dashes in any message', () => {
    const all = [UNPLUGGED_MESSAGE, PORT_BUSY_MESSAGE, BOOT_BUTTON_MESSAGE, unknownChipMessage('X')]
    for (const name of Object.keys(REAL)) all.push(parseError(fixture(`tracebacks/${name}.txt`))!.friendly)
    for (const s of all) expect(s).not.toMatch(new RegExp('[\\u2013\\u2014]'))
  })
})
