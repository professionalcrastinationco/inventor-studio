import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import type { FakeBoardConfig } from '../../frontend/src/state/boardBackend'

// Board features against the pretend board (frontend/src/state/fakeBackend.ts).
// The fake is switched on ONLY by setting window.__INVENTOR_FAKE_BOARD__ before
// the page loads, and only in dev builds (the Playwright web server is `npm run dev`).

const DIR = path.join(process.cwd(), '.0', 'SCREENSHOTS')
const shot = (name: string) => path.join(DIR, `2026-11-28_board-${name}.png`)

async function useFake(page: Page, config: FakeBoardConfig = {}) {
  await page.addInitScript((c) => {
    window.__INVENTOR_FAKE_BOARD__ = c
  }, config)
}

async function connect(page: Page, chipText = 'Connected · ESP32') {
  await page.getByTestId('connect-top').click()
  await expect(page.getByTestId('status-chip').first()).toHaveText(chipText)
}

const fakeFile = (page: Page, p: string) => page.evaluate((pp) => window.__inventorFake!.fileText(pp) ?? null, p)
const rawCode = (page: Page, board: string, file: string) =>
  page.evaluate(async ([b, f]) => (await fetch(`./content/boards/${b}/code/${f}`)).text(), [board, file] as const)

test('Connect turns the chip green with the chip tag; unplug greys it with the message', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('status-chip').first()).toHaveText('Not connected')
  await expect(page.getByTestId('upload')).toBeDisabled()
  await expect(page.getByTestId('upload-hint')).toContainText('Click Connect first')
  await connect(page)
  await expect(page.getByTestId('status-chip').first()).toHaveAttribute('data-on', 'true')
  // green dot and green words (emerald-700)
  await expect(page.getByTestId('status-chip').first()).toHaveCSS('color', 'rgb(4, 120, 87)')
  await expect(page.getByTestId('upload')).toBeEnabled()
  await page.screenshot({ path: shot('connected') })

  await page.evaluate(() => window.__inventorFake!.unplug())
  await expect(page.getByTestId('status-chip').first()).toHaveText('Not connected')
  await expect(page.getByTestId('status-chip').first()).not.toHaveAttribute('data-on')
  // On Code the message sits in the dock (no top-bar popover there)
  await expect(page.getByTestId('connection-message')).toHaveText('Board unplugged. Plug it back in and click Connect.')
  await expect(page.getByTestId('board-message')).toHaveCount(0)
  await expect(page.getByTestId('upload')).toBeDisabled()
  await page.screenshot({ path: shot('unplugged') })
  // On every other page it shows under the status in the top bar
  await page.goto('/#/projects')
  await expect(page.getByTestId('board-message')).toHaveText('Board unplugged. Plug it back in and click Connect.')
  await page.goto('/#/project/01-hello-blink/code')
  // One click reconnects (remembered port)
  await connect(page)
})

test('port busy shows the brief message', async ({ page }) => {
  await useFake(page, { portBusy: true })
  await page.goto('/#/projects')
  await page.getByTestId('connect-top').click()
  await expect(page.getByTestId('board-message')).toHaveText('Another tab is using the board. Close it, then click Connect.')
  await expect(page.getByTestId('status-chip').first()).toHaveText('Not connected')
})

test('Upload writes the editor text byte for byte, shows Uploaded! and streams Output; Stop says Stopped.', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/project/04-automatic-night-light/code')
  await expect(page.getByTestId('code-view')).toContainText('ADC(Pin(34))')
  await connect(page)
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
  const original = await rawCode(page, 'esp32', '04-automatic-night-light.py')
  expect(await fakeFile(page, 'main.py')).toBe(original)
  await expect(page.getByTestId('output')).toContainText(/\d{3,4}/)

  // Show Graph renders points for Project 4's numbers, without moving the editor.
  const editorBox = await page.getByTestId('code-view').boundingBox()
  await page.getByTestId('graph-toggle').click()
  await expect(page.getByTestId('graph-toggle')).toHaveText('Hide Graph')
  await expect(page.getByTestId('graph-line')).toBeVisible()
  await expect.poll(async () => Number(await page.getByTestId('graph').getAttribute('data-points'))).toBeGreaterThan(5)
  expect((await page.getByTestId('graph-line').getAttribute('points'))!.split(' ').length).toBeGreaterThan(5)
  expect(await page.getByTestId('code-view').boundingBox()).toEqual(editorBox)
  await page.screenshot({ path: shot('graph') })

  await page.getByTestId('stop').click()
  await expect(page.getByTestId('output')).toContainText('Stopped.')
  await expect(page.getByTestId('output')).not.toContainText('KeyboardInterrupt')
  await page.getByTestId('output-clear').click()
  await expect(page.getByTestId('output')).toHaveText('')
  await page.getByTestId('graph-toggle').click()
  await expect(page.getByTestId('graph-toggle')).toHaveText('Show Graph')
})

