import type { BoardProfile } from '../lib/types'
import { createStore, readLocalString, useStore, writeLocal } from './store'

// Which board profile (chip) the guide shows. Everything board-specific
// (projects, maps, wire steps, code, pin cheat sheet, footnotes) follows it.

const KEY = 'inventor-studio:profile'

interface ProfileState {
  boards: BoardProfile[]
  profileId: string | null
}

export const profileStore = createStore<ProfileState>({ boards: [], profileId: null })

/** Called once boards.json is loaded. Precedence: ?board= (not saved), then localStorage, then default. */
export function initProfiles(boards: BoardProfile[]): void {
  const valid = (id: string | null) => (id && boards.some((b) => b.id === id) ? id : null)
  let fromQuery: string | null = null
  try {
    fromQuery = new URLSearchParams(window.location.search).get('board')
  } catch {
    /* ignore */
  }
  const id =
    valid(fromQuery) ??
    valid(readLocalString(KEY)) ??
    boards.find((b) => b.default)?.id ??
    boards[0]?.id ??
    null
  profileStore.set({ boards, profileId: id })
}

/** Switch to a profile by id (e.g. 'esp32c3'). Returns false for an unknown id. Remembered in localStorage. */
export function setProfile(id: string): boolean {
  const { boards } = profileStore.get()
  if (!boards.some((b) => b.id === id)) return false
  writeLocal(KEY, id)
  profileStore.set((s) => (s.profileId === id ? s : { ...s, profileId: id }))
  return true
}

/** Current profile, or undefined before boards.json has loaded. */
export function getProfile(): BoardProfile | undefined {
  const { boards, profileId } = profileStore.get()
  return boards.find((b) => b.id === profileId)
}

/** Find a profile by chip detection strings. Checks S3/C3/C6 before plain ESP32. */
export function findProfileByDetect(kind: 'esptool' | 'uname', value: string): BoardProfile | undefined {
  const boards = [...profileStore.get().boards].sort((a, b) => b.detect[kind].length - a.detect[kind].length)
  const v = value.toUpperCase()
  return boards.find((b) => v.includes(b.detect[kind].toUpperCase()))
}

export function useProfile(): BoardProfile | undefined {
  const s = useStore(profileStore)
  return s.boards.find((b) => b.id === s.profileId)
}

export function useBoards(): BoardProfile[] {
  return useStore(profileStore).boards
}
