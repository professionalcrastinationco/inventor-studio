import { describe, expect, it } from 'vitest'
import { FakeTransport } from '../../frontend/src/board/transport'
import { BoardUnpluggedError } from '../../frontend/src/board/transport'
import { RawRepl, RemoteError, ReplProtocolError, ReplTimeoutError } from '../../frontend/src/board/rawRepl'
import { wasmTranscript } from './support'

const T = wasmTranscript()
const fast = { interruptDelayMs: 1, chunkDelayMs: 0, timeouts: { enter: 200, ok: 200, exec: 300, leave: 100, softReset: 300 } }

describe('raw REPL against the real MicroPython transcript', () => {
  it('enters raw REPL after the real Ctrl-C noise and the real banner', async () => {
    const t = new FakeTransport([
      { expect: '\r\x03', reply: T['ctrl-c x2']!.got }, // noise from Ctrl-C, discarded
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    expect(repl.isRaw).toBe(true)
    expect(t.writtenText()).toBe('\r\x03\x03\r\x01')
  })

  it('splits stdout and stderr on the first \\x04 (real framing)', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: "print(1+1)\x04", reply: T['exec ok']!.got },
      { expect: 'raise OSError(19)\x04', reply: T['exec stderr']!.got },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const ok = await repl.exec("print('hello')\nprint(1+1)")
    expect(ok).toEqual({ stdout: 'hello\n2\n', stderr: '' })
    const bad = await repl.exec("print('before')\nraise OSError(19)")
    expect(bad.stdout).toBe('before\n')
    expect(bad.stderr).toBe('Traceback (most recent call last):\r\n  File "<stdin>", line 2, in <module>\r\nOSError: [Errno 19] ENODEV\r\n')
  })

  it('execOrThrow raises RemoteError with the traceback', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x04', reply: T['exec name']!.got },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const err = await repl.execOrThrow('print(nope)').catch((e) => e)
    expect(err).toBeInstanceOf(RemoteError)
    expect((err as RemoteError).message).toBe("NameError: name 'nope' isn't defined")
  })

  it('streams stdout while a command runs', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x04', reply: 'OKpart one ' },
      { reply: 'part two\n\x04\x04>', delayMs: 20 },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const seen: string[] = []
    const r = await repl.exec('x', { onStdout: (s) => seen.push(s) })
    expect(seen.join('')).toBe('part one part two\n')
    expect(r.stdout).toBe('part one part two\n')
  })

  it('leaves with Ctrl-B and swallows the real banner', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x02', reply: T['ctrl-b']!.got },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    await repl.exit()
    expect(repl.isRaw).toBe(false)
    expect(t.writtenText().endsWith('\r\x02')).toBe(true)
  })

  it('soft reset in raw mode waits for "soft reboot" then the banner again', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: '\r\nraw REPL; CTRL-B to exit\r\n>' },
      { expect: '\x04', reply: 'OK\r\nMPY: soft reboot\r\nraw REPL; CTRL-B to exit\r\n>' },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter({ softReset: true })
    expect(t.writtenText()).toBe('\r\x03\x03\r\x01\x04')
    expect(t.remainingSteps).toBe(0)
  })

  it('normal-REPL soft reset sends Ctrl-B then Ctrl-D', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x02', reply: T['ctrl-b']!.got },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    await repl.softResetAndRun()
    expect(t.writtenText().endsWith('\r\x02\x04')).toBe(true)
  })

  it('sends code in chunks of at most 256 bytes', async () => {
    const code = 'x = 1\n'.repeat(200) // 1200 bytes
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x04', reply: 'OK\x04\x04>' },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const before = t.writes.length
    await repl.exec(code)
    const codeWrites = t.writes.slice(before, -1)
    expect(codeWrites.length).toBe(Math.ceil(1200 / 256))
    expect(codeWrites.every((w) => w.length <= 256)).toBe(true)
    expect(new TextDecoder().decode(Buffer.concat(codeWrites))).toBe(code)
  })
})

describe('raw REPL timeouts and failures', () => {
  it('times out entering raw REPL (with one retry) when the board says nothing', async () => {
    const t = new FakeTransport([])
    const repl = new RawRepl(t, fast)
    const err = await repl.enter().catch((e) => e)
    expect(err).toBeInstanceOf(ReplTimeoutError)
    expect((err as ReplTimeoutError).step).toBe('enter raw REPL')
    // Retried once: two Ctrl-A sent.
    expect(t.writtenText().split('\x01').length - 1).toBe(2)
  })

  it('recovers when the first Ctrl-A gets no answer', async () => {
    const t = new FakeTransport([])
    let ctrlA = 0
    t.responder = (w, f) => {
      if (w.includes(0x01) && ++ctrlA === 2) queueMicrotask(() => f.push('\r\nraw REPL; CTRL-B to exit\r\n>'))
    }
    const repl = new RawRepl(t, fast)
    await repl.enter()
    expect(repl.isRaw).toBe(true)
  })

  it('times out waiting for OK', async () => {
    const t = new FakeTransport([{ expect: '\r\x01', reply: T['ctrl-a']!.got }])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const err = await repl.exec('1').catch((e) => e)
    expect(err).toBeInstanceOf(ReplTimeoutError)
    expect((err as ReplTimeoutError).step).toBe('wait for OK')
  })

  it('times out when a command never finishes', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x04', reply: 'OKstill going' },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const err = await repl.exec('while True: pass', { timeoutMs: 50 }).catch((e) => e)
    expect(err).toBeInstanceOf(ReplTimeoutError)
    expect((err as ReplTimeoutError).step).toBe('run command (stdout)')
    expect((err as ReplTimeoutError).received).toContain('still going')
  })

  it('throws a protocol error when the reply is not OK', async () => {
    const t = new FakeTransport([
      { expect: '\r\x01', reply: T['ctrl-a']!.got },
      { expect: '\x04', reply: 'raw REPL; CTRL-B to exit\r\n>' },
    ])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    await expect(repl.exec('1')).rejects.toBeInstanceOf(ReplProtocolError)
  })

  it('refuses exec before enter', async () => {
    const repl = new RawRepl(new FakeTransport([]), fast)
    await expect(repl.exec('1')).rejects.toBeInstanceOf(ReplProtocolError)
  })

  it('reports an unplug during a read as BoardUnpluggedError', async () => {
    const t = new FakeTransport([{ expect: '\r\x01', reply: T['ctrl-a']!.got }])
    const repl = new RawRepl(t, fast)
    await repl.enter()
    const p = repl.exec('1', { timeoutMs: 5000 })
    setTimeout(() => t.simulateUnplug(), 10)
    await expect(p).rejects.toBeInstanceOf(BoardUnpluggedError)
  })
})
