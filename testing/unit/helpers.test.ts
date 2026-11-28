import { describe, expect, it, vi } from 'vitest'
import { FakeBoard } from '../../frontend/src/board/fakeBoard'
import { RawRepl } from '../../frontend/src/board/rawRepl'
import { ensureHelpers, filesForHelpers, helpersNeeded, importedModules, knownHelper } from '../../frontend/src/board/helpers'
import { repoFile } from './support'

const fast = { interruptDelayMs: 1, chunkDelayMs: 0 }
const helperBytes = (p: string) => new Uint8Array(repoFile(`frontend/public/helpers/${p}`))

describe('which helpers the code needs', () => {
  it('finds imports, ignoring comments and unknown modules', () => {
    const code = 'import time, ssd1306\nfrom machine import Pin, I2C\n# import ir_rx\nx = 1 # from ir_rx import nec\n'
    expect(importedModules(code).sort()).toEqual(['machine', 'ssd1306', 'time'])
    expect(helpersNeeded(code)).toEqual(['ssd1306'])
  })

  it('from ir_rx.nec / import ir_rx / import ir_rx.nec as x', () => {
    expect(helpersNeeded('from ir_rx.nec import NEC_8')).toEqual(['ir_rx'])
    expect(helpersNeeded('import ir_rx')).toEqual(['ir_rx'])
    expect(helpersNeeded('import ir_rx.nec as n')).toEqual(['ir_rx'])
    expect(helpersNeeded('import time; import ssd1306')).toEqual(['ssd1306'])
  })

  it('uses the project helpers list too', () => {
    expect(helpersNeeded('print(1)', ['ssd1306'])).toEqual(['ssd1306'])
    expect(helpersNeeded('print(1)', ['not_a_helper'])).toEqual([])
  })

  it('real Project 11 code needs ir_rx', () => {
    const p11 = repoFile('content/boards/esp32/code/11-tv-remote-light-show.py').toString('utf8')
    expect(helpersNeeded(p11)).toEqual(['ir_rx'])
    expect(filesForHelpers(['ir_rx'])).toEqual(['ir_rx/__init__.py', 'ir_rx/nec.py'])
  })

  it('knownHelper maps dotted names to the package', () => {
    expect(knownHelper('ir_rx.nec')).toBe('ir_rx')
    expect(knownHelper('ssd1306')).toBe('ssd1306')
    expect(knownHelper('ssd')).toBeNull()
  })
})

describe('ensureHelpers', () => {
  async function setup(files: Record<string, string | Uint8Array> = {}) {
    const board = new FakeBoard({ files })
    const repl = new RawRepl(board.transport, fast)
    await repl.enter()
    const fetcher = vi.fn(async (p: string) => helperBytes(p))
    return { board, repl, fetcher }
  }

  it('copies missing files, including the nested ir_rx folder', async () => {
    const { board, repl, fetcher } = await setup()
    const r = await ensureHelpers(repl, 'from ir_rx.nec import NEC_8', [], fetcher)
    expect(r.copied).toEqual(['ir_rx/__init__.py', 'ir_rx/nec.py'])
    expect(board.files.get('ir_rx/nec.py')).toEqual(helperBytes('ir_rx/nec.py'))
    expect(board.files.get('ir_rx/__init__.py')).toEqual(helperBytes('ir_rx/__init__.py'))
    expect(fetcher).toHaveBeenCalledWith('ir_rx/nec.py')
  })

  it('skips files already on the board with the right size', async () => {
    const { board, repl, fetcher } = await setup({ 'ssd1306.py': helperBytes('ssd1306.py') })
    const r = await ensureHelpers(repl, 'import ssd1306', [], fetcher)
    expect(r.copied).toEqual([])
    expect(r.alreadyThere).toEqual(['ssd1306.py'])
    expect(board.commands.some((c) => c.includes("open(\"ssd1306.py\",'wb')"))).toBe(false)
  })

  it('re-copies a present file with the wrong size (half-copied earlier)', async () => {
    const { repl, fetcher, board } = await setup({ 'ssd1306.py': 'partial' })
    const r = await ensureHelpers(repl, 'import ssd1306', [], fetcher)
    expect(r.copied).toEqual(['ssd1306.py'])
    expect(board.files.get('ssd1306.py')).toEqual(helperBytes('ssd1306.py'))
  })

  it('copies only the missing half of ir_rx', async () => {
    const { repl, fetcher } = await setup({ 'ir_rx/__init__.py': helperBytes('ir_rx/__init__.py') })
    const r = await ensureHelpers(repl, 'from ir_rx.nec import NEC_8', [], fetcher)
    expect(r.alreadyThere).toEqual(['ir_rx/__init__.py'])
    expect(r.copied).toEqual(['ir_rx/nec.py'])
  })

  it('does nothing for code without helpers', async () => {
    const { repl, fetcher, board } = await setup()
    const before = board.commands.length
    const r = await ensureHelpers(repl, 'print("hi")', [], fetcher)
    expect(r).toEqual({ needed: [], copied: [], alreadyThere: [] })
    expect(board.commands.length).toBe(before)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('force copies even when present', async () => {
    const { repl, fetcher } = await setup({ 'ssd1306.py': helperBytes('ssd1306.py') })
    const r = await ensureHelpers(repl, 'print(1)', [], fetcher, { force: ['ssd1306'] })
    expect(r.copied).toEqual(['ssd1306.py'])
  })
})
