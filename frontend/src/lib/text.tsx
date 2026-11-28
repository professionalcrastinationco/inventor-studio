import { Fragment, type ReactNode } from 'react'
import type { InventoryItem, InventoryPage, Wire, WireTarget } from './types'

/** Render content text verbatim; only **bold** is markup. */
export function Rich({ text }: { text: string }): ReactNode {
  const pieces = text.split(/(\*\*.+?\*\*)/g)
  return (
    <>
      {pieces.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
          <strong key={i} className="font-bold text-ink">
            {p.slice(2, -2)}
          </strong>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

/** Strip **bold** markers, for plain strings (aria labels etc). */
export const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1')

/**
 * Display only: glue a count to its value ("1 × 100 Ω", "220 Ω") with non-breaking
 * spaces, so a line never ends on "1 ×". The words themselves are unchanged.
 */
export const keepTogether = (text: string) =>
  text
    .replace(/(\d) × (\d)/g, '$1 × $2')
    .replace(/(\d) (Ω|kΩ|V|mA)/g, '$1 $2')
    .replace(/(\d)-([a-z])/g, '$1‑$2') // "5-hole" never splits at its hyphen

/** True when a level-up's text names code to type (it uses **bold**). */
export const changesCode = (how: string) => /\*\*.+?\*\*/.test(how)

/** "220 Ω resistor → Red LED, + leg (the long one)" */
export function targetText(t: WireTarget): string {
  return `${t.resistor ? `${t.resistor} → ` : ''}${t.part}, ${t.leg}`
}

/** "D13 → 220 Ω resistor → Red LED, + leg (the long one)"; several targets are joined with "and". */
export function wireSentence(w: Wire): string {
  return `${w.from} → ${w.to.map(targetText).join(' and ')}`
}

export const isGroundWire = (w: Wire, index: number, all: Wire[]) =>
  String(w.net) === 'gnd' || (index === all.length - 1 && !!w.note)

// ---- Parts: match project part names to inventory pictures (a lookup, no AI) ----

const COLORS = ['red', 'yellow', 'green', 'blue', 'white']

function keysFor(item: InventoryItem): string[] {
  const base = item.name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .trim()
  const keys = new Set<string>([base])
  if (base.endsWith('s')) keys.add(base.slice(0, -1))
  if (base.endsWith(' board') && base !== 'breadboard') keys.add(base.replace(/ board$/, ''))
  return [...keys].filter((k) => k.length > 2)
}

export function matchPartImages(part: string, inventory: InventoryPage[]): InventoryItem[] {
  const p = part.toLowerCase()
  const items = inventory.flatMap((pg) => pg.groups.flatMap((g) => g.items))
  const found: InventoryItem[] = []
  for (const item of items) {
    const name = item.name.toLowerCase()
    const color = COLORS.find((c) => name === `${c} led`)
    let hit = false
    if (color) {
      // "Red, yellow and green LEDs" -> each colour; but not the "RGB LED"
      hit = /\bleds?\b/.test(p) && !p.includes('rgb') && new RegExp(`\\b${color}\\b`).test(p)
    } else {
      hit = keysFor(item).some((k) => p.includes(k))
    }
    if (hit && !found.includes(item)) found.push(item)
  }
  return found.slice(0, 3)
}

/** Parts every project has: not a good picture for a project card. */
const GENERIC_PICTURES = ['images/esp32.png', 'images/usb.png', 'images/breadboard.png', 'images/jumpers.png', 'images/dupont.png', 'images/res.png']

/** The picture on a project card: its `image` if set, else the first special part it uses (a lookup, no AI). */
export function projectImage(project: { image?: string; parts: string[] }, inventory: InventoryPage[]): string {
  if (project.image) return project.image
  for (const part of project.parts) {
    const hit = matchPartImages(part, inventory).find((it) => !GENERIC_PICTURES.includes(it.image))
    if (hit) return hit.image
  }
  return 'images/esp32.png'
}

/** Short wire name for the list under Build: "D13 Red", "Blue GND rail". */
export function wireLabel(w: Wire): string {
  const from = w.from.replace(/\s*\(.*\)$/, '')
  if (String(w.net) === 'gnd') return w.from
  const first = w.to[0]
  return first ? `${from} ${first.part}` : from
}
