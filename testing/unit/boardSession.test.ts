import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBoard } from '../../frontend/src/board/fakeBoard'
import { profiles, repoFile } from './support'

// The app's one serial connection (state/boardSession.ts) against a pretend
// board, with the USB backend swapped out (no window, no Web Serial in node).

const h = vi.hoisted(() => ({
  board: null as unknown as import('../../frontend/src/board/fakeBoard').FakeBoard,
  picks: 0,
  setUps: 0,
}))

vi.mock('../../frontend/src/state/boardBackend', () => ({
  boardSupported: () => true,
  preloadBackend: () => {},
  getBackend: async () => ({
    kind: 'fake',
    remembered: async () => [{ fake: true }],
    pick: async () => {
      h.picks++
      return { fake: true }
    },
    open: async () => h.board.transport,
    setUp: async () => {
      h.setUps++
      return { ok: false, reason: 'cant-connect', message: 'no' }
    },
  }),
}))

const {
  boardBusy,
  boardStore,
  canUpload,
  connectBoard,
  disconnectBoard,
  setUpMyBoard,
  stopProgram,
  uploadCode,
} = await import('../../frontend/src/state/boardSession')
const { profileStore } = await import('../../frontend/src/state/profile')

const tick = (ms = 1) => new Promise((r) => setTimeout(r, ms))
async function until(cond: () => boolean, ms = 5000) {
  const end = Date.now() + ms
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out')
    await tick(1)
  }
}

const IMPORT_ERROR = "Traceback (most recent call last):\n  File \"main.py\", line 1, in <module>\nImportError: no module named 'ssd1306'\n"

beforeEach(async () => {
  h.picks = 0
  h.setUps = 0
  // ImportError until the ssd1306 helper is on the board (the automatic re-upload copies it).
  h.board = new FakeBoard({
    latencyMs: 1,
    runMain: (main, b) =>
      main.includes('ssd1306') && !b.files.has('ssd1306.py') ? { output: IMPORT_ERROR, running: false } : { output: 'hi\n', running: true },
  })
  vi.stubGlobal('fetch', async (url: URL) => new Response(new Uint8Array(repoFile(`frontend/public/helpers/${String(url).split("/helpers/")[1]}`))))
  profileStore.set({ boards: profiles() as never, profileId: 'esp32' })
  await connectBoard()
  expect(boardStore.get().phase).toBe('connected')
})

afterEach(async () => {
  await until(() => !boardBusy())
  await disconnectBoard()
  vi.unstubAllGlobals()
})

describe('boardSession', () => {
  it('Upload clicked during the automatic helper re-upload does not stick on "Uploading..."', async () => {
    await uploadCode('oled = __import__("ssd1306")\n', [], 'esp32', '07-test')
    expect(boardStore.get().upload).toBe('uploaded')
    await until(() => boardBusy()) // the re-upload with the helper has started
    await uploadCode('print(1)\n', [], 'esp32', '07-test')
    expect(boardStore.get().upload).toBe('uploaded')
    await until(() => !boardBusy())
    expect(h.board.files.has('ssd1306.py')).toBe(true)
    expect(canUpload('esp32')).toBe(true)
  })

  it('Upload is refused while Stop is waiting, and works after it', async () => {
    await uploadCode('while True:\n    print("hi")\n', [], 'esp32', '01-test')
    const stop = stopProgram()
    expect(boardStore.get().stopping).toBe(true)
    expect(canUpload('esp32')).toBe(false)
    await stop
    expect(boardStore.get().stopping).toBe(false)
    expect(boardStore.get().upload).toBe('stopped')
    await uploadCode('print("again")\n', [], 'esp32', '01-test')
    expect(boardStore.get().upload).toBe('uploaded')
    expect(boardStore.get().actionError).toBeNull()
  })

  it('Set Up My Board is refused while an upload or stop is running', async () => {
    const up = uploadCode('x = 1\n'.repeat(200), [], 'esp32', '01-test')
    expect(await setUpMyBoard(() => {})).toBeNull()
    await up
    const stop = stopProgram()
    expect(await setUpMyBoard(() => {})).toBeNull()
    await stop
    expect(h.picks).toBe(0)
    expect(h.setUps).toBe(0)
    expect(boardStore.get().phase).toBe('connected')
  })
})
