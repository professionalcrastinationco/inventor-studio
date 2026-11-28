/**
 * The board session behind Connect, Upload and Stop.
 *
 *   const session = await BoardSession.connect(port, { onOutput, onError, onUnplugged })
 *   const { profile } = await session.detectChip(profiles)
 *   await session.upload(code, project.helpers)   // then output streams to onOutput
 *   await session.stop()                          // onOutput gets "Stopped."
 */

import { parseError, PORT_BUSY_MESSAGE, STOPPED_MESSAGE, UNPLUGGED_MESSAGE, type FriendlyError } from './errors'
import { writeFile } from './files'
import { ensureHelpers, fetchHelperFromSite, type EnsureHelpersResult, type HelperFetcher } from './helpers'
import { matchUnameMachine, type BoardProfileLike } from './chips'
import { CTRL_C, RawRepl, ReplProtocolError, ReplTimeoutError, type RawReplOptions } from './rawRepl'
import { BoardUnpluggedError, PortBusyError, WebSerialTransport, type ByteTransport, type WebSerialOpenOptions } from './transport'

export type BoardStatus = 'connected' | 'working' | 'uploading' | 'running' | 'unplugged' | 'closed'

export interface BoardSessionOptions {
  /** Everything the board prints while the program runs (raw text, \r\n line ends). */
  onOutput?: (text: string) => void
  /** A traceback appeared in the output (once per traceback). */
  onError?: (err: FriendlyError) => void
  onStatus?: (status: BoardStatus) => void
  /** The board went away. Show UNPLUGGED_MESSAGE and a grey chip. */
  onUnplugged?: () => void
  /** Loads helper files; default fetches `helpers/<path>` relative to the page. */
  fetchHelper?: HelperFetcher
  /** On "ImportError: no module named 'ssd1306'" (a helper we bundle), copy it and upload again once. Default true. */
  autoRetryHelpers?: boolean
  repl?: RawReplOptions
}

export interface UploadOptions {
  /** main.py bytes written so far. */
  onProgress?: (written: number, total: number) => void
  /** Helper file being copied. */
  onHelperFile?: (path: string) => void
  /** Copy these helpers even if the board has them. */
  forceHelpers?: readonly string[]
}

export interface UploadResult {
  helpers: EnsureHelpersResult
}

export interface DetectResult<T> {
  profile: T | null
  /** The raw os.uname().machine string, e.g. "Generic ESP32 module with ESP32". */
  machine: string
}

/** Another board operation is still running. */
export class BoardBusyError extends Error {
  constructor() {
    super('The board is busy')
    this.name = 'BoardBusyError'
  }
}

/** Kid-friendly text for an error thrown by connect/upload/stop, or null for "show the raw error". */
export function explainBoardError(err: unknown): string | null {
  if (err instanceof BoardUnpluggedError) return UNPLUGGED_MESSAGE
  if (err instanceof PortBusyError) return PORT_BUSY_MESSAGE
  if (err instanceof ReplTimeoutError || err instanceof ReplProtocolError) {
    return "The board isn't answering. Unplug it, plug it back in, then click Connect."
  }
  return null
}

const MAX_RUN_TEXT = 20000
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

type Mode = 'quiet' | 'stream' | 'stopping'

export class BoardSession {
  readonly repl: RawRepl
  private mode: Mode = 'quiet'
  private busy = false
  private runText = ''
  private lastErrorRaw: string | null = null
  private lastUpload: { code: string; helpers: readonly string[] } | null = null
  private retriedHelpers = new Set<string>()
  private stopSeenPrompt: (() => void) | null = null
  private lastStopData = 0
  private status_: BoardStatus = 'connected'
  private dec = new TextDecoder()
  private unsub: Array<() => void> = []

  constructor(readonly transport: ByteTransport, private opts: BoardSessionOptions = {}) {
    this.repl = new RawRepl(transport, opts.repl)
    this.unsub.push(transport.onData((chunk) => this.onData(chunk)))
    this.unsub.push(
      transport.onClose((reason) => {
        if (reason === 'unplugged') {
          this.setStatus('unplugged')
          this.opts.onUnplugged?.()
        } else this.setStatus('closed')
      }),
    )
  }

  /** Open a Web Serial port at 115200 and start a session. Throws PortBusyError when another tab has it. */
  static async connect(port: SerialPort, opts: BoardSessionOptions = {}, openOpts: WebSerialOpenOptions = {}): Promise<BoardSession> {
    const t = await WebSerialTransport.open(port, { baudRate: 115200, ...openOpts })
    return new BoardSession(t, opts)
  }

  get status(): BoardStatus {
    return this.status_
  }

  get isBusy(): boolean {
    return this.busy
  }

  private setStatus(s: BoardStatus) {
    if (this.status_ === 'unplugged' || this.status_ === 'closed') return
    this.status_ = s
    this.opts.onStatus?.(s)
  }

  private onData(chunk: Uint8Array) {
    if (this.mode === 'quiet') return
    const text = this.dec.decode(chunk, { stream: true })
    if (this.mode === 'stopping') {
      // Swallow the KeyboardInterrupt traceback; wait for the prompt.
      this.runText += text
      this.lastStopData = Date.now()
      if (this.runText.includes('>>> ')) this.stopSeenPrompt?.()
      this.repl.discardInput()
      return
    }
    this.repl.discardInput()
    this.opts.onOutput?.(text)
    this.runText = (this.runText + text).slice(-MAX_RUN_TEXT)
    if (this.runText.includes('Traceback')) {
      const err = parseError(this.runText)
      if (err && err.raw !== this.lastErrorRaw) {
        this.lastErrorRaw = err.raw
        this.handleError(err)
      }
    }
  }

