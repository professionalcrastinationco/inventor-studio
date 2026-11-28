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