test('edited code is uploaded exactly as typed (non-ASCII too) and auto-saved', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('code-view')).toContainText('Pin(13, Pin.OUT)')
  await connect(page)
  const original = await rawCode(page, 'esp32', '01-hello-blink.py')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  const added = '# Grey was here: café ✓'
  await page.keyboard.type(added)
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
  const expected = original.endsWith('\n') ? original + added : original + '\n' + added
  expect(await fakeFile(page, 'main.py')).toBe(expected)
  // Tab inserts 4 spaces
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Home')
  await page.keyboard.press('Tab')
  await page.keyboard.type('x')
  await expect(page.locator('.cm-line').last()).toHaveText('    x')
  // survives a reload
  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.getByTestId('code-view')).toContainText(added)
})

test('a broken edit shows the red banner, highlights the line, and Reset Code restores the original', async ({ page }) => {
  await useFake(page)
  page.on('dialog', () => {
    throw new Error('native dialog used')
  })
  await page.goto('/#/project/04-automatic-night-light/code')
  await expect(page.getByTestId('code-view')).toContainText('import time')
  await connect(page)
  // Line 3 is "import time": indent it by two spaces
  await page.locator('.cm-line', { hasText: 'import time' }).click()
  await page.keyboard.press('Home')
  await page.keyboard.type('  ')
  await page.getByTestId('upload').click()
  const banner = page.getByTestId('error-banner')
  await expect(banner).toBeVisible()
  await expect(page.getByTestId('error-friendly')).toHaveText(
    'Python cares about spaces. Line up line 3 with the lines around it: 4 spaces for each step in.',
  )
  await expect(page.getByTestId('error-raw')).toHaveText('IndentationError: unexpected indent')
  await expect(page.locator('.cm-error-line')).toHaveCount(1)
  await expect(page.locator('.cm-error-line')).toHaveText('  import time')
  await expect(page.getByTestId('error-debug-link')).toHaveAttribute('href', '#/debug')
  await expect(page.getByTestId('upload')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('output')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('code-view')).toBeInViewport()
  expect(await page.locator('main').evaluate((m) => m.scrollHeight <= m.clientHeight + 1)).toBe(true)
  await page.screenshot({ path: shot('error') })

  await page.getByTestId('reset-code').click()
  await expect(page.getByRole('alertdialog')).toContainText('Bring back the original Project 4 code? Your changes will be lost.')
  await page.screenshot({ path: shot('reset-confirm') })
  await page.getByRole('button', { name: 'Load Code' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.locator('.cm-line').nth(2)).toHaveText('import time')
  await expect(page.locator('.cm-error-line')).toHaveCount(0)
  await expect(page.getByTestId('error-banner')).toHaveCount(0)
})

test('switching to a C3 board switches code and pins and shows the notice when edits exist', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/project/02-traffic-light/code')
  await expect(page.getByTestId('code-view')).toContainText('Pin(13, Pin.OUT)')
  await connect(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('# my edit')
  await page.waitForTimeout(500) // auto-save
  await expect(page.getByTestId('other-board-notice')).toHaveCount(0)

  await page.evaluate(() => {
    window.__inventorFake!.unplug()
    window.__inventorFake!.setMachine('ESP32C3 module with ESP32C3')
  })
  await connect(page, 'Connected · ESP32-C3')
  await expect(page.getByTestId('code-tab')).toHaveAttribute('data-profile', 'esp32c3')
  const c3 = await rawCode(page, 'esp32c3', '02-traffic-light.py')
  await expect(page.getByTestId('code-view')).not.toContainText('# my edit')
  expect(c3).not.toContain('Pin(13, Pin.OUT)')
  await expect(page.getByTestId('code-view')).toContainText(c3.split('\n').find((l) => l.includes('Pin.OUT'))!.trim())
  await expect(page.getByTestId('other-board-notice')).toHaveText(
    "This board uses different pins, so you're seeing the code for it. Your edits for the other board are saved.",
  )
  await page.screenshot({ path: shot('c3-notice') })
  // Upload sends the C3 code, never the ESP32 edits
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
  expect(await fakeFile(page, 'main.py')).toBe(c3)
  // the pin cheat sheet follows the chip
  await page.goto('/#/start/2')
  await expect(page.getByTestId('pin-cheat-sheet')).toContainText('GPIO')
})

test('Set Up My Board: progress, then Your board is ready! and the profile follows the chip', async ({ page }) => {
  await useFake(page, { setupChip: 'ESP32-S3' })
  await page.goto('/#/start/3')
  await connect(page)
  await page.getByTestId('setup-board-button').click()
  // it let go of the Connect session first
  await expect(page.getByTestId('status-chip').first()).toHaveText('Not connected')
  await expect(page.getByTestId('setup-status')).toContainText('Your board is ready!', { timeout: 15_000 })
  await expect(page.getByTestId('setup-progress')).toHaveAttribute('aria-valuenow', '100')
  const flashes = await page.evaluate(() => window.__inventorFake!.flashes)
  expect(flashes).toHaveLength(1)
  expect(flashes[0]!.erased).toBe(1)
  expect(flashes[0]!.writes).toHaveLength(1)
  expect(flashes[0]!.writes[0]!.address).toBe(0)
  // the real firmware file was fetched (size of the bundled .bin)
  expect(flashes[0]!.writes[0]!.size).toBeGreaterThan(500_000)
  await page.screenshot({ path: shot('setup-ready') })
  await page.goto('/#/start/2')
  await expect(page.getByTestId('pin-cheat-sheet')).toContainText('GPIO')
  // the new board answers Connect as an S3
  await connect(page, 'Connected · ESP32-S3')
})

test('Set Up My Board refuses an unknown chip and flashes nothing', async ({ page }) => {
  await useFake(page, { setupChip: 'ESP32-S2' })
  await page.goto('/#/start/3')
  await page.getByTestId('setup-board-button').click()
  await expect(page.getByTestId('setup-error')).toHaveText(
    'This guide works with ESP32, ESP32-S3, ESP32-C3 and ESP32-C6 boards. This one is a ESP32-S2.',
  )
  const flashes = await page.evaluate(() => window.__inventorFake!.flashes)
  expect(flashes[0]!.erased).toBe(0)
  expect(flashes[0]!.writes).toHaveLength(0)
  await page.screenshot({ path: shot('setup-unknown') })
})

test('Set Up My Board that cannot connect says to hold BOOT', async ({ page }) => {
  await useFake(page, { setupFails: true })
  await page.goto('/#/start/3')
  await page.getByTestId('setup-board-button').click()
  await expect(page.getByTestId('setup-error')).toHaveText('Hold the BOOT button on the board and try again.')
})

test('Board setup link reaches Set Up My Board; driver help links to Silicon Labs', async ({ page }) => {
  await page.goto('/#/projects')
  await page.getByTestId('board-setup-link').first().click()
  await expect(page).toHaveURL(/#\/start\/3$/)
  await expect(page.getByTestId('driver-help').getByRole('link')).toHaveAttribute('href', /silabs\.com/)
})

test('without the test hook the real Web Serial path is used (no fake)', async ({ page }) => {
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('status-chip').first()).toHaveText('Not connected')
  expect(await page.evaluate(() => window.__inventorFake === undefined)).toBe(true)
})

// ---- Fixes from the 2026-11-28 review ----

const FIX_DIR = (name: string) => path.join(DIR, `2026-11-28_fix-${name}.png`)

/** Editor lines fully inside the visible editor area. */
const visibleEditorLines = (page: Page) =>
  page.locator('.cm-scroller').evaluate((sc) => {
    const r = sc.getBoundingClientRect()
    return [...sc.querySelectorAll('.cm-line')].filter((l) => {
      const b = l.getBoundingClientRect()
      return b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5
    }).length
  })
/** Output text lines that fit in the Output panel. */
const outputLines = (page: Page) =>
  page.getByTestId('output').evaluate((pre) => {
    const cs = getComputedStyle(pre)
    return (pre.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / parseFloat(cs.lineHeight)
  })

for (const size of [
  { width: 1280, height: 720, minLines: 9 },
  { width: 1920, height: 1080, minLines: 16 },
]) {
  test(`Code tab at ${size.width}x${size.height}: editor shows ${size.minLines}+ lines, Output 4+ lines, no page scroll`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await useFake(page)
    await page.goto('/#/project/06-reaction-race/code')
    await expect(page.getByTestId('code-view')).toContainText('Reaction Race')
    await expect(page.getByTestId('upload-hint')).toContainText('Click Connect first')
    expect(await visibleEditorLines(page)).toBeGreaterThanOrEqual(size.minLines)
    const out = await outputLines(page)
    expect(out).toBeGreaterThanOrEqual(4)
    await expect(page.getByTestId('upload')).toBeInViewport({ ratio: 1 })
    expect(await page.locator('main').evaluate((m) => m.scrollHeight <= m.clientHeight + 1)).toBe(true)
    await page.screenshot({ path: FIX_DIR(`p06-code-${size.width}x${size.height}`) })
    // Show Graph does not move the editor
    const box = await page.getByTestId('code-view').boundingBox()
    await page.getByTestId('graph-toggle').click()
    await expect(page.getByTestId('graph')).toBeVisible()
    expect(await page.getByTestId('code-view').boundingBox()).toEqual(box)
  })
}

test('Upload and Set Up wait while Stop is running; Stop then Upload works', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/project/04-automatic-night-light/code')
  await expect(page.getByTestId('code-view')).toContainText('ADC(Pin(34))')
  await connect(page)
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
  // Stop holds the board for at least 150 ms; Upload is off the whole time.
  const sawDisabled = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const b = document.querySelector('[data-testid="upload"]') as HTMLButtonElement
        const obs = new MutationObserver(() => {
          if (b.disabled) {
            obs.disconnect()
            resolve(true)
          }
        })
        obs.observe(b, { attributes: true })
        setTimeout(() => resolve(false), 3000)
      }),
  )
  await page.getByTestId('stop').click()
  expect(await sawDisabled).toBe(true)
  await expect(page.getByTestId('output')).toContainText('Stopped.')
  await expect(page.getByTestId('upload')).toBeEnabled()
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
  await expect(page.getByTestId('action-error')).toHaveCount(0)
})

