/**
 * A tiny byte-stream interface between the board code and a serial port.
 *
 * - `WebSerialTransport` talks to a real board through the Web Serial API.
 * - `FakeTransport` is for tests and demos: it records everything written and
 *   replays scripted responses (or lets a fake board answer).
 *
 * Framework-agnostic: no React in here.
 */

/// <reference types="w3c-web-serial" />

export type CloseReason = 'closed' | 'unplugged'

export interface ByteTransport {
  /** Send bytes to the board. */
  write(data: Uint8Array): Promise<void>
  /** Subscribe to incoming bytes. Returns an unsubscribe function. */
  onData(cb: (chunk: Uint8Array) => void): () => void
  /** Called once when the stream ends ('closed' = we closed it, 'unplugged' = it went away). */
  onClose(cb: (reason: CloseReason) => void): () => void
  /** Close the stream. Safe to call twice. */
  close(): Promise<void>
  readonly isOpen: boolean
}

/** The board went away (USB unplugged, cable wiggle, board reset on native USB). */
export class BoardUnpluggedError extends Error {
  constructor(message = 'Board unplugged') {
    super(message)
    this.name = 'BoardUnpluggedError'
  }
}

/** Opening the port failed because something else has it open. */
export class PortBusyError extends Error {
  constructor(message = 'Port busy', readonly cause?: unknown) {
    super(message)
    this.name = 'PortBusyError'
  }
}

/** The user closed Chrome's "Pick a device" list without choosing a port. */
export class NoPortChosenError extends Error {
  constructor(message = 'No port chosen') {
    super(message)
    this.name = 'NoPortChosenError'
  }
}

/** Web Serial is missing (not Chrome or Edge on a computer). */
export class NoWebSerialError extends Error {
  constructor(message = 'Web Serial is not available') {
    super(message)
    this.name = 'NoWebSerialError'
  }
}

/** Is Web Serial available in this browser? */
export function hasWebSerial(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator && !!navigator.serial
}

function getSerial(serial?: Serial): Serial {
  const s = serial ?? (hasWebSerial() ? navigator.serial : undefined)
  if (!s) throw new NoWebSerialError()
  return s
}

/**
 * Map an error from `port.open()` to a typed error.
 * Chrome throws `InvalidStateError` if this page already has the port open, and
 * `NetworkError` ("Failed to open serial port.") if another tab or program has it.
 */
export function mapOpenError(err: unknown): Error {
  const name = (err as { name?: string } | null)?.name
  if (name === 'InvalidStateError' || name === 'NetworkError') {
    return new PortBusyError(String((err as Error).message ?? err), err)
  }
  return err instanceof Error ? err : new Error(String(err))
}

/** Is this one of our "port is busy" errors (or a raw DOMException that means it)? */
export function isPortBusyError(err: unknown): boolean {
  return err instanceof PortBusyError || mapOpenError(err) instanceof PortBusyError
}

/** Ports this site was allowed to use before (most recently granted last). */
export async function getRememberedPorts(serial?: Serial): Promise<SerialPort[]> {
  return getSerial(serial).getPorts()
}

/**
 * Show Chrome's port picker. Throws NoPortChosenError if the user cancels.
 * The picker needs a user gesture (call it from a click handler).
 */
export async function requestPort(serial?: Serial, options?: SerialPortRequestOptions): Promise<SerialPort> {
  try {
    return await getSerial(serial).requestPort(options)
  } catch (err) {
    if ((err as { name?: string } | null)?.name === 'NotFoundError') throw new NoPortChosenError()
    throw err
  }
}

export interface WebSerialOpenOptions {
  baudRate?: number
  /**
   * If set, call `port.setSignals()` with these values right after opening.
   * Left unset by default: whether DTR/RTS reset the board on open must be
   * checked on real hardware (see HARDWARE_TEST.md).
   */
  signals?: SerialOutputSignals
  /** Defaults to `navigator.serial`; used to listen for the `disconnect` event. */
  serial?: Serial
}

