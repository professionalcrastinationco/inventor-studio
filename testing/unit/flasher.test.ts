import { describe, expect, it, vi } from 'vitest'
import { firmwarePath, parseOffset, setUpBoard, type FlasherDeps, type LoaderLike } from '../../frontend/src/board/flasher'
import { profiles, repoRoot } from './support'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { FlashOptions } from 'esptool-js'

const P = profiles()

interface FakeLoaderCfg {
  chip?: string
  isStub?: boolean
  failMainAt?: Set<number> // baud rates whose main() throws
  mainError?: unknown
  failWrite?: boolean
}

function fakeDeps(cfg: FakeLoaderCfg = {}) {
  const calls: string[] = []
  const writes: FlashOptions[] = []
  const deps: FlasherDeps = {
    createTransport: () => ({ disconnect: async () => void calls.push('disconnect') }),
    createLoader: ({ baudrate, romBaudrate }) => {
      const loader: LoaderLike = {
        chip: { CHIP_NAME: cfg.chip ?? 'ESP32' },
        IS_STUB: cfg.isStub ?? true,
        main: async () => {
          calls.push(`main@${baudrate}/${romBaudrate}`)
          if (cfg.failMainAt?.has(baudrate)) throw cfg.mainError ?? new Error('Failed to connect with the device')
          return 'ESP32-D0WD-V3 (revision v3.1)'
        },
        eraseFlash: async () => void calls.push('erase'),
        writeFlash: async (o) => {
          calls.push('write')
          writes.push(o)
          if (cfg.failWrite) throw new Error('write failed')
          o.reportProgress?.(0, 50, 100)
          o.reportProgress?.(0, 100, 100)
        },
        after: async (mode) => void calls.push(`after:${mode}`),
      }
      return loader
    },
  }
  return { deps, calls, writes }
}

const port = {} as SerialPort
const firmware = new Uint8Array([0xe9, 1, 2, 3])
const fetchFirmware = vi.fn(async () => firmware)

describe('Set Up My Board', () => {
  it('classic ESP32: erase, write at 0x1000, hard reset, progress', async () => {
    const { deps, calls, writes } = fakeDeps({ chip: 'ESP32' })
    const progress: string[] = []
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware, onProgress: (p) => progress.push(`${p.phase}:${p.overall.toFixed(2)}`) })
    expect(r).toMatchObject({ ok: true, chipName: 'ESP32', erased: true })
    if (r.ok) expect(r.profile.id).toBe('esp32')
    expect(calls).toEqual(['main@460800/115200', 'erase', 'write', 'after:hard_reset', 'disconnect'])
    expect(writes[0]!.fileArray).toEqual([{ data: firmware, address: 0x1000 }])
    expect(writes[0]!.fileArray[0]!.data).toBeInstanceOf(Uint8Array)
    expect(writes[0]).toMatchObject({ flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep', eraseAll: false })
    expect(progress[0]).toBe('connecting:0.00')
    expect(progress.at(-1)).toBe('done:1.00')
  })

  it('S3/C3/C6 write at 0x0', async () => {
    for (const [chip, id] of [['ESP32-S3', 'esp32s3'], ['ESP32-C3', 'esp32c3'], ['ESP32-C6', 'esp32c6']] as const) {
      const { deps, writes } = fakeDeps({ chip })
      const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
      expect(r.ok && r.profile.id).toBe(id)
      expect(writes[0]!.fileArray[0]!.address).toBe(0)
    }
  })

  it('refuses an unknown chip without erasing or writing', async () => {
    for (const chip of ['ESP32-S2', 'ESP32-C61', 'ESP32-S31', 'ESP32-H2']) {
      const { deps, calls } = fakeDeps({ chip })
      const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
      expect(r).toMatchObject({ ok: false, reason: 'unknown-chip', chipName: chip })
      if (!r.ok && r.reason === 'unknown-chip') {
        expect(r.message).toBe(`This guide works with ESP32, ESP32-S3, ESP32-C3 and ESP32-C6 boards. This one is a ${chip}.`)
      }
      expect(calls).not.toContain('erase')
      expect(calls).not.toContain('write')
      expect(calls.at(-1)).toBe('disconnect')
    }
  })

  it('falls back from 460800 to 115200', async () => {
    const { deps, calls } = fakeDeps({ failMainAt: new Set([460800]) })
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
    expect(r.ok).toBe(true)
    expect(calls.slice(0, 3)).toEqual(['main@460800/115200', 'disconnect', 'main@115200/115200'])
  })

  it('cannot connect at all -> the BOOT button message', async () => {
    const { deps, calls } = fakeDeps({ failMainAt: new Set([460800, 115200]) })
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
    expect(r).toMatchObject({ ok: false, reason: 'cant-connect', message: 'Hold the BOOT button on the board and try again.' })
    expect(calls).not.toContain('write')
  })

  it('port busy (Chrome NetworkError on open) -> the busy message, no retry', async () => {
    const busy = Object.assign(new Error('Failed to open serial port.'), { name: 'NetworkError' })
    const { deps, calls } = fakeDeps({ failMainAt: new Set([460800, 115200]), mainError: busy })
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
    expect(r).toMatchObject({ ok: false, reason: 'port-busy', message: 'Another tab is using the board. Close it, then click Connect.' })
    expect(calls.filter((c) => c.startsWith('main')).length).toBe(1)
  })

  it('no stub -> skips the explicit erase and says so', async () => {
    const { deps, calls } = fakeDeps({ isStub: false })
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
    expect(r).toMatchObject({ ok: true, erased: false })
    expect(calls).not.toContain('erase')
  })

  it('a failed write is reported, the board reset and the port let go', async () => {
    const { deps, calls } = fakeDeps({ failWrite: true })
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware })
    expect(r).toMatchObject({ ok: false, reason: 'flash-failed' })
    expect(calls.slice(-2)).toEqual(['after:hard_reset', 'disconnect'])
  })

  it('a missing firmware file has its own reason and writes nothing', async () => {
    const { deps, calls } = fakeDeps()
    const r = await setUpBoard({ port, profiles: P, deps, fetchFirmware: async () => Promise.reject(new Error('404')) })
    expect(r).toMatchObject({ ok: false, reason: 'firmware-missing' })
    expect(calls).not.toContain('erase')
    expect(calls).not.toContain('write')
  })
})

describe('firmware files', () => {
  it('every profile has its bundled .bin', () => {
    for (const p of P) expect(existsSync(path.join(repoRoot, 'frontend/public', firmwarePath(p)))).toBe(true)
  })

  it('parses offsets', () => {
    expect(parseOffset('0x1000')).toBe(4096)
    expect(parseOffset('0x0')).toBe(0)
    expect(() => parseOffset('zz')).toThrow()
  })
})
