# Board API (frontend/src/board)

Framework-agnostic TypeScript, no React. Import everything from
`frontend/src/board` (`index.ts` re-exports all modules). Tests:
`npx vitest run` (config: `vitest.config.ts`, only `testing/unit/**/*.test.ts`).

## Call order

### (a) Connect

```ts
if (!hasWebSerial()) show(NO_WEB_SERIAL_MESSAGE)
const remembered = await getRememberedPorts()          // one-click reconnect
const port = remembered[0] ?? await requestPort()      // needs a click; throws NoPortChosenError on cancel
try {
  session = await BoardSession.connect(port, { onOutput, onError, onStatus, onUnplugged })
} catch (e) { if (e instanceof PortBusyError) show(PORT_BUSY_MESSAGE); else throw e }
const { profile, machine } = await session.detectChip(profiles)   // profiles = boards.json
// profile null: unknown chip (machine = raw os.uname().machine). Keep the saved profile.
// Status chip: "Connected · " + profile.chip
```
`detectChip` interrupts any running program and leaves the board at `>>>`.
Pass `{ restartProgram: true }` to run main.py again afterwards.

### (b) Upload

```ts
const out = new OutputBuffer()            // onOutput: (t) => out.append(t)
await session.upload(editorText, project.helpers, { onProgress, onHelperFile })
show('Uploaded!')                          // resolves once main.py has been started
```
Inside: Ctrl-C x2, raw REPL, raw-mode soft reset (clears old pin
interrupts, does not run main.py), write `main.py` byte for byte, copy
missing helpers, Ctrl-B, Ctrl-D (main.py runs), then everything printed goes
to `onOutput`. Tracebacks go to `onError(FriendlyError)` once each:
highlight `err.line`, banner `err.friendly`, small text `err.raw`, link to
Debug Detective, plus the Build tab when `err.link === 'build'`.
An ImportError for a bundled helper is fixed automatically (copy, upload
again once); `onError` fires only if that fails. Note: by then `upload()`
has already resolved and the first ImportError traceback has already gone
to `onOutput`, so clear or ignore it when status goes to `uploading` again.
Throws `BoardBusyError` if another operation is running. After a failure
the status goes back to `connected`.

A `ReplTimeoutError` from `detectChip` right after Connect most likely means
the board has no MicroPython yet: point to **Set Up My Board**.

### (c) Stop

```ts
await session.stop()   // Ctrl-C x2; the KeyboardInterrupt traceback is hidden; onOutput gets "Stopped.\r\n"
```

### (d) Set Up My Board

Close any `BoardSession` on that port first (`await session.close()`), or
the port is busy.
```ts
const port = await requestPort()
const r = await setUpBoard({ port, profiles, onProgress: ({ phase, overall }) => bar(overall) })
if (r.ok) { saveProfile(r.profile.id); show('Your board is ready!') }
else show(r.message)   // reason: 'unknown-chip' | 'cant-connect' | 'port-busy' | 'flash-failed' | 'firmware-missing'
```
Never throws for those cases. Unknown chips are refused before anything is
erased or written.

### (e) Unplug

`onUnplugged()` fires once (from the `disconnect` event or a read error).
Show `UNPLUGGED_MESSAGE` and the grey chip, drop the session, and let the
user click Connect again. Any call in progress rejects with
`BoardUnpluggedError`; `explainBoardError(err)` turns thrown errors into
kid text (unplugged, port busy, board not answering) or null.

## Exports

### transport.ts
- `interface ByteTransport { write(data: Uint8Array): Promise<void>; onData(cb): () => void; onClose(cb: (reason: 'closed'|'unplugged') => void): () => void; close(): Promise<void>; readonly isOpen: boolean }`
- `class WebSerialTransport implements ByteTransport`: `static open(port: SerialPort, { baudRate = 115200, signals?, serial? }): Promise<WebSerialTransport>`, `readonly port`
- `class FakeTransport implements ByteTransport`: `constructor(script: ScriptStep[] | Responder)`, `push(data)`, `pushLater(data, ms)`, `addSteps(...)`, `simulateUnplug()`, `writes`, `writtenText()`, `writtenBytes()`, `remainingSteps`, `responder`
- `hasWebSerial(): boolean`, `getRememberedPorts(serial?): Promise<SerialPort[]>`, `requestPort(serial?, options?): Promise<SerialPort>`
- `mapOpenError(err): Error`, `isPortBusyError(err): boolean`, `toBytes(s)`
- Errors: `BoardUnpluggedError`, `PortBusyError`, `NoPortChosenError`, `NoWebSerialError`

### rawRepl.ts
- `class RawRepl(transport, { timeouts?, chunkSize = 256, chunkDelayMs = 10, interruptDelayMs = 100 })`
  - `interrupt()`, `enter({ softReset? })`, `exec(code, { timeoutMs?, onStdout? }): Promise<{ stdout, stderr }>`,
    `execOrThrow(code): Promise<string>`, `exit()`, `softResetAndRun()`, `discardInput()`, `dispose()`, `isRaw`
