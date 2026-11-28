# Unit test fixtures

Every file here is either REAL (captured from a running MicroPython) or
HAND-BUILT (typed in to match what an ESP32 should print). None of the REAL
captures came from an actual ESP32: no hardware was available.

## REAL

### `tracebacks/*.txt`: MicroPython v1.29.0, unix port, Docker

- Source: Docker image `micropython/unix:latest`, which reported
  `MicroPython v1.29.0 on 2026-09-10`. That is the same version as the bundled
  ESP32 firmware (`v1.29.0`).
- How: each case was written to `main.py` and run as `micropython main.py`,
  capturing stdout and stderr. The script is `tracebacks/_capture-cases.sh`.
  `keyboard_interrupt` was stopped with SIGINT (`timeout -s INT 1`), which
  MicroPython turns into `KeyboardInterrupt`, just like Ctrl-C.
- Line endings are `\n`: these came from a Linux pipe, not a serial port.
  The tests run every case twice: as captured, and with `\n` changed to
  `\r\n` (what a serial REPL sends).
- What they confirm:
  - Compile-time errors have no `, in <module>`: `File "main.py", line 3`.
  - A missing indent after `if True:` is `SyntaxError: invalid syntax`, not
    an IndentationError (`indent_expected`).
  - `unindent doesn't match any outer indent level` reports line 2 for a
    mismatch on line 3 (`indent_unindent`). That is how MicroPython reports it.
  - A missing `)` is reported on the line AFTER it (`syntax_paren`, line 3).
  - `NameError: name 'Led' isn't defined`.
  - `ImportError: no module named 'ssd1306'`, `no module named 'ir_rx'`
    (for `from ir_rx.nec import ...` when the folder is missing),
    `no module named 'ir_rx.nec'` (folder there, file missing), and
    `can't import name sleepy`.
  - `OSError: [Errno 19] ENODEV` and the bare-number shape `OSError: 116`.
  - `oserror_110.txt` says `[Errno 110] ETIMEDOUT` because Linux numbers
    ETIMEDOUT as 110. On the ESP32 it is 116. The parser accepts 19, 116, or
    the names ENODEV / ETIMEDOUT.
  - `KeyboardInterrupt: ` has a trailing space.
  - `error_in_other_module`: frames from another file come after the main.py
    frames; the LAST main.py frame is line 3.

### `raw-repl-wasm-v1.29.0.json`: MicroPython 1.29.0-6, webassembly port

- Source: npm `@micropython/micropython-webassembly-pyscript@1.29.0-6`,
  installed in a temp folder outside the repo (not a project dependency),
  driven byte by byte through `replInit()` / `replProcessChar()`. The driver
  is `_capture-raw-repl-wasm.mjs`.
- It confirms MicroPython's raw REPL framing (from `pyexec.c`) on a
  different port than the ESP32: the `raw REPL; CTRL-B to exit\r\n>`
  banner, `OK`, stdout, `\x04`, stderr, `\x04`, `>`, the Ctrl-B banner, and
  that `binascii.a2b_base64` decodes `°` and `Ω` correctly.
- Differences from a real ESP32: the banner says `JS with Emscripten`, and
  `print()` output ends in `\n` (the ESP32 sends `\r\n`). Tracebacks there
  already use `\r\n`.
- Raw-paste mode (`\x05A\x01`) hung this build, so it was not captured and is
  not used.

### `files-commands/`: the exact Python that files.ts sends, run on MicroPython v1.29.0 (unix port)

- `commands.json` is every raw-REPL command `writeFile`, `makeDirs`,
  `listDir`, `fileSizes` and `readFile` sent in one FakeBoard session
  (a 633-byte `main.py` with CRLF, tabs, `°`, `Ω` and no final newline, plus
  `ir_rx/nec.py`). `run-on-micropython.py` runs those strings one by one with
  `exec()` in a shared namespace (like raw REPL globals) in the Docker image.
- `real-output-unix-v1.29.0.txt` is the REAL result: `MATCH True 633` (the
  file on disk is byte for byte the input), `import ubinascii` and
  `a2b_base64` with a str argument work, creating `ir_rx` twice is fine
  (errno 17 branch), a missing folder gives `OSError [Errno 2] ENOENT`, and
  `os.stat` sizes are right.
- `files.test.ts` checks that files.ts still sends exactly these commands.

## HAND-BUILT

- `hand-built/esp32-run-oserror-116.txt`, `esp32-run-ssd1306-enodev.txt`,
  `esp32-run-stopped.txt`: what an ESP32 should print after a soft reset:
  `MPY: soft reboot`, program output, a traceback, then the
  `MicroPython v1.29.0 on 2026-08-24; Generic ESP32 module with ESP32` banner
  and `>>> `. The traceback lines follow the REAL shapes above; the banner,
  the `MPY: soft reboot` line, the helper file paths and the line numbers
  are typed in.
- `os.uname().machine` strings used in tests (`Generic ESP32 module with
  ESP32`, `Generic ESP32S3 module with ESP32S3`, `ESP32C3 module with
  ESP32C3`, `ESP32C6 module with ESP32C6`): typed in. The unix port has no
  `os.uname()`. Check them on real boards.
- `FakeBoard` (`frontend/src/board/fakeBoard.ts`) uses the REAL raw REPL
  framing above plus the hand-built ESP32 banner and soft reboot line.
