import { FakeBoard, PortBusyError, setUpBoard, type FlasherDeps, type LoaderLike } from '../board'
import type { BoardBackend, FakeBoardConfig } from './boardBackend'

/**
 * DEV/TEST ONLY. A pretend board for Playwright (no hardware). Loaded only by
 * boardBackend.ts when a dev build finds window.__INVENTOR_FAKE_BOARD__.
 *
 * The fake board is not a Python interpreter. Its "program runner" below only
 * knows a few things, enough for the e2e specs:
 *  - an indented line that does not follow a ":" line -> IndentationError
 *  - print(name) inside "while True" -> prints a number every 150 ms (Show Graph)
 *  - print("text") -> prints the text once
 */

export interface FlashRecord {
  chip: string
  erased: number
  writes: { address: number; size: number }[]
}

export interface FakeControls {
  config: FakeBoardConfig
  /** The board currently "plugged in" (a new one after every unplug). */
  readonly board: FakeBoard | null
  /** Text of a file on the board (main.py etc.). */
  fileText(path: string): string | undefined
  /** Change the chip the NEXT Connect finds (os.uname().machine). */
  setMachine(machine: string): void
  /** Pull the USB cable. */
  unplug(): void
  /** Every Set Up My Board run, in order. */
  flashes: FlashRecord[]
}

const machineForChip = (chipName: string) => {
  const c = chipName.replace(/-/g, '')
  return `Generic ${c} module with ${c}`
}

/** Fake "python": just enough for the specs. */
export function fakeRunMain(code: string, board: FakeBoard): { output: string; running: boolean } {
  const lines = code.split('\n')
  let prevIndent = 0
  let prevOpens = false
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!.replace(/\r$/, '')
    const body = raw.replace(/#.*$/, '').trimEnd()
    if (!body.trim()) continue
    const indent = raw.length - raw.trimStart().length
    if (indent > prevIndent && !prevOpens) {
      return {
        output: `Traceback (most recent call last):\n  File "main.py", line ${i + 1}\nIndentationError: unexpected indent\n`,
        running: false,
      }
    }
    prevIndent = indent
    prevOpens = body.endsWith(':') || /[([{,]$/.test(body)
  }
  let output = ''
  for (const m of code.matchAll(/print\((["'])(.*?)\1\)/g)) output += m[2] + '\n'
  const loops = /while\s+True/.test(code)
  const varPrint = /print\(([A-Za-z_]\w*)\)/.exec(code)
  if (loops && varPrint) {
    let value = 2000
    let t = 0
    const timer = setInterval(() => {
      if (!board.running || board.mode !== 'friendly') {
        clearInterval(timer)
        return
      }
      t++
      value = Math.round(2000 + 1400 * Math.sin(t / 4) + (t % 3) * 40)
      board.print(`${value}\r\n`)
    }, 150)
  }
  return { output, running: loops }
}

export function createFakeBackend(config: FakeBoardConfig): BoardBackend {
  let machine = config.machine ?? 'Generic ESP32 module with ESP32'
  let board: FakeBoard | null = null
  let files: Map<string, Uint8Array> = new Map()

  const controls: FakeControls = {
    config,
    get board() {
      return board
    },
    fileText: (path) => board?.fileText(path) ?? (files.has(path) ? new TextDecoder().decode(files.get(path)) : undefined),
    setMachine: (m) => {
      machine = m
    },
    unplug: () => {
      if (board) {
        files = new Map(board.files)
        board.transport.simulateUnplug()
        board = null
      }
    },
    flashes: [],
  }
  window.__inventorFake = controls

  const deps: FlasherDeps = {
    createTransport: () => ({ disconnect: async () => {} }),
    createLoader: () => {
      const chip = config.setupChip ?? 'ESP32'
      const rec: FlashRecord = { chip, erased: 0, writes: [] }
      const loader: LoaderLike = {
        chip: { CHIP_NAME: chip },
        IS_STUB: true,
        async main() {
          if (config.setupFails) throw new Error('Failed to connect with the device')
          controls.flashes.push(rec)
          return `${chip} (revision v0.1)`
        },
        async eraseFlash() {
          rec.erased++
          await new Promise((r) => setTimeout(r, 150))
        },
        async writeFlash(o) {
          for (const f of o.fileArray) {
            const total = f.data.length
            for (let k = 1; k <= 8; k++) {
              await new Promise((r) => setTimeout(r, 80))
              o.reportProgress?.(0, Math.round((total * k) / 8), total)
            }
            rec.writes.push({ address: f.address, size: total })
          }
          machine = machineForChip(chip)
          files = new Map()
        },
        async after() {},
      }
      return loader
    },
  }

  return {
    kind: 'fake',
    remembered: async () => (board ? [] : [{ fake: true }]),
    pick: async () => ({ fake: true }),
    async open() {
      if (config.portBusy || board?.transport.isOpen) throw new PortBusyError()
      if (board) files = new Map(board.files)
      board = new FakeBoard({ machine, files: Object.fromEntries(files), runMain: fakeRunMain, latencyMs: 1 })
      return board.transport
    },
    setUp: (port, profiles, onProgress) => {
      // The real flasher logic with esptool-js swapped out at its boundary.
      if (board) controls.unplug()
      return setUpBoard({ port: port as SerialPort, profiles, onProgress, deps, baudRates: [460800, 115200] })
    },
  }
}