/** Web Serial implementation of ByteTransport. Create it with `WebSerialTransport.open(port)`. */
export class WebSerialTransport implements ByteTransport {
  private dataListeners = new Set<(chunk: Uint8Array) => void>()
  private closeListeners = new Set<(reason: CloseReason) => void>()
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private open_ = true
  private closing = false
  private readLoopDone: Promise<void> = Promise.resolve()
  private removeDisconnectListener: () => void = () => {}

  private constructor(readonly port: SerialPort) {}

  /** Open the port (115200 baud by default) and start reading. Throws PortBusyError if busy. */
  static async open(port: SerialPort, options: WebSerialOpenOptions = {}): Promise<WebSerialTransport> {
    try {
      await port.open({ baudRate: options.baudRate ?? 115200 })
    } catch (err) {
      throw mapOpenError(err)
    }
    const t = new WebSerialTransport(port)
    if (options.signals) {
      try {
        await port.setSignals(options.signals)
      } catch {
        // Some adapters do not support it; not fatal.
      }
    }
    const serial = options.serial ?? (hasWebSerial() ? navigator.serial : undefined)
    if (serial) {
      const onDisconnect = (ev: Event) => {
        if (ev.target === port || (ev as unknown as { port?: SerialPort }).port === port) {
          void t.finish('unplugged')
        }
      }
      serial.addEventListener('disconnect', onDisconnect)
      t.removeDisconnectListener = () => serial.removeEventListener('disconnect', onDisconnect)
    }
    // The port also fires 'disconnect' on itself in current Chrome.
    const onPortDisconnect = () => void t.finish('unplugged')
    port.addEventListener?.('disconnect', onPortDisconnect)
    const prev = t.removeDisconnectListener
    t.removeDisconnectListener = () => {
      prev()
      port.removeEventListener?.('disconnect', onPortDisconnect)
    }
    t.readLoopDone = t.readLoop()
    return t
  }

  get isOpen(): boolean {
    return this.open_
  }

  private async readLoop(): Promise<void> {
    while (this.open_ && this.port.readable) {
      const reader = this.port.readable.getReader()
      this.reader = reader
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          if (value && value.length) for (const cb of [...this.dataListeners]) cb(value)
        }
      } catch {
        // A read error (framing, buffer overrun, device lost) ends this reader.
        // A lost device makes port.readable null, which ends the outer loop.
      } finally {
        try {
          reader.releaseLock()
        } catch {
          /* ignore */
        }
        this.reader = null
      }
      if (this.closing) break
    }
    if (!this.closing) void this.finish('unplugged')
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.open_ || !this.port.writable) throw new BoardUnpluggedError()
    const writer = this.port.writable.getWriter()
    try {
      await writer.write(data)
    } catch (err) {
      void this.finish('unplugged')
      throw new BoardUnpluggedError(String((err as Error)?.message ?? err))
    } finally {
      try {
        writer.releaseLock()
      } catch {
        /* ignore */
      }
    }
  }

  onData(cb: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(cb)
    return () => this.dataListeners.delete(cb)
  }

  onClose(cb: (reason: CloseReason) => void): () => void {
    this.closeListeners.add(cb)
    return () => this.closeListeners.delete(cb)
  }

  async close(): Promise<void> {
    await this.finish('closed')
  }

  private async finish(reason: CloseReason): Promise<void> {
    if (!this.open_) return
    this.open_ = false
    this.closing = true
    this.removeDisconnectListener()
    try {
      await this.reader?.cancel()
    } catch {
      /* ignore */
    }
    await this.readLoopDone.catch(() => {})
    try {
      await this.port.close()
    } catch {
      /* already closed or gone */
    }
    for (const cb of [...this.closeListeners]) cb(reason)
    this.closeListeners.clear()
    this.dataListeners.clear()
  }
}

// ---------------------------------------------------------------------------
// FakeTransport
// ---------------------------------------------------------------------------

export interface ScriptStep {
  /** Wait until the bytes written since the previous step contain this. */
  expect?: string | Uint8Array | RegExp
  /** Then send this back (latin1 for strings is NOT used: strings are UTF-8). */
  reply?: string | Uint8Array
  /** Delay before the reply, in ms. */
  delayMs?: number
}

