import { useEffect, useState } from 'react'
import { fetchJson, fetchText } from '../lib/content'
import type { BoardProfile, Project, SiteContent } from '../lib/types'
import { createStore, useStore } from './store'
import { initProfiles, profileStore, useProfile } from './profile'

interface ContentState {
  site: SiteContent | null
  error: string | null
}

export const contentStore = createStore<ContentState>({ site: null, error: null })

/** Load site.json and boards.json once at startup. */
export async function loadCoreContent(): Promise<void> {
  try {
    const [site, boards] = await Promise.all([
      fetchJson<SiteContent>('site.json'),
      fetchJson<BoardProfile[]>('boards.json'),
    ])
    initProfiles(boards)
    contentStore.set({ site, error: null })
  } catch (e) {
    contentStore.set({ site: null, error: e instanceof Error ? e.message : String(e) })
  }
}

export const useContent = () => useStore(contentStore)

/** Site content. Only call inside the app once loaded (App renders after load). */
export function useSite(): SiteContent {
  const { site } = useStore(contentStore)
  if (!site) throw new Error('site.json not loaded')
  return site
}

export const projectsPath = (profileId: string) => `boards/${profileId}/projects.json`

/** Projects for the current board profile. null while loading. */
export function useProjects(): { projects: Project[] | null; error: string | null } {
  const profile = useProfile()
  const [state, setState] = useState<{ id: string | null; projects: Project[] | null; error: string | null }>({
    id: null,
    projects: null,
    error: null,
  })
  useEffect(() => {
    if (!profile) return
    let alive = true
    fetchJson<Project[]>(projectsPath(profile.id))
      .then((projects) => alive && setState({ id: profile.id, projects, error: null }))
      .catch((e) => alive && setState({ id: profile.id, projects: [], error: String(e) }))
    return () => {
      alive = false
    }
  }, [profile?.id])
  if (!profile || state.id !== profile.id) return { projects: null, error: null }
  return { projects: state.projects, error: state.error }
}

/**
 * Projects that exist for the default (kit) board but not yet for the current
 * one. Empty on the default board. Shown greyed out as "Not ready for your board yet".
 */
export function useNotReadyProjects(): Project[] {
  const profile = useProfile()
  const { projects } = useProjects()
  const boards = useStore(profileStore).boards
  const defaultId = boards.find((b) => b.default)?.id
  const [defaults, setDefaults] = useState<Project[]>([])
  useEffect(() => {
    if (!defaultId || !profile || profile.id === defaultId) {
      setDefaults([])
      return
    }
    let alive = true
    fetchJson<Project[]>(projectsPath(defaultId))
      .then((list) => alive && setDefaults(list))
      .catch(() => alive && setDefaults([]))
    return () => {
      alive = false
    }
  }, [defaultId, profile?.id])
  if (!projects || !profile || profile.id === defaultId) return []
  const have = new Set(projects.map((p) => p.slug))
  return defaults.filter((p) => !have.has(p.slug))
}

/** Text of a content file (code, svg). null while loading. */
export function useContentText(path: string | null): { text: string | null; error: string | null } {
  const [state, setState] = useState<{ path: string | null; text: string | null; error: string | null }>({
    path: null,
    text: null,
    error: null,
  })
  useEffect(() => {
    if (!path) return
    let alive = true
    fetchText(path)
      .then((text) => alive && setState({ path, text, error: null }))
      .catch((e) => alive && setState({ path, text: null, error: String(e) }))
    return () => {
      alive = false
    }
  }, [path])
  if (state.path !== path) return { text: null, error: null }
  return { text: state.text, error: state.error }
}
