import { describe, expect, it, vi } from 'vitest'
import { FakeBoard } from '../../frontend/src/board/fakeBoard'
import { BoardSession, explainBoardError } from '../../frontend/src/board/uploader'
import { BoardUnpluggedError, PortBusyError } from '../../frontend/src/board/transport'
import type { FriendlyError } from '../../frontend/src/board/errors'
import { profiles, repoFile } from './support'

const fast = { interruptDelayMs: 1, chunkDelayMs: 0 }
const helperBytes = (p: string) => new Uint8Array(repoFile(`frontend/public/helpers/${p}`))
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))

function setup(board: FakeBoard) {
  const output: string[] = []
  const errors: FriendlyError[] = []
  const statuses: string[] = []
  const onUnplugged = vi.fn()
  const fetchHelper = vi.fn(async (p: string) => helperBytes(p))
  const session = new BoardSession(board.transport, {
    repl: fast,
    fetchHelper,
    onOutput: (t) => output.push(t),
    onError: (e) => errors.push(e),
    onStatus: (s) => statuses.push(s),
    onUnplugged,
  })
  return { session, output, errors, statuses, onUnplugged, fetchHelper, text: () => output.join('') }
}

describe('Upload', () => {
  it('runs the steps in order and streams the program output', async () => {
    const board = new FakeBoard({ runMain: () => ({ output: 'Hello!\n', running: true }) })
    const { session, text, statuses } = setup(board)
    const code = 'from ir_rx.nec import NEC_8\nprint("Hello!")\nwhile True:\n    pass'
    const r = await session.upload(code, [])
    await tick()

    const w = board.transport.writtenText()
    const order = [
      w.indexOf('\r\x03'), // Ctrl-C
      w.indexOf('\r\x01'), // raw REPL
      w.indexOf('\x01\x04'), // raw-mode soft reset (clears old pin interrupts)
      w.indexOf('open("main.py"'), // main.py
      w.indexOf('os.listdir("ir_rx")'), // check helpers
      w.indexOf('open("ir_rx/__init__.py"'), // copy missing helpers
      w.lastIndexOf('\r\x02'), // leave raw REPL
      w.length - 1, // final Ctrl-D: soft reset, main.py runs
    ]
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(w.at(-1)).toBe('\x04')

    expect(board.fileText('main.py')).toBe(code)
    expect(r.helpers.copied).toEqual(['ir_rx/__init__.py', 'ir_rx/nec.py'])
    expect(text()).toContain('Hello!\r\n')
    expect(text()).toContain('MPY: soft reboot') // raw; OutputBuffer hides it
    expect(text()).not.toContain('raw REPL') // upload chatter is not shown
    expect(statuses).toContain('uploading')
    expect(statuses.at(-1)).toBe('running')
    expect(board.softResets).toBe(2) // one in raw mode, one to run main.py
  })

  it('second upload does not copy helpers again', async () => {
    const board = new FakeBoard()
    const { session } = setup(board)
    await session.upload('import ssd1306\n', ['ssd1306'])
    const r = await session.upload('import ssd1306\nprint(2)\n', ['ssd1306'])
    expect(r.helpers.copied).toEqual([])
    expect(r.helpers.alreadyThere).toEqual(['ssd1306.py'])
  })

  it('reports a traceback once, with the kid-friendly text', async () => {
    const board = new FakeBoard({
      runMain: () => ({ output: 'start\nTraceback (most recent call last):\n  File "main.py", line 3, in <module>\nNameError: name \'Led\' isn\'t defined\n', running: false }),
    })
    const { session, errors } = setup(board)
    await session.upload('led = 1\nprint("start")\nLed.on()\n')
    await tick()
    expect(errors.length).toBe(1)
    expect(errors[0]).toMatchObject({ kind: 'name', line: 3, name: 'Led' })
  })

  it('ImportError for a known helper: copies it and uploads again automatically', async () => {
    let runs = 0
    const board = new FakeBoard({
      runMain: () => {
        runs++
        if (runs === 1) return { output: "Traceback (most recent call last):\n  File \"main.py\", line 1, in <module>\nImportError: no module named 'ssd1306'\n", running: false }
        return { output: 'screen on\n', running: true }
      },
    })
    const { session, errors, text, fetchHelper } = setup(board)
    // Hidden import, so the scan cannot see it.
    await session.upload('oled = __import__("ssd1306")\n')
    await tick(100)
    expect(runs).toBe(2)
    expect(errors).toEqual([])
    expect(fetchHelper).toHaveBeenCalledWith('ssd1306.py')
    expect(board.files.has('ssd1306.py')).toBe(true)
    expect(text()).toContain('screen on')
  })

  it('refuses a second operation while one runs', async () => {
    const board = new FakeBoard({ latencyMs: 5 })
    const { session } = setup(board)
    const a = session.upload('print(1)\n')
    await expect(session.upload('print(2)\n')).rejects.toThrow('busy')
    await a
  })
})

