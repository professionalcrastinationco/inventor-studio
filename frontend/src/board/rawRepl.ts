/**
 * MicroPython raw REPL over a ByteTransport. Modelled on mpremote's
 * `pyboard.py` (enter_raw_repl / exec_raw / follow / exit_raw_repl).
 *
 * Framing (confirmed against a real MicroPython v1.29 REPL, see
 * testing/unit/fixtures/raw-repl-wasm-v1.29.0.json):
 *   enter:  "\r\x01"            -> "...raw REPL; CTRL-B to exit\r\n>"
 *   exec:   code + "\x04"       -> "OK" + stdout + "\x04" + stderr + "\x04" + ">"
 *   leave:  "\r\x02"            -> banner + ">>> "
 *   reset:  "\x04" in raw mode  -> "soft reboot\r\n" ... "raw REPL; CTRL-B to exit\r\n>"
 *           "\x04" in the normal REPL soft-resets and runs main.py.
 *
 * Plain raw REPL only (no raw-paste mode), with modest chunks and short delays,
 * the same as mpremote's fallback path.
 */

import { BoardUnpluggedError, type ByteTransport } from './transport'

export const CTRL_A = 0x01
export const CTRL_B = 0x02
export const CTRL_C = 0x03
export const CTRL_D = 0x04

export const RAW_REPL_BANNER = 'raw REPL; CTRL-B to exit\r\n'
export const SOFT_REBOOT = 'soft reboot\r\n'
export const FRIENDLY_PROMPT = '>>> '

const enc = new TextEncoder()
const dec = new TextDecoder()

/** A step did not get the reply it waited for in time. */
export class ReplTimeoutError extends Error {
  constructor(
    readonly step: string,
    readonly waitedFor: string,
    readonly received: string,
    readonly timeoutMs: number,
  ) {
    super(`Timed out after ${timeoutMs} ms during "${step}" waiting for ${JSON.stringify(waitedFor)}; got ${JSON.stringify(received.slice(-200))}`)
    this.name = 'ReplTimeoutError'
  }
}

/** The board answered, but not with the expected framing. */
export class ReplProtocolError extends Error {
  constructor(message: string, readonly received: string) {
    super(message)
    this.name = 'ReplProtocolError'
  }
}

/** Python code ran on the board and raised an exception (stderr is the traceback). */
export class RemoteError extends Error {
  constructor(readonly stdout: string, readonly stderr: string) {
    super(stderr.trim().split(/\r?\n/).pop() || 'Error on the board')
    this.name = 'RemoteError'
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length)
  out.set(a, 0)
  out.set(b, a.length)
  return out
}

function indexOfBytes(hay: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer
    return i
  }
  return -1
}

/**
 * Buffers incoming bytes so we can "read until X" with a timeout.
 * Create one per operation (or keep one) and call dispose() when done.
 */
export class StreamReader {
  private buf: Uint8Array = new Uint8Array(0)
  private waiters: Array<() => void> = []
  private closed = false
  private unsubData: () => void
  private unsubClose: () => void
  /** Optional tap that sees every chunk (for streaming output while reading). */
  tap: ((chunk: Uint8Array) => void) | null = null

  constructor(private transport: ByteTransport) {
    this.unsubData = transport.onData((chunk) => {
      this.buf = concat(this.buf, chunk)
      this.tap?.(chunk)
      this.wake()
    })
    this.unsubClose = transport.onClose(() => {
      this.closed = true
      this.wake()
    })
    if (!transport.isOpen) this.closed = true
  }

  private wake() {
    const w = this.waiters
    this.waiters = []
    for (const f of w) f()
  }

  /** Drop everything received so far. */
  discard(): string {
    const s = dec.decode(this.buf)
    this.buf = new Uint8Array(0)
    return s
  }

  /** Bytes currently buffered (not consumed). */
  peek(): Uint8Array {
    return this.buf
  }

