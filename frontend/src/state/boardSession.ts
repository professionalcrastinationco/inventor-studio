import { useEffect, useState } from 'react'
import {
  BoardBusyError,
  BoardSession,
  explainBoardError,
  NO_WEB_SERIAL_MESSAGE,
  NoPortChosenError,
  OutputBuffer,
  PORT_BUSY_MESSAGE,
  PortBusyError,
  ReplTimeoutError,
  UNPLUGGED_MESSAGE,
  unknownChipMessage,
  type ByteTransport,
  type FriendlyError,
  type SetUpProgress,
  type SetUpResult,
} from '../board'
import type { BoardProfile } from '../lib/types'
import { boardSupported, getBackend } from './boardBackend'
import { setConnection } from './connection'
import { getProfile, profileStore, setProfile } from './profile'
import { createStore, useStore } from './store'

/**
 * The ONE serial connection for the whole app (module store, no React needed).
 * Connect, Upload, Stop, unplug and Set Up My Board all go through here.
 * See .0/DOCS_DEV/board-api.md for the board calls underneath.
 */

export type BoardPhase = 'idle' | 'connecting' | 'connected' | 'setup'
export type UploadPhase = 'idle' | 'uploading' | 'uploaded' | 'stopped' | 'failed'

export interface BoardMessage {
  kind: 'unplugged' | 'busy' | 'no-micropython' | 'unknown-chip' | 'no-serial' | 'other'
  text: string
}

export interface BoardState {
  phase: BoardPhase
  /** Connection-level message (unplugged, port busy, unknown chip...). */
  message: BoardMessage | null
  /** Profile id of the connected chip, or null (not connected or unknown chip). */
  chipProfileId: string | null
  /** os.uname().machine of the connected board. */
  machine: string | null
  upload: UploadPhase
  /** "profileId/slug" of the code last uploaded in this session. */
  uploadKey: string | null
  /** Upload or Stop failed: kid text. */
  actionError: string | null
  /** Traceback from the program uploaded as uploadKey. */
  error: FriendlyError | null
  /** Set when Connect or Set Up switched the profile because the chip changed. */
  profileSwitch: { from: string; to: string } | null
  /** Stop is waiting for the board (Upload and Set Up wait for it). */
  stopping: boolean
}

const INITIAL: BoardState = {
  phase: 'idle',
  message: null,
  chipProfileId: null,
  machine: null,
  upload: 'idle',
  uploadKey: null,
  actionError: null,
  error: null,
  profileSwitch: null,
  stopping: false,
}

export const boardStore = createStore<BoardState>(INITIAL)
export const useBoard = () => useStore(boardStore)

const patch = (p: Partial<BoardState>) => boardStore.set((s) => ({ ...s, ...p }))

/** Everything the board prints (last 500 lines, last 200 numbers). */
export const boardOutput = new OutputBuffer()

/** Not in the brief: shown when the board answers nothing on Connect (most likely no MicroPython yet). */
export const NO_MICROPYTHON_MESSAGE = 'No answer from the board. If it is new, click Set Up My Board first.'

let session: BoardSession | null = null
let ourUpload = false

function chipWord(machine: string): string {
  const m = /\bwith\s+(\S+)\s*$/i.exec(machine.trim())
  return m ? m[1]! : machine.trim()
}

function switchProfile(id: string) {
  const prev = getProfile()?.id
  if (prev && prev !== id) patch({ profileSwitch: { from: prev, to: id } })
  setProfile(id)
}

function dropSession(reason: 'unplugged' | 'closed') {
  session = null
  patch({
    phase: 'idle',
    chipProfileId: null,
    machine: null,
    upload: 'idle',
    stopping: false,
    message: reason === 'unplugged' ? { kind: 'unplugged', text: UNPLUGGED_MESSAGE } : boardStore.get().message,
  })
  setConnection({ status: reason === 'unplugged' ? 'unplugged' : 'disconnected', chipLabel: null })
}

function makeSession(transport: ByteTransport) {
  const s: BoardSession = new BoardSession(transport, {
    onOutput: (t) => boardOutput.append(t),
    onError: (err) => {
      if (err.kind === 'stopped') return
      if (session === s) patch({ error: err })
    },
    onStatus: (st) => {
      // An automatic helper retry (ImportError for ssd1306 / ir_rx): start clean.
      if (st === 'uploading' && !ourUpload && session === s) {
        boardOutput.clear()
        patch({ error: null })
      }
    },
    onUnplugged: () => {
      if (session === s) dropSession('unplugged')
    },
  })
  return s
}

