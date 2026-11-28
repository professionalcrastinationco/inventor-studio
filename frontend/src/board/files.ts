/**
 * Files on the board, through the raw REPL.
 *
 * writeFile sends the bytes base64-encoded in ~256-byte chunks and decodes
 * them on the board with ubinascii.a2b_base64, so the file lands byte for byte:
 * no headers, no newline changes, nothing added or removed.
 */

import { RemoteError, type RawRepl } from './rawRepl'

export const DEFAULT_FILE_CHUNK = 256

const enc = new TextEncoder()

/** Python string literal for an ASCII-ish path. JSON escapes are valid Python escapes. */
export function pyStr(s: string): string {
  return JSON.stringify(s)
}

/** Base64 of bytes, without relying on Node's Buffer. */
export function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** "ir_rx/nec.py" -> ["ir_rx"]; "a/b/c.py" -> ["a", "a/b"]; "main.py" -> []. */
export function parentDirs(path: string): string[] {
  const parts = path.replace(/^\/+/, '').split('/').slice(0, -1)
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) out.push(parts.slice(0, i + 1).join('/'))
  return out
}

/** Create a directory and its parents; existing ones are fine (errno 17, EEXIST). */
export async function makeDirs(repl: RawRepl, dir: string): Promise<void> {
  const all = [...parentDirs(dir + '/x')]
  if (!all.length) return
  const lines = ['import os']
  for (const d of all) {
    lines.push(`try:\n os.mkdir(${pyStr(d)})\nexcept OSError as e:\n if e.errno != 17: raise`)
  }
  await repl.execOrThrow(lines.join('\n'))
}

export interface WriteFileOptions {
  /** Raw bytes per chunk (before base64). Default 256. */
  chunkSize?: number
  onProgress?: (written: number, total: number) => void
}

/**
 * Write a file. A string is encoded as UTF-8 exactly as given (CRLF, tabs and
 * a missing final newline are all kept). Parent directories are created.
 * Must be in the raw REPL.
 */
export async function writeFile(repl: RawRepl, path: string, data: string | Uint8Array, opts: WriteFileOptions = {}): Promise<void> {
  const bytes = typeof data === 'string' ? enc.encode(data) : data
  const chunk = opts.chunkSize ?? DEFAULT_FILE_CHUNK
  const dirs = parentDirs(path)
  if (dirs.length) await makeDirs(repl, dirs[dirs.length - 1]!)
  await repl.execOrThrow(`import ubinascii\n_f=open(${pyStr(path)},'wb')\n_w=_f.write\n_a=ubinascii.a2b_base64`)
  try {
    for (let i = 0; i < bytes.length; i += chunk) {
      const part = bytes.slice(i, Math.min(i + chunk, bytes.length))
      await repl.execOrThrow(`_w(_a('${toBase64(part)}'))`)
      opts.onProgress?.(i + part.length, bytes.length)
    }
    await repl.execOrThrow('_f.close()\ndel _f,_w,_a')
  } catch (err) {
    // Try to close the half-written file so the board is not left holding it.
    try {
      await repl.exec('try:\n _f.close()\nexcept Exception:\n pass')
    } catch {
      /* ignore */
    }
    throw err
  }
  if (bytes.length === 0) opts.onProgress?.(0, 0)
}

/** Read a file back as bytes (handy for checking a write on real hardware). */
export async function readFile(repl: RawRepl, path: string): Promise<Uint8Array> {
  const out = await repl.execOrThrow(
    `import ubinascii\nwith open(${pyStr(path)},'rb') as _f:\n while True:\n  _d=_f.read(192)\n  if not _d: break\n  print(ubinascii.b2a_base64(_d).decode().strip())`,
  )
  const parts = out.split(/\r?\n/).filter((l) => l.length)
  const chunks = parts.map(fromBase64)
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const res = new Uint8Array(total)
  let i = 0
  for (const c of chunks) {
    res.set(c, i)
    i += c.length
  }
  return res
}

/**
 * List a directory with os.listdir. Returns [] if the directory does not exist
 * (errno 2, ENOENT). Must be in the raw REPL.
 */
export async function listDir(repl: RawRepl, dir = ''): Promise<string[]> {
  try {
    const out = await repl.execOrThrow(`import os\nfor _n in os.listdir(${pyStr(dir)}):\n print(_n)`)
    return out.split(/\r?\n/).filter((l) => l.length)
  } catch (err) {
    if (err instanceof RemoteError && /OSError: (\[Errno 2\]|2\b)/.test(err.stderr)) return []
    throw err
  }
}

/** Sizes of files in bytes; -1 for a file that is not there. */
export async function fileSizes(repl: RawRepl, paths: string[]): Promise<Record<string, number>> {
  if (!paths.length) return {}
  const out = await repl.execOrThrow(
    `import os\nfor _p in ${'[' + paths.map(pyStr).join(',') + ']'}:\n try:\n  print(os.stat(_p)[6])\n except OSError:\n  print(-1)`,
  )
  const nums = out.split(/\r?\n/).filter((l) => l.length).map(Number)
  const res: Record<string, number> = {}
  paths.forEach((p, i) => (res[p] = nums[i] ?? -1))
  return res
}
