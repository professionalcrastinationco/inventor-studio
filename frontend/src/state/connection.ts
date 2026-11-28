import { createStore, useStore } from './store'
import { boardSupported } from './boardBackend'

// What the status chip shows. Written by boardSession.ts (Connect, unplug).

export type ConnectionStatus = 'disconnected' | 'connected' | 'unplugged'

export interface ConnectionState {
  status: ConnectionStatus
  /** chip shown in the status chip, e.g. "ESP32-C3" -> "Connected · ESP32-C3" */
  chipLabel: string | null
}

export const connectionStore = createStore<ConnectionState>({ status: 'disconnected', chipLabel: null })

export function setConnection(next: Partial<ConnectionState>): void {
  connectionStore.set((s) => ({ ...s, ...next }))
}

export const useConnection = () => useStore(connectionStore)

/** True when this browser can talk to a board (Web Serial: Chrome or Edge on a computer). */
export function serialSupported(): boolean {
  return boardSupported()
}

export const NO_SERIAL_MESSAGE = 'Use Chrome or Edge on a laptop, desktop or Chromebook to talk to your board.'
