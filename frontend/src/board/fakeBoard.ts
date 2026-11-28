/**
 * A pretend MicroPython board on top of FakeTransport, for unit tests and for
 * UI demos/e2e without hardware. It speaks the real REPL framing (normal REPL,
 * raw REPL, soft reset) and understands ONLY the few Python commands that
 * files.ts, helpers.ts and uploader.ts send. It is not a Python interpreter.
 *
 * Framing strings are copied from real MicroPython v1.29 output (see
 * testing/unit/fixtures). The ESP32 banner and "MPY: soft reboot" line are
 * the ESP32 port's wording (hand-built, check on hardware).
 */

import { FakeTransport } from './transport'

const dec = new TextDecoder()

export interface FakeBoardOptions {
  /** os.uname().machine, e.g. "Generic ESP32S3 module with ESP32S3". */
  machine?: string
  /** Files already on the board. */
  files?: Record<string, string | Uint8Array>
  /**
   * What main.py prints when it runs after a soft reset. Return `running: true`
   * to pretend it loops forever (Ctrl-C then prints a KeyboardInterrupt traceback).
   * Default: nothing printed, running if the code has "while True".
   */
  runMain?: (mainPy: string, board: FakeBoard) => { output: string; running: boolean }
  /** Delay before each reply, ms (0 = same tick). */
  latencyMs?: number
}

export const FAKE_BANNER = (machine: string) =>
  `MicroPython v1.29.0 on 2026-08-24; ${machine}\r\nType "help()" for more information.\r\n>>> `

export class FakeBoard {
  readonly transport: FakeTransport
  readonly files = new Map<string, Uint8Array>()
  readonly dirs = new Set<string>([''])
  machine: string
  mode: 'friendly' | 'raw' = 'friendly'
  running = false
  /** Every raw-REPL command the board received, in order. */
  readonly commands: string[] = []
  /** Number of soft resets (raw and normal). */
  softResets = 0
  private rawBuf: number[] = []
  private openFile: { path: string; chunks: Uint8Array[] } | null = null
  private opts: FakeBoardOptions