/** Connect: remembered port (one click) or Chrome's picker, then detect the chip. */
export async function connectBoard(): Promise<void> {
  const st = boardStore.get()
  if (st.phase !== 'idle') return
  if (!boardSupported()) {
    patch({ message: { kind: 'no-serial', text: NO_WEB_SERIAL_MESSAGE } })
    return
  }
  patch({ phase: 'connecting', message: null, actionError: null })
  const backend = await getBackend()
  let port
  try {
    const remembered = await backend.remembered()
    port = remembered.length ? remembered[remembered.length - 1]! : await backend.pick()
  } catch (err) {
    patch({ phase: 'idle', message: err instanceof NoPortChosenError ? null : { kind: 'other', text: explainBoardError(err) ?? String((err as Error)?.message ?? err) } })
    return
  }
  let transport
  try {
    transport = await backend.open(port)
  } catch (err) {
    const busy = err instanceof PortBusyError
    patch({
      phase: 'idle',
      message: busy
        ? { kind: 'busy', text: PORT_BUSY_MESSAGE }
        : { kind: 'other', text: "The board isn't answering. Unplug it, plug it back in, then click Connect." },
    })
    setConnection({ status: 'disconnected', chipLabel: null })
    return
  }
  const s = makeSession(transport)
  session = s
  boardOutput.clear()
  patch({ upload: 'idle', uploadKey: null, error: null })
  try {
    const boards = profileStore.get().boards
    const { profile, machine } = await s.detectChip<BoardProfile>(boards, { restartProgram: true })
    if (session !== s) return
    if (profile) switchProfile(profile.id)
    patch({
      phase: 'connected',
      chipProfileId: profile?.id ?? null,
      machine,
      message: profile ? null : { kind: 'unknown-chip', text: unknownChipMessage(chipWord(machine)) },
    })
    setConnection({ status: 'connected', chipLabel: profile?.chip ?? null })
  } catch (err) {
    if (session !== s) return
    session = null
    await s.close().catch(() => {})
    patch({
      phase: 'idle',
      message:
        err instanceof ReplTimeoutError
          ? { kind: 'no-micropython', text: NO_MICROPYTHON_MESSAGE }
          : { kind: 'other', text: explainBoardError(err) ?? String((err as Error)?.message ?? err) },
    })
    setConnection({ status: 'disconnected', chipLabel: null })
  }
}

/** Let go of the port (before Set Up My Board). */
export async function disconnectBoard(): Promise<void> {
  const s = session
  if (!s) return
  session = null
  await s.close().catch(() => {})
  dropSession('closed')
}

/** Can this code be uploaded right now? Never run code written for another chip. */
export function canUpload(codeProfileId: string): boolean {
  const s = boardStore.get()
  return !!session && s.phase === 'connected' && s.chipProfileId === codeProfileId && s.upload !== 'uploading' && !s.stopping
}

/** Upload or Stop is running (from the buttons, or the automatic helper re-upload). */
export function boardBusy(): boolean {
  const s = boardStore.get()
  return s.upload === 'uploading' || s.stopping || !!session?.isBusy
}

/** Upload the editor text byte for byte as main.py, copy helpers, run it. */
export async function uploadCode(code: string, helpers: readonly string[], codeProfileId: string, slug: string): Promise<void> {
  const s = session
  if (!s || !canUpload(codeProfileId)) return
  // The automatic helper re-upload may be running: leave its Output alone.
  if (s.isBusy) return
  const before = { upload: boardStore.get().upload, uploadKey: boardStore.get().uploadKey }
  ourUpload = true
  boardOutput.clear()
  patch({ upload: 'uploading', uploadKey: `${codeProfileId}/${slug}`, error: null, actionError: null })
  try {
    await s.upload(code, helpers)
    if (session === s) patch({ upload: 'uploaded' })
  } catch (err) {
    if (session !== s) return
    // Another operation got there first: put the status back as it was.
    if (err instanceof BoardBusyError) {
      patch(before)
      return
    }
    patch({ upload: 'failed', actionError: explainBoardError(err) ?? String((err as Error)?.message ?? err) })
  } finally {
    ourUpload = false
  }
}

/** Stop: Ctrl-C. The session prints "Stopped." into Output. */
export async function stopProgram(): Promise<void> {
  const s = session
  if (!s || boardStore.get().stopping) return
  patch({ stopping: true })
  try {
    await s.stop()
    if (session === s) patch({ upload: 'stopped', actionError: null })
  } catch (err) {
    if (err instanceof BoardBusyError || session !== s) return
    patch({ actionError: explainBoardError(err) ?? String((err as Error)?.message ?? err) })
  } finally {
    // Only this call set the flag (a second click returned above).
    if (session === s) patch({ stopping: false })
  }
}

export function clearBoardError(): void {
  patch({ error: null })
}

export function dismissProfileSwitch(): void {
  patch({ profileSwitch: null })
}

/**
 * Set Up My Board. Shows Chrome's picker first (needs the click), then lets go
 * of any Connect session on the port, then flashes. Returns null if he closed
 * the picker.
 */
export async function setUpMyBoard(onProgress: (p: SetUpProgress) => void): Promise<SetUpResult<BoardProfile> | null> {
  // Never close the port under an Upload or Stop (esptool could not open it either).
  if (boardStore.get().phase === 'setup' || boardStore.get().phase === 'connecting' || boardBusy()) return null
  const backend = await getBackend()
  let port
  try {
    port = await backend.pick()
  } catch (err) {
    if (err instanceof NoPortChosenError) return null
    throw err
  }
  await disconnectBoard()
  patch({ phase: 'setup', message: null })
  try {
    const r = await backend.setUp(port, profileStore.get().boards, onProgress)
    if (r.ok) switchProfile(r.profile.id)
    return r
  } finally {
    patch({ phase: 'idle' })
  }
}

/** Re-render on Output changes (at most once per frame). */
export function useBoardOutput(): { lines: string[]; series: number[] } {
  const [, setTick] = useState(0)
  useEffect(() => {
    let frame = 0
    const unsub = boardOutput.subscribe(() => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        setTick((t) => t + 1)
      })
    })
    return () => {
      unsub()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])
  return { lines: boardOutput.lines(), series: boardOutput.series() }
}
