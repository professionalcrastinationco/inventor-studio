/**
 * Helper libraries the projects import (copied to the board on Upload when missing).
 * The files live in frontend/public/helpers/ and are fetched relative to the page.
 */

import type { RawRepl } from './rawRepl'
import { fileSizes, listDir, parentDirs, writeFile } from './files'

/** Helper name -> files on the board (same relative paths under public/helpers/). */
export const HELPER_FILES: Record<string, string[]> = {
  ssd1306: ['ssd1306.py'],
  ir_rx: ['ir_rx/__init__.py', 'ir_rx/nec.py'],
}

export type HelperFetcher = (path: string) => Promise<Uint8Array>

/** Is this a helper we can copy? (`ir_rx.nec` counts as `ir_rx`.) */
export function knownHelper(moduleName: string): string | null {
  const root = moduleName.split('.')[0] ?? ''
  return Object.prototype.hasOwnProperty.call(HELPER_FILES, root) ? root : null
}

/** Module names imported by the code (`import a, b.c` and `from x.y import z`), comments ignored. */
export function importedModules(code: string): string[] {
  const found = new Set<string>()
  for (const rawLine of code.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, '')
    for (const stmt of line.split(';')) {
      const s = stmt.trim()
      let m = /^from\s+([A-Za-z_][\w.]*)\s+import\b/.exec(s)
      if (m) {
        found.add(m[1]!)
        continue
      }
      m = /^import\s+(.+)$/.exec(s)
      if (m) {
        for (const part of m[1]!.split(',')) {
          const name = part.trim().split(/\s+/)[0]
          if (name && /^[A-Za-z_][\w.]*$/.test(name)) found.add(name)
        }
      }
    }
  }
  return [...found]
}

/** Which helpers this code needs: from its imports plus the project's `helpers` list. */
export function helpersNeeded(code: string, listed: readonly string[] = []): string[] {
  const out = new Set<string>()
  for (const h of listed) if (knownHelper(h)) out.add(knownHelper(h)!)
  for (const mod of importedModules(code)) {
    const h = knownHelper(mod)
    if (h) out.add(h)
  }
  return Object.keys(HELPER_FILES).filter((h) => out.has(h))
}

/** Files for a list of helper names, in a stable order. */
export function filesForHelpers(names: readonly string[]): string[] {
  return names.flatMap((n) => HELPER_FILES[n] ?? [])
}

/** Default fetcher: `helpers/<path>` relative to the page (works offline once cached). */
export const fetchHelperFromSite: HelperFetcher = async (path) => {
  const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/'
  const res = await fetch(new URL(`helpers/${path}`, base))
  if (!res.ok) throw new Error(`Could not load helper file helpers/${path} (${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

export interface EnsureHelpersResult {
  needed: string[]
  copied: string[]
  alreadyThere: string[]
}

/**
 * Copy the helper files this code needs that are missing on the board.
 * A file counts as present when os.listdir shows it AND its size matches ours
 * (so a half-copied file from an unplug mid-upload is fixed next time).
 * Pass `force` to copy these helpers even if present. Must be in the raw REPL.
 */
export async function ensureHelpers(
  repl: RawRepl,
  code: string,
  listed: readonly string[],
  fetcher: HelperFetcher,
  opts: { force?: readonly string[]; onFile?: (path: string) => void } = {},
): Promise<EnsureHelpersResult> {
  const names = [...new Set([...helpersNeeded(code, listed), ...(opts.force ?? []).filter((h) => knownHelper(h))])]
  const files = filesForHelpers(names)
  const result: EnsureHelpersResult = { needed: files, copied: [], alreadyThere: [] }
  if (!files.length) return result

  const forced = new Set(filesForHelpers(opts.force ?? []))
  // Directory listings, one per folder.
  const dirs = [...new Set(files.map((f) => parentDirs(f).pop() ?? ''))]
  const listing = new Map<string, Set<string>>()
  for (const d of dirs) listing.set(d, new Set(await listDir(repl, d)))
  const listed_ = files.filter((f) => {
    const dir = parentDirs(f).pop() ?? ''
    const base = f.split('/').pop()!
    return listing.get(dir)?.has(base) ?? false
  })
  const contents = new Map<string, Uint8Array>()
  for (const f of files) contents.set(f, await fetcher(f))
  const sizes = await fileSizes(repl, listed_)

  for (const f of files) {
    const present = listed_.includes(f) && sizes[f] === contents.get(f)!.length
    if (present && !forced.has(f)) {
      result.alreadyThere.push(f)
      continue
    }
    opts.onFile?.(f)
    await writeFile(repl, f, contents.get(f)!)
    result.copied.push(f)
  }
  return result
}
