/**
 * Matching a chip name to a board profile from content/boards.json.
 *
 * Both matchers compare WHOLE names, never substrings, and check the
 * S3/C3/C6 profiles before the plain ESP32 one. That way "ESP32S3" never
 * matches plain ESP32, and look-alikes such as ESP32-S2, ESP32-C61 or
 * ESP32-S31 match nothing (Set Up refuses them instead of flashing the wrong
 * firmware).
 */

/** The fields of a boards.json profile that the board code uses. */
export interface BoardProfileLike {
  id: string
  chip: string
  firmware: string
  flashOffset: string
  detect: { esptool: string; uname: string }
}

/** Profiles with the plain "ESP32" one last. */
export function byDetectPriority<T extends BoardProfileLike>(profiles: readonly T[], key: 'esptool' | 'uname'): T[] {
  const plain = (p: T) => p.detect[key].toUpperCase() === 'ESP32'
  return [...profiles.filter((p) => !plain(p)), ...profiles.filter(plain)]
}

const norm = (s: string) => s.trim().toUpperCase()

/**
 * esptool-js side. Pass `loader.chip.CHIP_NAME` (e.g. "ESP32-S3"): that is the
 * exact family name. The string `ESPLoader.main()` returns is a description
 * ("ESP32-D0WD-V3 (revision v3.1)", "ESP8685 (QFN28) (revision v0.4)"), so
 * do not pass that here.
 */
export function matchEsptoolChip<T extends BoardProfileLike>(chipName: string, profiles: readonly T[]): T | null {
  const name = norm(chipName)
  for (const p of byDetectPriority(profiles, 'esptool')) {
    if (norm(p.detect.esptool) === name) return p
  }
  return null
}

/**
 * MicroPython side. `os.uname().machine` looks like
 * "Generic ESP32S3 module with ESP32S3" or "ESP32C3 module with ESP32C3".
 * We use the word after the last "with" when there is one, otherwise each
 * whole word, and compare it to `detect.uname` exactly.
 */
export function matchUnameMachine<T extends BoardProfileLike>(machine: string, profiles: readonly T[]): T | null {
  const text = machine.trim()
  const withMatch = /\bwith\s+([A-Za-z0-9_-]+)\s*$/i.exec(text)
  const tokens = withMatch ? [withMatch[1]!] : text.split(/[^A-Za-z0-9_-]+/).filter(Boolean)
  const ordered = byDetectPriority(profiles, 'uname')
  for (const p of ordered) {
    const want = norm(p.detect.uname)
    if (tokens.some((t) => norm(t) === want)) return p
  }
  return null
}