  private handleError(err: FriendlyError) {
    const auto = this.opts.autoRetryHelpers ?? true
    if (auto && err.kind === 'import' && err.helper && this.lastUpload && !this.retriedHelpers.has(err.helper)) {
      const helper = err.helper
      this.retriedHelpers.add(helper)
      const { code, helpers } = this.lastUpload
      // Copy the helper and run again. Report the error only if that fails.
      let tries = 0
      const go = () => {
        if (this.busy && tries++ < 100) {
          setTimeout(go, 20)
          return
        }
        this.upload(code, helpers, { forceHelpers: [helper] }, true).catch(() => this.opts.onError?.(err))
      }
      setTimeout(go, 0)
      return
    }
    this.opts.onError?.(err)
  }

  private async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    if (this.busy) throw new BoardBusyError()
    if (!this.transport.isOpen) throw new BoardUnpluggedError()
    this.busy = true
    try {
      return await fn()
    } catch (err) {
      // Do not leave the chip saying "uploading" after a failure.
      if (this.transport.isOpen) {
        this.mode = 'stream'
        this.setStatus('connected')
      }
      throw err
    } finally {
      this.busy = false
    }
  }

  /**
   * Ask MicroPython which chip this is (`os.uname().machine`) and match it to a
   * profile (S3/C3/C6 before plain ESP32). Interrupts a running program and
   * leaves the board at the normal REPL; pass restartProgram to run main.py again.
   */
  async detectChip<T extends BoardProfileLike>(profiles: readonly T[], opts: { restartProgram?: boolean } = {}): Promise<DetectResult<T>> {
    return this.exclusive(async () => {
      this.mode = 'quiet'
      this.setStatus('working')
      await this.repl.enter()
      const out = await this.repl.execOrThrow('import os\nprint(os.uname().machine)')
      await this.repl.exit()
      const machine = out.replace(/\r?\n$/, '').trim()
      if (opts.restartProgram) await this.runMain()
      else this.setStatus('connected')
      return { profile: matchUnameMachine(machine, profiles), machine }
    })
  }

  /**
   * Upload: Ctrl-C twice, raw REPL (with a raw-mode soft reset so old pin
   * interrupts stop), write `code` to main.py byte for byte, copy missing
   * helpers, leave raw REPL, soft-reset so main.py runs, then stream output.
   * Resolves when main.py has been started (show "Uploaded!").
   */
  async upload(code: string, helpers: readonly string[] = [], opts: UploadOptions = {}, isRetry = false): Promise<UploadResult> {
    return this.exclusive(async () => {
      if (!isRetry) this.retriedHelpers.clear()
      this.lastUpload = { code, helpers }
      this.mode = 'quiet'
      this.setStatus('uploading')
      await this.repl.enter({ softReset: true })
      await writeFile(this.repl, 'main.py', code, { onProgress: opts.onProgress })
      const helperResult = await ensureHelpers(this.repl, code, helpers, this.opts.fetchHelper ?? fetchHelperFromSite, {
        force: opts.forceHelpers,
        onFile: opts.onHelperFile,
      })
      await this.repl.exit()
      await this.runMain()
      return { helpers: helperResult }
    })
  }

  private async runMain() {
    this.runText = ''
    this.lastErrorRaw = null
    this.repl.discardInput()
    this.mode = 'stream'
    this.setStatus('running')
    await this.repl.softResetAndRun()
  }

  /**
   * Stop: Ctrl-C (twice, 50 ms apart). The traceback is hidden; onOutput gets "Stopped.".
   * Holds the same lock as Upload, so an Upload started while Stop waits gets BoardBusyError.
   */
  stop(): Promise<void> {
    return this.exclusive(() => this.stopLocked())
  }

  private async stopLocked(): Promise<void> {
    this.mode = 'stopping'
    this.runText = ''
    const prompt = new Promise<void>((resolve) => {
      this.stopSeenPrompt = resolve
      setTimeout(resolve, 1000)
    })
    await this.transport.write(new Uint8Array([CTRL_C]))
    await sleep(50)
    await this.transport.write(new Uint8Array([CTRL_C]))
    await prompt
    this.stopSeenPrompt = null
    // The second Ctrl-C prints another "\r\n>>> " a moment later on real serial:
    // wait for 100 ms of quiet (at most 600 ms) so it is swallowed too.
    const quietUntil = Date.now() + 600
    while (Date.now() - this.lastStopData < 100 && Date.now() < quietUntil) await sleep(20)
    this.repl.discardInput()
    this.runText = ''
    // Keep showing anything printed later (e.g. a pin interrupt still set up).
    this.mode = 'stream'
    this.setStatus('connected')
    this.opts.onOutput?.(STOPPED_MESSAGE + '\r\n')
  }

  /** Close the port. */
  async close(): Promise<void> {
    for (const u of this.unsub) u()
    this.repl.dispose()
    await this.transport.close()
    this.status_ = 'closed'
  }
}