test('every board message links to Debug Detective (top bar, upload hint)', async ({ page }) => {
  await useFake(page, { portBusy: true })
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('upload-hint-debug-link')).toHaveCount(0) // plain "Click Connect first"
  await page.getByTestId('connect-top').click()
  await expect(page.getByTestId('connection-message')).toHaveText('Another tab is using the board. Close it, then click Connect.')
  await expect(page.getByTestId('upload-hint-debug-link')).toHaveAttribute('href', '#/debug')
  await page.goto('/#/projects')
  await expect(page.getByTestId('board-message')).toHaveText('Another tab is using the board. Close it, then click Connect.')
  await expect(page.getByTestId('board-message-debug-link')).toHaveAttribute('href', '#/debug')
  // the top-bar link stays on one line
  // (the link is a 48px tap target, so count its text lines rather than its height)
  const lines = await page.getByTestId('board-message-debug-link').evaluate((a) => {
    const r = document.createRange()
    r.selectNodeContents(a)
    return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size
  })
  expect(lines).toBe(1)
  await page.screenshot({ path: FIX_DIR('debug-links') })
})

test('unknown chip banner links to Debug Detective', async ({ page }) => {
  await useFake(page, { machine: 'Generic ESP32S2 module with ESP32S2' })
  await page.goto('/#/project/01-hello-blink/code')
  await connect(page, 'Connected')
  await expect(page.getByTestId('wrong-chip')).toContainText('ESP32S2')
  await expect(page.getByTestId('wrong-chip-debug-link')).toHaveAttribute('href', '#/debug')
})

test('typing is saved on pagehide (before the 300 ms auto-save)', async ({ page }) => {
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('code-view')).toContainText('Pin(13, Pin.OUT)')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('# quick')
  const saved = await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'))
    return localStorage.getItem('inventor-studio:code:esp32:01-hello-blink')
  })
  expect(saved).toContain('# quick')
})

test('Print uses his saved edits, and the original after Reset Code', async ({ page }) => {
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('code-view')).toContainText('Pin(13, Pin.OUT)')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('# printed edit')
  // still inside the auto-save delay: the print event saves it first
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.print-sheet pre')).toContainText('# printed edit')
  await page.emulateMedia({ media: 'screen' })
  await page.getByTestId('reset-code').click()
  await page.getByRole('button', { name: 'Load Code' }).click()
  await expect(page.locator('.print-sheet pre')).not.toContainText('# printed edit')
  await expect(page.locator('.print-sheet pre')).toContainText('Pin(13, Pin.OUT)')
})
