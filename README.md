# Inventor Studio

A guided manual and code uploader for the ELEGOO ESP-32 Super Starter Kit, made
for a young inventor. The site walks him through 12 projects: gather the parts, wire
them one wire at a time, upload the code to the board over USB, test it, then
level up. It talks to the board straight from Chrome or Edge (Web Serial), works
offline after the first visit, and has no backend, accounts or analytics.

Live site: **https://grey.justonedone.com** (printed on a postcard in the gift
box, so this address must never change).

The project text, wiring maps and code are AI-written and have not been tested
on a real ESP32 yet. See `HARDWARE_TEST.md`.

## Run It Locally

You need Node 22.

```bash
npm install
npm run dev          # http://localhost:20030
```

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Type check, then build the site into `dist/` |
| `npm run preview` | Serve the built `dist/` on port 20030 |
| `npx vitest run` | Unit tests (board code, error messages, flasher) |
| `npx playwright test` | Browser tests against the dev server (starts it if needed) |
| `SCREENSHOTS=1 npx playwright test` | Same, plus screenshots and print PDFs into `.0/SCREENSHOTS/` |
| `npm run test:offline` | Builds the site, serves it on port 20031 and checks it works offline (service worker) |

The service worker only exists in the built site, never in `npm run dev`.

## Folder Layout

```
content/                 Everything the kid reads (the "content pack")
  site.json              Text shared by all boards
  boards.json            The 4 supported chips (firmware name, flash offset, pins)
  boards/<id>/           Per chip: projects.json, maps/*.svg, code/*.py
  maps/                  Breadboard and placement diagrams
  images/*.png           Print-quality part pictures (never served as is)
frontend/                The React app (index.html, src/, public/)
  public/firmware/       MicroPython .bin files + licence
  public/helpers/        Helper files copied to the board (ssd1306, ir_rx) + licences
  public/CNAME           Custom domain for GitHub Pages
development/             Build helpers (web image copies)
testing/unit/            Vitest unit tests and recorded serial transcripts
testing/e2e/             Playwright tests (dev server)
testing/e2e-offline/     Playwright offline test (built site)
.github/workflows/       GitHub Pages deploy
.0/                      Project notes and screenshots (not part of the app)
```

## Images

`content/images/*.png` are print masters (about 27 MB). The build makes WebP
copies sized to about twice the largest size each picture is shown at (about
0.6 MB in total) and the site serves only those. The masters are never changed.
The sizes live in `development/web-images.ts`. Converted files are cached in
`.cache/web-images/` (gitignored, safe to delete).

## Offline

`vite-plugin-pwa` builds a service worker that stores the whole site on the
first visit: the app, all content for all four boards, the images, fonts,
helper files and all four firmware files (about 10 MB). Updates are automatic:
when a new version is deployed, the next visit downloads it in the background
and switches to it. The page reloads itself only when nothing would be lost:
the board is not connected, nothing is uploading and the Code tab is not open.
Otherwise the new version loads on the next safe page change or the next visit.
Typing that has not been auto-saved yet is saved before any reload.

## Bundled Third-Party Files

| File | Version | Source | Size (bytes) | sha256 | Licence |
|---|---|---|---|---|---|
| `frontend/public/firmware/ESP32_GENERIC-20260824-v1.29.0.bin` | MicroPython v1.29.0 | https://micropython.org/resources/firmware/ESP32_GENERIC-20260824-v1.29.0.bin | 1790544 | `e67ad6015a0a504c1fec9aa9bbf589d0432ed28e62546f4f8dd8a147f8bd95f6` | MIT |
| `frontend/public/firmware/ESP32_GENERIC_S3-20260824-v1.29.0.bin` | MicroPython v1.29.0 | https://micropython.org/resources/firmware/ESP32_GENERIC_S3-20260824-v1.29.0.bin | 1783296 | `1dd9dcd27ba2d6a1cb7f7b49a063f46d3d807d68b0151161233920228285e300` | MIT |
| `frontend/public/firmware/ESP32_GENERIC_C3-20260824-v1.29.0.bin` | MicroPython v1.29.0 | https://micropython.org/resources/firmware/ESP32_GENERIC_C3-20260824-v1.29.0.bin | 1754736 | `bf72ed9eb88ad3a8f49d02c3d371f9ea34c90a8a303aeb9e324d8efd4a2a655a` | MIT |
| `frontend/public/firmware/ESP32_GENERIC_C6-20260824-v1.29.0.bin` | MicroPython v1.29.0 | https://micropython.org/resources/firmware/ESP32_GENERIC_C6-20260824-v1.29.0.bin | 1967664 | `3688ba4e2c3949e639f5772e99fdb0efa1258b162a496133f78c108434195c89` | MIT |
| `frontend/public/helpers/ssd1306.py` | micropython-lib, master | https://raw.githubusercontent.com/micropython/micropython-lib/master/micropython/drivers/display/ssd1306/ssd1306.py | 4922 | `b9f5331c75297774bced61bdfd12c37d4363336d064d7cf58967c88d807efbe5` | MIT |
| `frontend/public/helpers/ir_rx/__init__.py` | Peter Hinch's micropython_ir, master | https://raw.githubusercontent.com/peterhinch/micropython_ir/master/ir_rx/__init__.py | 2420 | `ed97df88487c245670289c01c2b9e5b2924a955d4368d57ec03d37c9cbd18fad` | MIT |
| `frontend/public/helpers/ir_rx/nec.py` | Peter Hinch's micropython_ir, master | https://raw.githubusercontent.com/peterhinch/micropython_ir/master/ir_rx/nec.py | 3075 | `22d9db770f3de7751e7cd51d092c2527660a738e2a633d2cbc8df5e7c27786a1` | MIT |
| esptool-js (npm package, bundled into the build) | 0.7.1 | https://github.com/espressif/esptool-js | (in the JS bundle) | (see `package-lock.json`) | Apache-2.0 |

