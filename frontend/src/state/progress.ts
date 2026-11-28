import { createStore, readLocal, useStore, writeLocal } from './store'

// Progress lives in localStorage. Keyed by project slug, so it is shared by
// every board profile (the nets and slugs are the same on each chip).

const KEY = 'inventor-studio:progress'

export interface Progress {
  startHereDone: boolean
  /** slugs of finished projects */
  projectsDone: string[]
  /** slug -> nets ticked on the Build tab, as strings ("0", "1", "gnd") */
  wiresDone: Record<string, string[]>
}

const EMPTY: Progress = { startHereDone: false, projectsDone: [], wiresDone: {} }

export const progressStore = createStore<Progress>(readLocal(KEY, EMPTY))
progressStore.subscribe(() => writeLocal(KEY, progressStore.get()))

export const useProgress = () => useStore(progressStore)

export function markStartHereDone(): void {
  progressStore.set((p) => (p.startHereDone ? p : { ...p, startHereDone: true }))
}

export function markProjectDone(slug: string): void {
  progressStore.set((p) => (p.projectsDone.includes(slug) ? p : { ...p, projectsDone: [...p.projectsDone, slug] }))
}

export function isProjectDone(slug: string): boolean {
  return progressStore.get().projectsDone.includes(slug)
}

export function setWireDone(slug: string, net: string | number, done: boolean): void {
  const n = String(net)
  progressStore.set((p) => {
    const cur = p.wiresDone[slug] ?? []
    const has = cur.includes(n)
    if (has === done) return p
    const next = done ? [...cur, n] : cur.filter((x) => x !== n)
    return { ...p, wiresDone: { ...p.wiresDone, [slug]: next } }
  })
}

export function clearWires(slug: string): void {
  progressStore.set((p) => {
    if (!p.wiresDone[slug]?.length) return p
    const { [slug]: _gone, ...rest } = p.wiresDone
    return { ...p, wiresDone: rest }
  })
}

/** Wipes Start Here, wires and projects done. (Code edits are stored elsewhere.) */
export function resetProgress(): void {
  progressStore.set({ ...EMPTY, wiresDone: {} })
}
