import { useSyncExternalStore } from 'react'

// Tiny hash router (GitHub Pages has no SPA fallback).
//   #/                         Home
//   #/start/3                  Start Here, step 3
//   #/projects                 Projects grid
//   #/project/02-traffic-light/build   Project page + tab
//   #/parts  #/debug  #/bonus

export const TABS = ['gather', 'build', 'code', 'test', 'levelup'] as const
export type TabId = (typeof TABS)[number]

export type Route =
  | { name: 'home' }
  | { name: 'start'; step: number }
  | { name: 'projects' }
  | { name: 'project'; slug: string; tab: TabId }
  | { name: 'parts' }
  | { name: 'debug' }
  | { name: 'bonus' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  switch (parts[0]) {
    case 'start': {
      const n = Number(parts[1])
      return { name: 'start', step: Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1 }
    }
    case 'projects':
      return { name: 'projects' }
    case 'project': {
      const tab = (TABS as readonly string[]).includes(parts[2] ?? '') ? (parts[2] as TabId) : 'gather'
      return parts[1] ? { name: 'project', slug: parts[1], tab } : { name: 'projects' }
    }
    case 'parts':
      return { name: 'parts' }
    case 'debug':
      return { name: 'debug' }
    case 'bonus':
      return { name: 'bonus' }
    default:
      return { name: 'home' }
  }
}

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/'
    case 'start':
      return `#/start/${route.step}`
    case 'project':
      return `#/project/${encodeURIComponent(route.slug)}/${route.tab}`
    default:
      return `#/${route.name}`
  }
}

export function navigate(route: Route): void {
  const h = href(route)
  if (window.location.hash !== h) window.location.hash = h
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getHash = () => window.location.hash

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, getHash)
  return parseHash(hash)
}
