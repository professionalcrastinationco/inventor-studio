import { describe, expect, it } from 'vitest'
import { FakeTransport, PortBusyError, WebSerialTransport, mapOpenError } from '../../frontend/src/board/transport'

/** A minimal SerialPort stand-in built on web streams. */
function mockPort(opts: { openError?: unknown } = {}) {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const written: Uint8Array[] = []
  const listeners = new Map<string, Set<(e: Event) => void>>()
  const port = {
    readable: null as ReadableStream<Uint8Array> | null,
    writable: null as WritableStream<Uint8Array> | null,
    opened: undefined as number | undefined,
    closed: false,
    async open(o: { baudRate: number }) {
      if (opts.openError) throw opts.openError
      this.opened = o.baudRate
      this.readable = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) })
      this.writable = new WritableStream<Uint8Array>({ write: (chunk) => void written.push(chunk) })
    },
    async close() {
      this.closed = true
      this.readable = null
    },
    async setSignals() {},
    addEventListener(type: string, cb: (e: Event) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(cb)
    },
    removeEventListener(type: string, cb: (e: Event) => void) {
      listeners.get(type)?.delete(cb)
    },
    fire(type: string) {
      const ev = { type, target: port } as unknown as Event
      for (const cb of listeners.get(type) ?? []) cb(ev)
    },
  }
  return { port, written, send: (s: string) => controller.enqueue(new TextEncoder().encode(s)), fail: () => controller.error(new Error('device lost')) }
}

const noSerial = { addEventListener() {}, removeEventListener() {} } as unknown as Serial

describe('WebSerialTransport', () => {
  it('opens at 115200, reads and writes', async () => {
    const m = mockPort()
    const t = await WebSerialTransport.open(m.port as unknown as SerialPort, { serial: noSerial })
    expect(m.port.opened).toBe(115200)
    const got: string[] = []
    t.onData((c) => got.push(new TextDecoder().decode(c)))
    m.send('hello')
    await new Promise((r) => setTimeout(r, 10))
    expect(got).toEqual(['hello'])
    await t.write(new Uint8Array([3]))
    expect(m.written[0]).toEqual(new Uint8Array([3]))
    await t.close()
    expect(m.port.closed).toBe(true)
    expect(t.isOpen).toBe(false)
  })

  it('reports unplugged on the disconnect event', async () => {
    const m = mockPort()
    const t = await WebSerialTransport.open(m.port as unknown as SerialPort, { serial: noSerial })
    const reasons: string[] = []
    t.onClose((r) => reasons.push(r))
    m.port.fire('disconnect')
    await new Promise((r) => setTimeout(r, 10))
    expect(reasons).toEqual(['unplugged'])
  })

  it('reports unplugged on a read error', async () => {
    const m = mockPort()
    const t = await WebSerialTransport.open(m.port as unknown as SerialPort, { serial: noSerial })
    const reasons: string[] = []
    t.onClose((r) => reasons.push(r))
    m.fail()
    // After the error Chrome sets readable to null for a lost device.
    m.port.readable = null
    await new Promise((r) => setTimeout(r, 10))
    expect(reasons).toEqual(['unplugged'])
  })

  it('maps a busy port to PortBusyError', async () => {
    const m = mockPort({ openError: Object.assign(new Error('Failed to open serial port.'), { name: 'NetworkError' }) })
    await expect(WebSerialTransport.open(m.port as unknown as SerialPort, { serial: noSerial })).rejects.toBeInstanceOf(PortBusyError)
    expect(mapOpenError(Object.assign(new Error('x'), { name: 'InvalidStateError' }))).toBeInstanceOf(PortBusyError)
    expect(mapOpenError(new Error('other'))).not.toBeInstanceOf(PortBusyError)
  })
})

describe('FakeTransport', () => {
  it('replays a script in order', async () => {
    const t = new FakeTransport([
      { expect: 'a', reply: '1' },
      { expect: 'b', reply: '2' },
    ])
    const got: string[] = []
    t.onData((c) => got.push(new TextDecoder().decode(c)))
    await t.write(new TextEncoder().encode('b')) // too early for step 2
    expect(got).toEqual([])
    await t.write(new TextEncoder().encode('a'))
    expect(got).toEqual(['1'])
    await t.write(new TextEncoder().encode('b'))
    expect(got).toEqual(['1', '2'])
    expect(t.remainingSteps).toBe(0)
  })
})