describe('Stop', () => {
  it('sends Ctrl-C, hides the KeyboardInterrupt traceback, prints "Stopped."', async () => {
    const board = new FakeBoard({ runMain: () => ({ output: '1\n2\n', running: true }) })
    const { session, text, errors } = setup(board)
    await session.upload('while True:\n    print(1)\n')
    await tick()
    const before = board.transport.writtenText().length
    await session.stop()
    expect(board.transport.writtenText().slice(before)).toBe('\x03\x03')
    expect(text()).not.toContain('KeyboardInterrupt')
    expect(text().endsWith('Stopped.\r\n')).toBe(true)
    expect(errors).toEqual([])
    expect(board.running).toBe(false)
  })
})

describe('Stop with a slow board', () => {
  it('swallows the late "\\r\\n>>> " from the second Ctrl-C', async () => {
    const board = new FakeBoard({ latencyMs: 30, runMain: () => ({ output: 'tick\n', running: true }) })
    const { session, text } = setup(board)
    await session.upload('while True:\n    print("tick")\n')
    await tick(80)
    await session.stop()
    await tick(80)
    expect(text().endsWith('Stopped.\r\n')).toBe(true)
  })

  it('Upload while Stop is still waiting is refused (busy), then works after Stop', async () => {
    const board = new FakeBoard({ latencyMs: 30, runMain: () => ({ output: 'tick\n', running: true }) })
    const { session, text } = setup(board)
    await session.upload('while True:\n    print("tick")\n')
    await tick(80)
    const stop = session.stop()
    await tick(60) // Stop is waiting for the prompt
    expect(session.isBusy).toBe(true)
    await expect(session.upload('print("new")\n')).rejects.toThrow('busy')
    await stop
    expect(text().endsWith('Stopped.\r\n')).toBe(true)
    await session.upload('print("new")\n')
    expect(board.fileText('main.py')).toBe('print("new")\n')
  })

  it('status goes back to connected after a failed upload', async () => {
    const board = new FakeBoard()
    const { session, statuses } = setup(board)
    board.transport.responder = () => {} // board stops answering
    await expect(session.upload('print(1)')).rejects.toThrow()
    expect(statuses.at(-1)).toBe('connected')
  })
})

describe('detectChip', () => {
  const P = profiles()
  const cases: Array<[string, string | null]> = [
    ['Generic ESP32 module with ESP32', 'esp32'],
    ['Generic ESP32S3 module with ESP32S3', 'esp32s3'],
    ['ESP32C3 module with ESP32C3', 'esp32c3'],
    ['ESP32C6 module with ESP32C6', 'esp32c6'],
    ['Generic ESP32S2 module with ESP32S2', null],
  ]
  for (const [machine, id] of cases) {
    it(`${machine} -> ${id}`, async () => {
      const board = new FakeBoard({ machine })
      const { session } = setup(board)
      const r = await session.detectChip(P)
      expect(r.machine).toBe(machine)
      expect(r.profile?.id ?? null).toBe(id)
      expect(board.commands).toContain('import os\nprint(os.uname().machine)')
      expect(board.mode).toBe('friendly')
    })
  }
})

describe('unplug', () => {
  it('calls onUnplugged and later calls fail with BoardUnpluggedError', async () => {
    const board = new FakeBoard()
    const { session, onUnplugged, statuses } = setup(board)
    board.transport.simulateUnplug()
    expect(onUnplugged).toHaveBeenCalledOnce()
    expect(statuses.at(-1)).toBe('unplugged')
    const err = await session.upload('print(1)').catch((e) => e)
    expect(err).toBeInstanceOf(BoardUnpluggedError)
    expect(explainBoardError(err)).toBe('Board unplugged. Plug it back in and click Connect.')
  })

  it('unplug during an upload rejects it', async () => {
    const board = new FakeBoard({ latencyMs: 5 })
    const { session } = setup(board)
    const p = session.upload('x = 1\n'.repeat(500))
    setTimeout(() => board.transport.simulateUnplug(), 30)
    await expect(p).rejects.toBeInstanceOf(BoardUnpluggedError)
  })

  it('explains port busy', () => {
    expect(explainBoardError(new PortBusyError())).toBe('Another tab is using the board. Close it, then click Connect.')
  })
})
