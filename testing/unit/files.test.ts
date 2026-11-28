import { describe, expect, it } from 'vitest'
import { FakeBoard } from '../../frontend/src/board/fakeBoard'
import { RawRepl } from '../../frontend/src/board/rawRepl'
import { fileSizes, listDir, makeDirs, parentDirs, readFile, writeFile } from '../../frontend/src/board/files'
import { fixture, repoFile } from './support'

const fast = { interruptDelayMs: 1, chunkDelayMs: 0 }

async function rawSession(files: Record<string, string> = {}) {
  const board = new FakeBoard({ files })
  const repl = new RawRepl(board.transport, fast)
  await repl.enter()
  return { board, repl }
}

const enc = new TextEncoder()

const CASES: Record<string, string> = {
  'CRLF line ends': 'a = 1\r\nb = 2\r\n',
  'mixed CRLF and LF': 'one\r\ntwo\nthree\r\n',
  tabs: 'if True:\n\tprint("tab")\n',
  'non-ASCII ° and Ω': 'print("21 °C")\nprint("220 Ω resistor")\n',
  'no trailing newline': 'print("last line")',
  'only newlines': '\n\n\n',
  'quotes and backslashes': `s = 'it\\'s' + "\\n" + """x"""\n`,
  empty: '',
}

describe('writeFile is byte for byte', () => {
  for (const [name, text] of Object.entries(CASES)) {
    it(name, async () => {
      const { board, repl } = await rawSession()
      await writeFile(repl, 'main.py', text)
      expect(board.files.get('main.py')).toEqual(enc.encode(text))
      // And reading it back gives the same bytes.
      expect(await readFile(repl, 'main.py')).toEqual(enc.encode(text))
    })
  }

  it('a file bigger than several chunks (and the real Project 11 code)', async () => {
    const p11 = repoFile('content/boards/esp32/code/11-tv-remote-light-show.py').toString('utf8')
    const big = (p11 + '# Ω°\r\n').repeat(4) // well over 256 bytes, with CRLF and non-ASCII
    const bytes = enc.encode(big)
    expect(bytes.length).toBeGreaterThan(256 * 8)
    const { board, repl } = await rawSession()
    const progress: number[] = []
    await writeFile(repl, 'main.py', big, { onProgress: (w) => progress.push(w) })
    expect(board.files.get('main.py')).toEqual(bytes)
    const chunkCmds = board.commands.filter((c) => c.startsWith('_w(_a('))
    expect(chunkCmds.length).toBe(Math.ceil(bytes.length / 256))
    expect(progress.at(-1)).toBe(bytes.length)
  })

  it('sends only base64 (nothing that a newline conversion could touch)', async () => {
    const { board, repl } = await rawSession()
    await writeFile(repl, 'main.py', 'a\r\nb\n')
    for (const c of board.commands.filter((c) => c.startsWith('_w('))) expect(c).toMatch(/^_w\(_a\('[A-Za-z0-9+/=]+'\)\)$/)
  })

  it('binary bytes survive', async () => {
    const data = new Uint8Array(1000).map((_, i) => (i * 37) & 0xff)
    const { board, repl } = await rawSession()
    await writeFile(repl, 'blob.bin', data)
    expect(board.files.get('blob.bin')).toEqual(data)
  })

  it('creates parent directories (ir_rx/)', async () => {
    const { board, repl } = await rawSession()
    await writeFile(repl, 'ir_rx/nec.py', 'x = 1\n')
    expect(board.dirs.has('ir_rx')).toBe(true)
    expect(board.fileText('ir_rx/nec.py')).toBe('x = 1\n')
    // The mkdir command ignores "already exists" (errno 17).
    expect(board.commands.find((c) => c.includes('os.mkdir'))).toContain('e.errno != 17')
  })
})

describe('commands match the set verified on real MicroPython', () => {
  // fixtures/files-commands/commands.json was run on MicroPython v1.29.0 (unix port):
  // see real-output-unix-v1.29.0.txt ("MATCH True"). If this test fails, the
  // commands changed: re-run that check before trusting the new ones.
  it('writeFile, makeDirs, listDir, fileSizes and readFile send exactly those commands', async () => {
    const { commands } = JSON.parse(fixture('files-commands/commands.json')) as { commands: string[] }
    const { board, repl } = await rawSession()
    const text = 'a\r\nb\tc\n21 °C 220 Ω\n'.repeat(30) + 'end'
    await writeFile(repl, 'main.py', text)
    await writeFile(repl, 'ir_rx/nec.py', 'x = 1\r\n°')
    await makeDirs(repl, 'ir_rx')
    await listDir(repl, '')
    await listDir(repl, 'nothere')
    await fileSizes(repl, ['main.py', 'ir_rx/nec.py', 'nope.py'])
    await readFile(repl, 'main.py')
    expect(board.commands).toEqual(commands)
  })
})

describe('listDir', () => {
  it('lists the root and a folder', async () => {
    const { repl } = await rawSession({ 'boot.py': '', 'main.py': '', 'ir_rx/__init__.py': '' })
    expect((await listDir(repl)).sort()).toEqual(['boot.py', 'ir_rx', 'main.py'])
    expect(await listDir(repl, 'ir_rx')).toEqual(['__init__.py'])
  })

  it('returns [] for a missing folder (OSError ENOENT)', async () => {
    const { repl } = await rawSession()
    expect(await listDir(repl, 'ir_rx')).toEqual([])
  })
})

describe('parentDirs', () => {
  it('works', () => {
    expect(parentDirs('main.py')).toEqual([])
    expect(parentDirs('ir_rx/nec.py')).toEqual(['ir_rx'])
    expect(parentDirs('a/b/c.py')).toEqual(['a', 'a/b'])
  })
})