Licence files: `frontend/public/firmware/MICROPYTHON_LICENSE`,
`frontend/public/helpers/MICROPYTHON_LIB_LICENSE`,
`frontend/public/helpers/MICROPYTHON_IR_LICENSE`. esptool-js's licence is in
`node_modules/esptool-js/LICENSE`. The helper files import nothing beyond
MicroPython's built-in modules (`machine`, `array`, `utime`, `micropython`,
`framebuf`) and each other.

### Flash Offsets

From `content/boards.json`:

| Board | Firmware | Flash offset |
|---|---|---|
| `esp32` (the kit, default) | `ESP32_GENERIC` | `0x1000` |
| `esp32s3` | `ESP32_GENERIC_S3` | `0x0` |
| `esp32c3` | `ESP32_GENERIC_C3` | `0x0` |
| `esp32c6` | `ESP32_GENERIC_C6` | `0x0` |

When you update the firmware, re-check each offset against that board's
download page on https://micropython.org/download/ (for example
https://micropython.org/download/ESP32_GENERIC/).

### Updating the Firmware

1. Download the four new `.bin` files from micropython.org into
   `frontend/public/firmware/`, keeping their official names
   (`<BUILD>-<date>-v<version>.bin`), and delete the old ones.
2. Change the one constant `FIRMWARE_BUILD` in `frontend/src/board/flasher.ts`
   (for example `'20260824-v1.29.0'`).
3. Re-check the flash offsets (above), update the table in this README, then run
   `npx vitest run`, `npm run build` and `npm run test:offline`.

## Adding a Project

No app code changes are needed. For each board profile you want it on
(`esp32`, `esp32s3`, `esp32c3`, `esp32c6`):

1. Add an entry to `content/boards/<id>/projects.json`, with the same fields as
   the others (`number`, `slug`, `title`, `goal`, `parts`, `buildTips`, `map`,
   `wires`, `code`, `whatShouldHappen`, `whyItWorks`, `levelUps`, `didntWork`,
   `helpers`, `pins`).
2. Add the program as `content/boards/<id>/code/NN-slug.py`.
3. Add the wiring map as `content/boards/<id>/maps/NN-slug.svg`. Every wire is a
   `<g class="net" data-net="N">`, and its pin label and resistor label are
   `<text data-net="N">`. Ground wires use `data-net="gnd"`. The project's
   `wires` list must name the same nets in the same order (`wires[i].net`
   matches `data-net`), because the Build tab highlights one net per step.
   Pictures inside the map link to `../../../images/<part>.png` (the build
   swaps in the WebP copies by itself).

A project may ship for the default board (`esp32`) only. On the other boards
its card then shows greyed out with "Not ready for your board yet", and opening
it says the same.

Optional: add `"addedOn": "2027-03-01"` (a date) to a project, and it shows a
**New!** badge on its card and page for 30 days after that date.

New content files are picked up by the offline cache automatically on the next
build.

## Deployment

`.github/workflows/deploy.yml` runs on every push to `main`: `npm ci`, unit
tests, `npm run build`, then publishes `dist/` to GitHub Pages with the official
`configure-pages`, `upload-pages-artifact` and `deploy-pages` actions. The
`CNAME` file (`grey.justonedone.com`) is copied to the root of `dist/`. The site
uses relative paths (`base: './'`) and hash routes (`#/project/...`), so it
works at the domain root with no server setup.

One-time setup still to do:

1. Push the code to `main` on GitHub (repo `inventor-studio`, public).
2. In the repo: Settings > Pages > Build and deployment > Source: **GitHub
   Actions**.
3. DNS: add a CNAME record `grey` pointing to
   `professionalcrastinationco.github.io`. On Cloudflare it must be **DNS
   only** (grey cloud), or GitHub can't issue the certificate.
4. Back in Settings > Pages: set the custom domain to `grey.justonedone.com`
   if it isn't filled in already, wait for the DNS check, then tick **Enforce
   HTTPS**.

## Testing Without a Board

Dev builds can use a pretend board instead of Web Serial. Set
`window.__INVENTOR_FAKE_BOARD__` before the page loads (Playwright does this with
`page.addInitScript`), for example `{ machine: 'ESP32C3 module with ESP32C3' }`
or `{ portBusy: true }`. See `frontend/src/state/boardBackend.ts` and
`frontend/src/state/fakeBackend.ts`; `window.__inventorFake` then lets a test
unplug the board, change the chip or read files written to it. Production builds leave this code out
entirely.
