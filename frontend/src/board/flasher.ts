/**
 * "Set Up My Board": install MicroPython with esptool-js (0.7.x).
 *
 * Confirmed from node_modules/esptool-js/lib (v0.7.1):
 * - `ESPLoader.main()` returns a DESCRIPTION such as "ESP32-D0WD-V3 (revision v3.1)"
 *   or "ESP8685 (QFN28) (revision v0.4)" (a C3). The family name we match is
 *   `loader.chip.CHIP_NAME`: "ESP32", "ESP32-S3", "ESP32-C3", "ESP32-C6", and
 *   look-alikes "ESP32-S2", "ESP32-C61", "ESP32-S31", "ESP32-H2", "ESP32-P4"...
 * - `writeFlash({ fileArray: [{ data, address }] })` needs `data` as a Uint8Array
 *   (it throws otherwise). Binary strings are no longer accepted.
 * - `baudrate` is the speed used after the stub loads; the ROM talks at
 *   `romBaudrate` (115200). If the faster speed fails, `changeBaud()` itself
 *   reconnects at 115200. We also retry the whole connect once at 115200.
 * - `eraseAll` in writeFlash is ignored unless the stub is running, so we call
 *   `eraseFlash()` ourselves when `IS_STUB` is true and report whether it ran.
 * - The loader opens the port itself (`transport.connect()` inside `main()`).
 *   Close any BoardSession on the same port first, or opening fails as busy.
 */

/// <reference types="w3c-web-serial" />

import type { FlashOptions, IEspLoaderTerminal } from 'esptool-js'
import { matchEsptoolChip, type BoardProfileLike } from './chips'
import { BOOT_BUTTON_MESSAGE, PORT_BUSY_MESSAGE, unknownChipMessage } from './errors'
import { isPortBusyError } from './transport'

/** The bundled MicroPython build (files in frontend/public/firmware/). */
export const FIRMWARE_BUILD = '20260824-v1.29.0'

/** "firmware/ESP32_GENERIC_S3-20260824-v1.29.0.bin" */
export function firmwarePath(profile: Pick<BoardProfileLike, 'firmware'>): string {
  return `firmware/${profile.firmware}-${FIRMWARE_BUILD}.bin`
}

export type FirmwareFetcher = (profile: BoardProfileLike) => Promise<Uint8Array>

