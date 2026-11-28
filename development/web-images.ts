// Web copies of the print-master images in content/images/*.png.
//
// The masters are up to 1600 px PNGs (~27 MB in total). The site only ever
// serves WebP copies made here, sized to about 2x the largest size each picture
// is shown at. The masters are never modified.
//
// Used by vite.config.ts: the build writes the copies into dist/content/images/,
// and the dev server makes them on request. Both keep converted files in
// .cache/web-images/ (gitignored) and redo one only when its master changes.

import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Longest side (px) of each web copy. How these were worked out (CSS px x 2):
 * - esp32_hero: Home shows it at most max-w-3xl (768 px) wide.
 * - esp32: Start Here shows it up to 320 px tall, and every wiring map has it
 *   274 of 600 units tall; a map can be ~1600 px wide (about 370 px tall board).
 * - usb: Start Here step 3 shows it in a 320 px column.
 * - everything else: part cards (144 to 160 px tall) and the small part
 *   pictures in wiring maps (134 of 600 units, about 180 px at the widest).
 */
const LONGEST_SIDE: Record<string, number> = {
  esp32_hero: 1536,
  esp32: 768,
  usb: 640,
}
const DEFAULT_LONGEST_SIDE = 512
const QUALITY = 82

export const WEB_IMAGE_EXT = '.webp'

export function longestSideFor(name: string): number {
  return LONGEST_SIDE[name] ?? DEFAULT_LONGEST_SIDE
}

/** "esp32.png" -> "esp32.webp" */
export function webNameFor(masterName: string): string {
  return masterName.replace(/\.png$/i, WEB_IMAGE_EXT)
}

function isFresh(out: string, master: string): boolean {
  if (!fs.existsSync(out)) return false
  return fs.statSync(out).mtimeMs >= fs.statSync(master).mtimeMs
}

/**
 * Make (or reuse) the WebP copy of one master PNG. Returns the cached file's path.
 * The cache name includes the size and quality, so changing either remakes it.
 */
export async function ensureWebImage(masterPath: string, cacheDir: string): Promise<string> {
  const name = path.basename(masterPath, path.extname(masterPath))
  const side = longestSideFor(name)
  const out = path.join(cacheDir, `${name}-${side}-q${QUALITY}${WEB_IMAGE_EXT}`)
  if (isFresh(out, masterPath)) return out
  fs.mkdirSync(cacheDir, { recursive: true })
  const tmp = `${out}.${process.pid}.tmp`
  await sharp(masterPath)
    .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: QUALITY, effort: 5 })
    .toFile(tmp)
  fs.renameSync(tmp, out)
  return out
}

/** App icons for the web manifest, cut from the hero render (navy background, square). */
export const ICON_SIZES = [192, 512] as const

export async function ensureIcon(heroPath: string, cacheDir: string, size: number): Promise<string> {
  const out = path.join(cacheDir, `icon-${size}.png`)
  if (isFresh(out, heroPath)) return out
  fs.mkdirSync(cacheDir, { recursive: true })
  const tmp = `${out}.${process.pid}.tmp`
  await sharp(heroPath).resize(size, size, { fit: 'cover' }).png({ compressionLevel: 9 }).toFile(tmp)
  fs.renameSync(tmp, out)
  return out
}
