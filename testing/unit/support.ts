import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(here, '..', '..')
export const fixturesDir = path.join(here, 'fixtures')

export function fixture(rel: string): string {
  return readFileSync(path.join(fixturesDir, rel), 'utf8')
}

export function repoFile(rel: string): Buffer {
  return readFileSync(path.join(repoRoot, rel))
}

export interface WasmStep {
  label: string
  sent: string
  got: string
}

/** Real raw-REPL transcript from MicroPython v1.29 (webassembly port). */
export function wasmTranscript(): Record<string, WasmStep> {
  const steps = JSON.parse(fixture('raw-repl-wasm-v1.29.0.json')) as WasmStep[]
  return Object.fromEntries(steps.map((s) => [s.label, s]))
}

export const toCRLF = (s: string) => s.replace(/\r?\n/g, '\r\n')

export interface Profile {
  id: string
  chip: string
  firmware: string
  flashOffset: string
  detect: { esptool: string; uname: string }
}

export function profiles(): Profile[] {
  return JSON.parse(repoFile('content/boards.json').toString('utf8')) as Profile[]
}