/** Default: fetch the .bin relative to the page. */
export const fetchFirmwareFromSite: FirmwareFetcher = async (profile) => {
  const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/'
  const res = await fetch(new URL(firmwarePath(profile), base))
  if (!res.ok) throw new Error(`Could not load ${firmwarePath(profile)} (${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

/** "0x1000" -> 4096 */
export function parseOffset(offset: string): number {
  const n = Number(offset.trim())
  if (!Number.isInteger(n) || n < 0) throw new Error(`Bad flash offset ${offset}`)
  return n
}

export type SetUpPhase = 'connecting' | 'erasing' | 'writing' | 'resetting' | 'done'

export interface SetUpProgress {
  phase: SetUpPhase
  /** 0 to 1 for the whole job (for one progress bar). */
  overall: number
}

/** What we need from an ESPLoader (so tests can fake it). */
export interface LoaderLike {
  chip: { CHIP_NAME: string }
  IS_STUB: boolean
  main(mode?: 'default_reset'): Promise<string>
  eraseFlash(): Promise<unknown>
  writeFlash(options: FlashOptions): Promise<void>
  after(mode?: 'hard_reset'): Promise<void>
}

export interface LoaderTransportLike {
  disconnect(): Promise<void>
}

export interface FlasherDeps {
  createTransport(port: SerialPort): LoaderTransportLike
  createLoader(options: { transport: LoaderTransportLike; baudrate: number; romBaudrate: number; terminal: IEspLoaderTerminal }): LoaderLike
}

/**
 * The real esptool-js, loaded only when Set Up My Board runs (it is a big
 * download that the guide pages never need). See esptoolDeps.ts.
 */
export const loadEsptoolDeps = (): Promise<FlasherDeps> => import('./esptoolDeps').then((m) => m.esptoolDeps)

export interface SetUpOptions<T extends BoardProfileLike> {
  port: SerialPort
  profiles: readonly T[]
  fetchFirmware?: FirmwareFetcher
  onProgress?: (p: SetUpProgress) => void
  /** esptool-js log lines (for a "details" box or the console). */
  onLog?: (line: string) => void
  /** Speeds to try in order. Default [460800, 115200]. */
  baudRates?: readonly number[]
  deps?: FlasherDeps
}

export type SetUpResult<T> =
  | { ok: true; profile: T; chipName: string; description: string; erased: boolean }
  | { ok: false; reason: 'unknown-chip'; chipName: string; description: string; message: string }
  | { ok: false; reason: 'cant-connect'; message: string; error: unknown }
  | { ok: false; reason: 'port-busy'; message: string; error: unknown }
  | { ok: false; reason: 'flash-failed' | 'firmware-missing'; message: string; error: unknown; profile: T; chipName: string }

/** Not in the brief (my wording): the firmware file could not be loaded (offline before first visit cached it). */
export const FIRMWARE_MISSING_MESSAGE = "Couldn't load the MicroPython file. Check the internet connection and try again."

async function quietly(p: Promise<unknown> | undefined) {
  try {
    await p
  } catch {
    /* ignore */
  }
}

/**
 * Connect (460800, then 115200), detect the chip, refuse unknown chips without
 * flashing, erase, write the profile's firmware at its flashOffset, hard-reset.
 * Never throws for the expected failures: check `result.ok` and `result.reason`.
 */
export async function setUpBoard<T extends BoardProfileLike>(opts: SetUpOptions<T>): Promise<SetUpResult<T>> {
  let deps: FlasherDeps
  try {
    deps = opts.deps ?? (await loadEsptoolDeps())
  } catch (err) {
    // The flasher code itself could not be downloaded (offline before it was cached).
    return { ok: false, reason: 'cant-connect', message: FIRMWARE_MISSING_MESSAGE, error: err }
  }
  const progress = (phase: SetUpPhase, overall: number) => opts.onProgress?.({ phase, overall })
  const terminal: IEspLoaderTerminal = {
    clean: () => {},
    writeLine: (d) => opts.onLog?.(d),
    write: (d) => opts.onLog?.(d),
  }

  progress('connecting', 0)
  let loader: LoaderLike | null = null
  let transport: LoaderTransportLike | null = null
  let description = ''
  let lastErr: unknown = null
  for (const baud of opts.baudRates ?? [460800, 115200]) {
    transport = deps.createTransport(opts.port)
    loader = deps.createLoader({ transport, baudrate: baud, romBaudrate: 115200, terminal })
    try {
      description = await loader.main('default_reset')
      lastErr = null
      break
    } catch (err) {
      lastErr = err
      await quietly(transport.disconnect())
      loader = null
      if (isPortBusyError(err)) return { ok: false, reason: 'port-busy', message: PORT_BUSY_MESSAGE, error: err }
    }
  }
  if (!loader || !transport) return { ok: false, reason: 'cant-connect', message: BOOT_BUTTON_MESSAGE, error: lastErr }

  const chipName = loader.chip.CHIP_NAME
  const profile = matchEsptoolChip(chipName, opts.profiles)
  if (!profile) {
    // Nothing was written. Restart the board and let go of the port.
    await quietly(loader.after('hard_reset'))
    await quietly(transport.disconnect())
    return { ok: false, reason: 'unknown-chip', chipName, description, message: unknownChipMessage(chipName) }
  }

  let data: Uint8Array
  try {
    data = await (opts.fetchFirmware ?? fetchFirmwareFromSite)(profile)
  } catch (err) {
    await quietly(loader.after('hard_reset'))
    await quietly(transport.disconnect())
    return { ok: false, reason: 'firmware-missing', message: FIRMWARE_MISSING_MESSAGE, error: err, profile, chipName }
  }

  try {
    let erased = false
    if (loader.IS_STUB) {
      progress('erasing', 0.05)
      await loader.eraseFlash()
      erased = true
    }
    progress('writing', 0.15)
    await loader.writeFlash({
      fileArray: [{ data, address: parseOffset(profile.flashOffset) }],
      flashMode: 'keep',
      flashFreq: 'keep',
      flashSize: 'keep',
      eraseAll: false,
      compress: true,
      reportProgress: (_i, written, total) => progress('writing', 0.15 + 0.8 * (total ? written / total : 1)),
    })
    progress('resetting', 0.97)
    await quietly(loader.after('hard_reset'))
    await quietly(transport.disconnect())
    progress('done', 1)
    return { ok: true, profile, chipName, description, erased }
  } catch (err) {
    await quietly(loader.after('hard_reset'))
    await quietly(transport.disconnect())
    return {
      ok: false,
      reason: 'flash-failed',
      message: BOOT_BUTTON_MESSAGE,
      error: err,
      profile,
      chipName,
    }
  }
}