  /**
   * Wait until `marker` arrives. Returns the bytes BEFORE the marker and
   * consumes up to and including it.
   */
  async readUntil(marker: string | Uint8Array, timeoutMs: number, step = 'read'): Promise<Uint8Array> {
    const m = typeof marker === 'string' ? enc.encode(marker) : marker
    const deadline = Date.now() + timeoutMs
    for (;;) {
      const i = indexOfBytes(this.buf, m)
      if (i >= 0) {
        const before = this.buf.slice(0, i)
        this.buf = this.buf.slice(i + m.length)
        return before
      }
      if (this.closed) throw new BoardUnpluggedError()
      const left = deadline - Date.now()
      if (left <= 0) throw new ReplTimeoutError(step, dec.decode(m), dec.decode(this.buf), timeoutMs)
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left)
        this.waiters.push(() => {
          clearTimeout(t)
          resolve()
        })
      })
    }
  }

  /** Wait until at least n bytes are buffered, then consume and return them. */
  async readBytes(n: number, timeoutMs: number, step = 'read'): Promise<Uint8Array> {
    const deadline = Date.now() + timeoutMs
    while (this.buf.length < n) {
      if (this.closed) throw new BoardUnpluggedError()
      const left = deadline - Date.now()
      if (left <= 0) throw new ReplTimeoutError(step, `${n} bytes`, dec.decode(this.buf), timeoutMs)
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left)
        this.waiters.push(() => {
          clearTimeout(t)
          resolve()
        })
      })
    }
    const out = this.buf.slice(0, n)
    this.buf = this.buf.slice(n)
    return out
  }

  dispose() {
    this.unsubData()
    this.unsubClose()
    this.closed = true
    this.wake()
  }
}

export interface RawReplTimeouts {
  /** Waiting for the raw REPL banner after Ctrl-A. */
  enter: number
  /** Waiting for "soft reboot" and the banner again after a raw-mode Ctrl-D (boot.py runs). */
  softReset: number
  /** Waiting for "OK" after sending the code and Ctrl-D. */
  ok: number
  /** Default time a command may run before we give up. */
  exec: number
  /** Waiting for ">>> " after Ctrl-B. */
  leave: number
}

export interface RawReplOptions {
  timeouts?: Partial<RawReplTimeouts>
  /** Bytes per write when sending code. mpremote uses 256. */
  chunkSize?: number
  /** Pause between chunks, ms. mpremote uses 10. */
  chunkDelayMs?: number
  /** Pause after each Ctrl-C, ms. */
  interruptDelayMs?: number
}

export const DEFAULT_TIMEOUTS: RawReplTimeouts = {
  enter: 2000,
  softReset: 6000,
  ok: 2000,
  exec: 10000,
  leave: 1500,
}

export interface ExecResult {
  stdout: string
  stderr: string
}

/**
 * Raw REPL session on one transport. Not re-entrant: run one command at a time.
 */
export class RawRepl {
  readonly timeouts: RawReplTimeouts
  readonly chunkSize: number
  readonly chunkDelayMs: number
  readonly interruptDelayMs: number
  private reader: StreamReader
  private inRaw = false

  constructor(readonly transport: ByteTransport, opts: RawReplOptions = {}) {
    this.timeouts = { ...DEFAULT_TIMEOUTS, ...opts.timeouts }
    this.chunkSize = opts.chunkSize ?? 256
    this.chunkDelayMs = opts.chunkDelayMs ?? 10
    this.interruptDelayMs = opts.interruptDelayMs ?? 100
    this.reader = new StreamReader(transport)
  }

  get isRaw(): boolean {
    return this.inRaw
  }

  private async send(bytes: Uint8Array | number[] | string) {
    const b = typeof bytes === 'string' ? enc.encode(bytes) : bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    await this.transport.write(b)
  }

  /** Ctrl-C twice to stop whatever is running, then drop the noise it printed. */
  async interrupt(): Promise<void> {
    await this.send([0x0d, CTRL_C])
    await sleep(this.interruptDelayMs)
    await this.send([CTRL_C])
    await sleep(this.interruptDelayMs)
    this.reader.discard()
  }

  /**
   * Interrupt, then enter the raw REPL.
   * With `softReset: true` (what Upload uses, like mpremote) it also soft-resets
   * while staying in raw mode, so timers and pin interrupts from the old
   * program are gone before we write files. main.py does NOT run on a raw-mode
   * soft reset.
   */
  async enter(opts: { softReset?: boolean } = {}): Promise<void> {
    await this.interrupt()
    try {
      await this.enterOnce(opts.softReset ?? false)
    } catch (err) {
      if (!(err instanceof ReplTimeoutError)) throw err
      // One retry: a program printing a lot, or a board still booting.
      await this.interrupt()
      await this.enterOnce(opts.softReset ?? false)
    }
    this.inRaw = true
  }