export type Responder = (written: Uint8Array, fake: FakeTransport) => void

const enc = new TextEncoder()
const dec = new TextDecoder()

export function toBytes(s: string | Uint8Array): Uint8Array {
  return typeof s === 'string' ? enc.encode(s) : s
}

/**
 * Test transport. Either give it a script (expect X, reply Y, in order) or a
 * responder function that sees every write. `push()` sends bytes to listeners
 * as if the board printed them.
 */
export class FakeTransport implements ByteTransport {
  readonly writes: Uint8Array[] = []
  private dataListeners = new Set<(chunk: Uint8Array) => void>()
  private closeListeners = new Set<(reason: CloseReason) => void>()
  private open_ = true
  private script: ScriptStep[]
  private pendingWritten = ''
  responder: Responder | null

  constructor(scriptOrResponder: ScriptStep[] | Responder = []) {
    if (typeof scriptOrResponder === 'function') {
      this.script = []
      this.responder = scriptOrResponder
    } else {
      this.script = [...scriptOrResponder]
      this.responder = null
    }
    queueMicrotask(() => this.runScript())
  }

  get isOpen(): boolean {
    return this.open_
  }

  /** Everything written so far, decoded as UTF-8 (control characters included). */
  writtenText(): string {
    return this.writes.map((w) => dec.decode(w)).join('')
  }

  /** Total bytes written. */
  writtenBytes(): Uint8Array {
    const total = this.writes.reduce((n, w) => n + w.length, 0)
    const out = new Uint8Array(total)
    let i = 0
    for (const w of this.writes) {
      out.set(w, i)
      i += w.length
    }
    return out
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.open_) throw new BoardUnpluggedError()
    const copy = new Uint8Array(data)
    this.writes.push(copy)
    this.pendingWritten += dec.decode(copy)
    this.responder?.(copy, this)
    this.runScript()
  }

  /** Emit bytes as if the board sent them. */
  push(data: string | Uint8Array): void {
    if (!this.open_) return
    const bytes = toBytes(data)
    for (const cb of [...this.dataListeners]) cb(bytes)
  }

  /** Emit bytes after a delay. */
  pushLater(data: string | Uint8Array, delayMs: number): void {
    setTimeout(() => this.push(data), delayMs)
  }

  /** Add more script steps. */
  addSteps(...steps: ScriptStep[]): void {
    this.script.push(...steps)
    this.runScript()
  }

  /** Steps not yet matched (useful to assert a script fully ran). */
  get remainingSteps(): number {
    return this.script.length
  }

  private runScript(): void {
    while (this.script.length) {
      const step = this.script[0]!
      if (step.expect !== undefined) {
        const idx = matchIndex(this.pendingWritten, step.expect)
        if (idx < 0) return
        this.pendingWritten = this.pendingWritten.slice(idx)
      }
      this.script.shift()
      if (step.reply !== undefined) {
        if (step.delayMs) this.pushLater(step.reply, step.delayMs)
        else this.push(step.reply)
      }
    }
  }

  onData(cb: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(cb)
    return () => this.dataListeners.delete(cb)
  }

  onClose(cb: (reason: CloseReason) => void): () => void {
    this.closeListeners.add(cb)
    return () => this.closeListeners.delete(cb)
  }

  async close(): Promise<void> {
    this.end('closed')
  }

  /** Pretend the USB cable was pulled. */
  simulateUnplug(): void {
    this.end('unplugged')
  }

  private end(reason: CloseReason): void {
    if (!this.open_) return
    this.open_ = false
    for (const cb of [...this.closeListeners]) cb(reason)
    this.closeListeners.clear()
    this.dataListeners.clear()
  }
}

/** Returns the index just past the match, or -1. */
function matchIndex(haystack: string, needle: string | Uint8Array | RegExp): number {
  if (needle instanceof RegExp) {
    const m = needle.exec(haystack)
    return m ? m.index + m[0].length : -1
  }
  const n = typeof needle === 'string' ? needle : dec.decode(needle)
  const i = haystack.indexOf(n)
  return i < 0 ? -1 : i + n.length
}
