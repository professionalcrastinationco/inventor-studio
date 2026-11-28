/// <reference types="w3c-web-serial" />
import {
  getRememberedPorts,
  hasWebSerial,
  requestPort,
  setUpBoard,
  WebSerialTransport,
  type BoardProfileLike,
  type ByteTransport,
  type SetUpProgress,
  type SetUpResult,
} from '../board'

/**
 * The one seam between the app and the USB port. The real backend uses Web
 * Serial. Tests swap in a pretend board (see fakeBackend.ts) ONLY when a dev
 * build finds `window.__INVENTOR_FAKE_BOARD__` set before the page loads
 * (Playwright's addInitScript). Production builds drop that code entirely.
 */

/** A port handle (a SerialPort on the real path). */
export type PortHandle = SerialPort | { fake: true }

export interface BoardBackend {
  readonly kind: 'web-serial' | 'fake'
  /** Ports this site may open without asking (most recent last). */
  remembered(): Promise<PortHandle[]>
  /** Chrome's "Pick a device" list. Throws NoPortChosenError on cancel. */
  pick(): Promise<PortHandle>
  /** Open at 115200 and return the byte stream. Throws PortBusyError. */
  open(port: PortHandle): Promise<ByteTransport>
  /** Set Up My Board (esptool-js). */
  setUp<T extends BoardProfileLike>(port: PortHandle, profiles: readonly T[], onProgress: (p: SetUpProgress) => void): Promise<SetUpResult<T>>
}

export interface FakeBoardConfig {
  /** os.uname().machine for Connect, e.g. "ESP32C3 module with ESP32C3". Default plain ESP32. */
  machine?: string
  /** loader.chip.CHIP_NAME for Set Up My Board, e.g. "ESP32-S2". Default "ESP32". */
  setupChip?: string
  /** Set Up My Board cannot connect (shows the BOOT button message). */
  setupFails?: boolean
  /** Connect finds the port busy (another tab has it). */
  portBusy?: boolean
}

declare global {
  interface Window {
    /** Test only (dev builds): set before load to use the pretend board. */
    __INVENTOR_FAKE_BOARD__?: FakeBoardConfig
    /** Test only: the running fake (see fakeBackend.ts). */
    __inventorFake?: import('./fakeBackend').FakeControls
  }
}

const webSerialBackend: BoardBackend = {
  kind: 'web-serial',
  remembered: () => getRememberedPorts(),
  pick: () => requestPort(),
  open: (port) => WebSerialTransport.open(port as SerialPort, { baudRate: 115200 }),
  setUp: (port, profiles, onProgress) => setUpBoard({ port: port as SerialPort, profiles, onProgress }),
}

function fakeConfig(): FakeBoardConfig | null {
  if (!import.meta.env.DEV) return null
  if (typeof window === 'undefined') return null
  const c = window.__INVENTOR_FAKE_BOARD__
  return c && typeof c === 'object' ? c : null
}

const FAKE = fakeConfig()
let backendPromise: Promise<BoardBackend> | null = null

export function getBackend(): Promise<BoardBackend> {
  if (!backendPromise) {
    backendPromise =
      import.meta.env.DEV && FAKE
        ? import('./fakeBackend').then((m) => m.createFakeBackend(FAKE))
        : Promise.resolve(webSerialBackend)
  }
  return backendPromise
}

/** Can this browser talk to a board? (Chrome or Edge on a computer.) */
export function boardSupported(): boolean {
  return FAKE ? true : hasWebSerial()
}

/** Start loading the fake early so tests can reach window.__inventorFake. */
export function preloadBackend(): void {
  if (FAKE) void getBackend()
}