- `class StreamReader(transport)`: `readUntil(marker, timeoutMs, step)`, `readBytes(n, timeoutMs, step)`, `discard()`, `peek()`, `dispose()`
- Errors: `ReplTimeoutError { step, waitedFor, received, timeoutMs }`, `ReplProtocolError`, `RemoteError { stdout, stderr }`
- `DEFAULT_TIMEOUTS` (enter 2 s, softReset 6 s, ok 2 s, exec 10 s, leave 1.5 s), `CTRL_A..CTRL_D`, `RAW_REPL_BANNER`, `SOFT_REBOOT`, `FRIENDLY_PROMPT`
- Plain raw REPL only (no raw-paste mode).

### files.ts (all need the raw REPL)
- `writeFile(repl, path, data: string | Uint8Array, { chunkSize = 256, onProgress? })`: UTF-8, byte for byte, creates parent folders
- `readFile(repl, path): Promise<Uint8Array>`, `listDir(repl, dir = ''): Promise<string[]>` ([] if missing), `fileSizes(repl, paths)`, `makeDirs(repl, dir)`
- `parentDirs(path)`, `toBase64`, `fromBase64`, `pyStr`

### helpers.ts
- `HELPER_FILES` (`ssd1306` -> `ssd1306.py`; `ir_rx` -> `ir_rx/__init__.py`, `ir_rx/nec.py`)
- `helpersNeeded(code, listed): string[]`, `importedModules(code)`, `knownHelper(module)`, `filesForHelpers(names)`
- `ensureHelpers(repl, code, listed, fetcher, { force?, onFile? }): Promise<{ needed, copied, alreadyThere }>`: present = in `os.listdir` AND same size
- `type HelperFetcher = (path) => Promise<Uint8Array>`, `fetchHelperFromSite` (fetches `helpers/<path>` relative to the page)

### chips.ts
- `matchEsptoolChip(chipName, profiles)`: pass `loader.chip.CHIP_NAME`; exact match
- `matchUnameMachine(machine, profiles)`: word after the last "with", whole-word match; S3/C3/C6 before ESP32
- `byDetectPriority(profiles, key)`, `interface BoardProfileLike`

### errors.ts
- `parseError(output, { mainFile = 'main.py' }): FriendlyError | null` (last complete traceback)
- `FriendlyError { line, kind, friendly, raw, link, type, message, name?, helper?, errno? }`
- `kind`: `indentation | syntax | name | import | part-not-answering | stopped | other`
- Messages: `UNPLUGGED_MESSAGE`, `PORT_BUSY_MESSAGE`, `BOOT_BUTTON_MESSAGE`, `STOPPED_MESSAGE`, `NO_WEB_SERIAL_MESSAGE`, `unknownChipMessage(chip)`, `friendlyText`
- Not in the brief (my wording, change if wanted): `friendlyText.other` / `otherWithLine` for errors the brief does not list, the "board isn't answering" text in `explainBoardError`, and `FIRMWARE_MISSING_MESSAGE` in flasher.ts. `flash-failed` reuses the BOOT button message.

### outputBuffer.ts
- `class OutputBuffer({ maxLines = 500, maxPoints = 200, hideBoardNoise = true })`: `append(text)`, `appendLine(line)`, `lines()`, `text()`, `series()`, `clear()`, `subscribe(cb)`
- `extractNumber(line)`, `isBoardNoise(line)` (hides `MPY: soft reboot`, the banner, `>>>`)

### uploader.ts
- `class BoardSession(transport, opts)`, `static connect(port, opts, openOpts?)`
  - `detectChip(profiles, { restartProgram? })`, `upload(code, helpers, opts?)`, `stop()`, `close()`, `status`, `isBusy`, `repl`
  - opts: `onOutput`, `onError`, `onStatus('connected'|'working'|'uploading'|'running'|'unplugged'|'closed')`, `onUnplugged`, `fetchHelper`, `autoRetryHelpers = true`, `repl`
- `explainBoardError(err): string | null`, `BoardBusyError`

### flasher.ts
- `setUpBoard({ port, profiles, fetchFirmware?, onProgress?, onLog?, baudRates = [460800, 115200], deps? }): Promise<SetUpResult>`
- `firmwarePath(profile)` -> `firmware/<firmware>-20260824-v1.29.0.bin`, `fetchFirmwareFromSite`, `parseOffset`, `FIRMWARE_BUILD`, `loadEsptoolDeps()` (the real esptool-js lives in `esptoolDeps.ts`, loaded only when Set Up My Board runs, and is deliberately not re-exported from `index.ts` so it stays out of the main bundle)
- esptool-js 0.7.1 facts: chip family is `loader.chip.CHIP_NAME` (main() returns a description with package and revision); `writeFlash` data must be a `Uint8Array`; we write with flash mode/freq/size `keep`, `compress: true`, and call `eraseFlash()` only when the stub is running (`erased` in the result says if it ran).

### fakeBoard.ts
- `class FakeBoard({ machine?, files?, runMain?, latencyMs? })`: a pretend board on a `FakeTransport` (`board.transport`) for tests, demos and Playwright. It understands only the commands this module sends. `files`, `dirs`, `commands`, `softResets`, `running`, `print(text)`.
