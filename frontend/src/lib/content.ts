// Every content URL goes through here. Content is fetched at runtime from
// /content (served by the Vite plugin in dev, copied into dist at build).

const BASE = import.meta.env.BASE_URL || './'

/** URL for a file inside the content pack, e.g. contentUrl('site.json'). */
export function contentUrl(path: string): string {
  return `${BASE}content/${path.replace(/^\/+/, '')}`
}

/**
 * URL for a content image, e.g. imageUrl('images/esp32.png') -> .../images/esp32.webp.
 * Content files name the PNG print masters; the site only serves their WebP
 * web copies (made at build time, or on request by the dev server). See
 * development/web-images.ts.
 */
export function imageUrl(path: string): string {
  return contentUrl(path.replace(/\.png$/i, '.webp'))
}

/**
 * Resolve a href found inside a content file (like an SVG's
 * "../../../images/x.png") into a content-relative path ("images/x.png").
 * Returns null when it points outside the content pack.
 */
export function resolveContentPath(fromFile: string, href: string): string | null {
  const fake = 'https://content.invalid/content/'
  const url = new URL(href, fake + fromFile)
  if (url.origin !== 'https://content.invalid' || !url.pathname.startsWith('/content/')) return null
  return decodeURIComponent(url.pathname.slice('/content/'.length))
}

const cache = new Map<string, Promise<unknown>>()

function load<T>(path: string, kind: 'json' | 'text'): Promise<T> {
  const key = `${kind}:${path}`
  let p = cache.get(key) as Promise<T> | undefined
  if (!p) {
    p = fetch(contentUrl(path)).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`)
      return (kind === 'json' ? r.json() : r.text()) as Promise<T>
    })
    p.catch(() => cache.delete(key))
    cache.set(key, p)
  }
  return p
}

export const fetchJson = <T>(path: string) => load<T>(path, 'json')
export const fetchText = (path: string) => load<string>(path, 'text')
