import { createStore, readLocalString, useStore } from './store'

// Saved code edits: one per project AND per board profile, so code written for
// one chip's pins is never shown (or run) on another chip.

const key = (profileId: string, slug: string) => `inventor-studio:code:${profileId}:${slug}`

/** Goes up on every save or clear, so the print sheet re-reads the saved edits. */
const editsVersion = createStore(0)
const bump = () => editsVersion.set((v) => v + 1)
export const useEditsVersion = () => useStore(editsVersion)

/** Open editors register their "save now" here (the auto-save waits 300 ms after typing). */
const flushers = new Set<() => void>()
export function registerEditsFlusher(fn: () => void): () => void {
  flushers.add(fn)
  return () => flushers.delete(fn)
}
/** Save any typing that is still waiting for the auto-save (before print, reload or leaving). */
export function flushPendingEdits(): void {
  flushers.forEach((f) => f())
}

export function loadEdits(profileId: string, slug: string): string | null {
  return readLocalString(key(profileId, slug))
}

export function hasEdits(profileId: string, slug: string): boolean {
  return loadEdits(profileId, slug) !== null
}

/** Save the editor text; the original code means "no edits" (nothing stored). */
export function saveEdits(profileId: string, slug: string, text: string, original: string): void {
  try {
    if (text === original) localStorage.removeItem(key(profileId, slug))
    else localStorage.setItem(key(profileId, slug), text)
  } catch {
    /* storage blocked: edits just won't persist */
  }
  bump()
}

export function clearEdits(profileId: string, slug: string): void {
  try {
    localStorage.removeItem(key(profileId, slug))
  } catch {
    /* ignore */
  }
  bump()
}