  private async enterOnce(softReset: boolean): Promise<void> {
    await this.send([0x0d, CTRL_A])
    if (softReset) {
      await this.reader.readUntil(RAW_REPL_BANNER + '>', this.timeouts.enter, 'enter raw REPL')
      await this.send([CTRL_D])
      await this.reader.readUntil(SOFT_REBOOT, this.timeouts.softReset, 'soft reset in raw REPL')
    }
    await this.reader.readUntil(RAW_REPL_BANNER, softReset ? this.timeouts.softReset : this.timeouts.enter, 'enter raw REPL')
    await this.reader.readUntil('>', this.timeouts.enter, 'raw REPL prompt')
  }

  /**
   * Run Python in the raw REPL. Returns stdout and stderr separately.
   * Does not throw on a Python exception: check `stderr` (or use execOrThrow).
   */
  async exec(code: string | Uint8Array, opts: { timeoutMs?: number; onStdout?: (text: string) => void } = {}): Promise<ExecResult> {
    if (!this.inRaw) throw new ReplProtocolError('Not in raw REPL (call enter() first)', '')
    const bytes = typeof code === 'string' ? enc.encode(code) : code
    for (let i = 0; i < bytes.length; i += this.chunkSize) {
      await this.transport.write(bytes.slice(i, Math.min(i + this.chunkSize, bytes.length)))
      if (this.chunkDelayMs) await sleep(this.chunkDelayMs)
    }
    await this.send([CTRL_D])
    const ok = await this.reader.readBytes(2, this.timeouts.ok, 'wait for OK')
    const okText = dec.decode(ok)
    if (okText !== 'OK') {
      const rest = this.reader.discard()
      throw new ReplProtocolError(`Could not run the command (board said ${JSON.stringify(okText + rest)})`, okText + rest)
    }
    const timeout = opts.timeoutMs ?? this.timeouts.exec
    const EOT = new Uint8Array([CTRL_D])
    let stdoutBytes: Uint8Array
    if (opts.onStdout) {
      // Stream stdout as it arrives: everything buffered before the first \x04.
      const onStdout = opts.onStdout
      const streamDec = new TextDecoder()
      let emitted = 0
      let seenEnd = false
      const emit = () => {
        if (seenEnd) return
        const pending = this.reader.peek()
        const end = pending.indexOf(CTRL_D)
        const upto = end >= 0 ? end : pending.length
        if (upto > emitted) {
          onStdout(streamDec.decode(pending.slice(emitted, upto), { stream: true }))
          emitted = upto
        }
        if (end >= 0) seenEnd = true
      }
      this.reader.tap = emit
      try {
        emit()
        stdoutBytes = await this.reader.readUntil(EOT, timeout, 'run command (stdout)')
      } finally {
        this.reader.tap = null
      }
    } else {
      stdoutBytes = await this.reader.readUntil(EOT, timeout, 'run command (stdout)')
    }
    const stderrBytes = await this.reader.readUntil(EOT, timeout, 'run command (stderr)')
    await this.reader.readUntil('>', this.timeouts.ok, 'raw REPL prompt after command')
    return { stdout: dec.decode(stdoutBytes), stderr: dec.decode(stderrBytes) }
  }

  /** Like exec, but throws RemoteError if Python raised. Returns stdout. */
  async execOrThrow(code: string | Uint8Array, opts: { timeoutMs?: number } = {}): Promise<string> {
    const r = await this.exec(code, opts)
    if (r.stderr.length) throw new RemoteError(r.stdout, r.stderr)
    return r.stdout
  }

  /** Ctrl-B: back to the normal REPL. Waits briefly for ">>> " and swallows the banner. */
  async exit(): Promise<void> {
    await this.send([0x0d, CTRL_B])
    this.inRaw = false
    try {
      await this.reader.readUntil(FRIENDLY_PROMPT, this.timeouts.leave, 'leave raw REPL')
    } catch (err) {
      if (!(err instanceof ReplTimeoutError)) throw err
    }
    this.reader.discard()
  }

  /**
   * Ctrl-D in the normal REPL: soft reset, which runs main.py.
   * Does not wait for anything: the caller streams the output.
   */
  async softResetAndRun(): Promise<void> {
    if (this.inRaw) await this.exit()
    this.reader.discard()
    await this.send([CTRL_D])
  }

  /** Drop buffered input. */
  discardInput(): string {
    return this.reader.discard()
  }

  /** Stop buffering input (call when done with this session). */
  dispose(): void {
    this.reader.dispose()
  }
}