  constructor(opts: FakeBoardOptions = {}) {
    this.opts = opts
    this.machine = opts.machine ?? 'Generic ESP32 module with ESP32'
    for (const [k, v] of Object.entries(opts.files ?? {})) {
      this.files.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : v)
      const parts = k.split('/')
      for (let i = 1; i < parts.length; i++) this.dirs.add(parts.slice(0, i).join('/'))
    }
    this.transport = new FakeTransport((bytes) => {
      for (const b of bytes) this.onByte(b)
    })
  }

  fileText(path: string): string | undefined {
    const f = this.files.get(path)
    return f ? dec.decode(f) : undefined
  }

  private out(s: string) {
    const ms = this.opts.latencyMs ?? 0
    if (ms) this.transport.pushLater(s, ms)
    else queueMicrotask(() => this.transport.push(s))
  }

  /** Make the "program" print something (as if main.py printed it). */
  print(text: string) {
    this.out(text)
  }

  private onByte(b: number) {
    if (this.mode === 'friendly') {
      if (b === 0x03) {
        if (this.running) {
          this.running = false
          this.out('Traceback (most recent call last):\r\n  File "main.py", line 4, in <module>\r\nKeyboardInterrupt: \r\n' + FAKE_BANNER(this.machine))
        } else this.out('\r\n>>> ')
      } else if (b === 0x01) {
        this.mode = 'raw'
        this.rawBuf = []
        this.out('\r\nraw REPL; CTRL-B to exit\r\n>')
      } else if (b === 0x04) {
        this.softResets++
        this.out('MPY: soft reboot\r\n')
        const main = this.fileText('main.py')
        if (main !== undefined) {
          const r = this.opts.runMain?.(main, this) ?? { output: '', running: /while\s+True/.test(main) }
          this.running = r.running
          this.out(r.output.replace(/\r?\n/g, '\r\n'))
          if (!r.running) this.out(FAKE_BANNER(this.machine))
        } else this.out(FAKE_BANNER(this.machine))
      }
      // Other characters would be echoed by the real REPL; ignored here.
      return
    }
    // raw mode
    if (b === 0x02) {
      this.mode = 'friendly'
      this.out('\r\n' + FAKE_BANNER(this.machine))
    } else if (b === 0x01) {
      this.rawBuf = []
      this.out('\r\nraw REPL; CTRL-B to exit\r\n>')
    } else if (b === 0x03) {
      this.rawBuf = []
    } else if (b === 0x04) {
      if (this.rawBuf.length === 0) {
        this.softResets++
        this.running = false
        this.openFile = null
        this.out('OK\r\nMPY: soft reboot\r\nraw REPL; CTRL-B to exit\r\n>')
        return
      }
      const code = dec.decode(new Uint8Array(this.rawBuf))
      this.rawBuf = []
      this.commands.push(code)
      const { stdout, stderr } = this.exec(code)
      this.out('OK' + stdout + '\x04' + stderr + '\x04>')
    } else {
      this.rawBuf.push(b)
    }
  }

  private oserror(errno: number, name: string) {
    return { stdout: '', stderr: `Traceback (most recent call last):\r\n  File "<stdin>", line 3, in <module>\r\nOSError: [Errno ${errno}] ${name}\r\n` }
  }

  /** The tiny "interpreter": only our own commands. */
  private exec(code: string): { stdout: string; stderr: string } {
    let m: RegExpExecArray | null
    if (/print\(os\.uname\(\)\.machine\)/.test(code)) return { stdout: this.machine + '\r\n', stderr: '' }
    if ((m = /_f=open\(("(?:[^"\\]|\\.)*"),'wb'\)/.exec(code))) {
      const path = JSON.parse(m[1]!) as string
      const dir = path.split('/').slice(0, -1).join('/')
      if (!this.dirs.has(dir)) return this.oserror(2, 'ENOENT')
      this.openFile = { path, chunks: [] }
      return { stdout: '', stderr: '' }
    }
    if ((m = /^_w\(_a\('([A-Za-z0-9+/=]*)'\)\)$/.exec(code))) {
      if (!this.openFile) return { stdout: '', stderr: "Traceback (most recent call last):\r\n  File \"<stdin>\", line 1, in <module>\r\nNameError: name '_w' isn't defined\r\n" }
      const bin = atob(m[1]!)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      this.openFile.chunks.push(bytes)
      return { stdout: '', stderr: '' }
    }
    if (/^_f\.close\(\)/.test(code)) {
      if (this.openFile) {
        const total = this.openFile.chunks.reduce((n, c) => n + c.length, 0)
        const all = new Uint8Array(total)
        let i = 0
        for (const c of this.openFile.chunks) {
          all.set(c, i)
          i += c.length
        }
        this.files.set(this.openFile.path, all)
        this.openFile = null
      }
      return { stdout: '', stderr: '' }
    }
    if (/^try:\n _f\.close\(\)/.test(code)) {
      this.openFile = null
      return { stdout: '', stderr: '' }
    }
    if (/os\.mkdir\(/.test(code)) {
      for (const mm of code.matchAll(/os\.mkdir\(("(?:[^"\\]|\\.)*")\)/g)) this.dirs.add(JSON.parse(mm[1]!) as string)
      return { stdout: '', stderr: '' }
    }
    if ((m = /os\.listdir\(("(?:[^"\\]|\\.)*")\)/.exec(code))) {
      const dir = JSON.parse(m[1]!) as string
      if (!this.dirs.has(dir)) return this.oserror(2, 'ENOENT')
      const names = new Set<string>()
      const prefix = dir ? dir + '/' : ''
      for (const p of [...this.files.keys(), ...this.dirs]) {
        if (p && p.startsWith(prefix)) names.add(p.slice(prefix.length).split('/')[0]!)
      }
      names.delete('')
      return { stdout: [...names].map((n) => n + '\r\n').join(''), stderr: '' }
    }
    if ((m = /for _p in \[(.*)\]:/.exec(code))) {
      const paths = JSON.parse('[' + m[1]! + ']') as string[]
      return { stdout: paths.map((p) => `${this.files.get(p)?.length ?? -1}\r\n`).join(''), stderr: '' }
    }
    if ((m = /with open\(("(?:[^"\\]|\\.)*"),'rb'\)/.exec(code))) {
      const f = this.files.get(JSON.parse(m[1]!) as string)
      if (!f) return this.oserror(2, 'ENOENT')
      let s = ''
      for (let i = 0; i < f.length; i += 192) {
        let bin = ''
        for (const b of f.slice(i, i + 192)) bin += String.fromCharCode(b)
        s += btoa(bin) + '\r\n'
      }
      return { stdout: s, stderr: '' }
    }
    return { stdout: '', stderr: '' }
  }
}
