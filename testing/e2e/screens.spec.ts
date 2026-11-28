import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import type { FakeBoardConfig } from '../../frontend/src/state/boardBackend'

// Screenshot tour for visual review (design D). Saves into .0/SCREENSHOTS/.
// Run: SCREENSHOTS=1 npx playwright test testing/e2e/screens.spec.ts
const DIR = path.join(process.cwd(), '.0', 'SCREENSHOTS')
const shot = (name: string) => path.join(DIR, `2026-11-28_d-${name}.png`)
const snap = async (page: Page, name: string) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  await page.screenshot({ path: shot(name) })
}
const useFake = (page: Page, c: FakeBoardConfig = {}) =>
  page.addInitScript((cc) => {
    window.__INVENTOR_FAKE_BOARD__ = cc
  }, c)
const connect = async (page: Page) => {
  await page.getByTestId('connect-top').click()
  await expect(page.getByTestId('status-chip').first()).toHaveAttribute('data-on', 'true')
}

test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to take the review screenshots')

const pages: [string, string][] = [
  ['home', '/#/'],
  ['start-1', '/#/start/1'],
  ['start-2', '/#/start/2'],
  ['start-3', '/#/start/3'],
  ['start-4', '/#/start/4'],
  ['start-5', '/#/start/5'],
  ['projects', '/#/projects'],
  ['parts', '/#/parts'],
  ['debug', '/#/debug'],
  ['bonus', '/#/bonus'],
  ['p02-gather', '/#/project/02-traffic-light/gather'],
  ['p01-build', '/#/project/01-hello-blink/build'],
  ['p06-build', '/#/project/06-reaction-race/build'],
  ['p02-code', '/#/project/02-traffic-light/code'],
  ['p09-code', '/#/project/09-joystick-robot-arm/code'],
  ['p02-test', '/#/project/02-traffic-light/test'],
  ['p02-levelup', '/#/project/02-traffic-light/levelup'],
  ['c3-p02-build', '/?board=esp32c3#/project/02-traffic-light/build'],
  ['c3-start-2', '/?board=esp32c3#/start/2'],
]

for (const [w, h, tag] of [
  [1280, 720, '1280'],
  [1920, 1080, '1920'],
  [820, 1000, 'narrow'],
] as const) {
  test.describe(`pages at ${tag}`, () => {
    test.use({ viewport: { width: w, height: h } })
    for (const [name, url] of pages) {
      if (tag !== '1280' && !['home', 'start-3', 'projects', 'p01-build', 'p06-build', 'p02-code', 'p02-test'].includes(name)) continue
      test(name, async ({ page }) => {
        await page.goto(url)
        await page.waitForLoadState('networkidle')
        await snap(page, `${tag}-${name}`)
      })
    }
  })
}

test('narrow menu open', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 })
  await page.goto('/#/project/02-traffic-light/build')
  await page.getByRole('button', { name: 'Open menu' }).click()
  await snap(page, 'narrow-menu')
})

test('phone home and build', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/')
  await snap(page, 'phone-home')
  await page.goto('/#/project/02-traffic-light/build')
  await page.waitForSelector('[data-testid="wiremap"] svg')
  await snap(page, 'phone-build')
})

test('welcome dialog', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, storageState: { cookies: [], origins: [] } })
  const page = await ctx.newPage()
  await page.goto('/#/')
  await expect(page.getByTestId('welcome-dialog')).toBeVisible()
  await snap(page, '1280-welcome')
  await page.setViewportSize({ width: 820, height: 1000 })
  await snap(page, 'narrow-welcome')
  await ctx.close()
})

test('reset progress confirm', async ({ page }) => {
  await page.goto('/#/projects')
  await page.getByTestId('reset-progress').click()
  await snap(page, '1280-reset-confirm')
})

test('p06 GND step and finished build', async ({ page }) => {
  await page.goto('/#/project/06-reaction-race/build')
  await page.waitForSelector('[data-testid="wiremap"] svg')
  const n = await page.locator('[data-testid="wire-list"] li').count()
  for (let i = 1; i < n; i++) await page.getByRole('button', { name: 'Next Wire' }).click()
  await snap(page, '1280-p06-build-gnd')
  await page.getByRole('button', { name: 'Show All' }).click()
  await snap(page, '1280-p06-build-showall')
})

for (const board of ['esp32s3', 'esp32c3']) {
  test(`${board} p06 GND step`, async ({ page }) => {
    await page.goto(`/?board=${board}#/project/06-reaction-race/build`)
    await page.waitForSelector('[data-testid="wiremap"] svg')
    const n = await page.locator('[data-testid="wire-list"] li').count()
    for (let i = 1; i < n; i++) await page.getByRole('button', { name: 'Next Wire' }).click()
    await snap(page, `1280-${board}-p06-build-gnd`)
  })
}

test('build steps 02 to the end', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/build')
  await page.waitForSelector('[data-testid="wiremap"] svg')
  const n = await page.locator('[data-testid="wire-list"] li').count()
  for (let i = 0; i < n - 1; i++) {
    await snap(page, `1280-build-02-wire${i + 1}`)
    await page.getByRole('button', { name: 'Next Wire' }).click()
  }
  await snap(page, `1280-build-02-wire${n}`)
  await page.getByTestId('next-wire').click()
  await expect(page.getByTestId('code-tab')).toBeVisible()
  await page.goto('/#/project/02-traffic-light/build')
  await snap(page, '1280-build-02-done')
})

test('code states', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/project/04-automatic-night-light/code')
  await expect(page.getByTestId('code-view')).toContainText('import time')
  await snap(page, '1280-code-not-connected')
  await connect(page)
  await snap(page, '1280-code-connected')
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
  await page.waitForTimeout(1200)
  await snap(page, '1280-code-uploaded')
  await page.getByTestId('graph-toggle').click()
  await page.waitForTimeout(1200)
  await snap(page, '1280-code-graph')
  await page.getByRole('button', { name: 'Stop' }).click()
  await snap(page, '1280-code-stopped')
  await page.locator('.cm-line', { hasText: 'import time' }).click()
  await page.keyboard.press('Home')
  await page.keyboard.type('  ')
  await page.getByTestId('upload').click()
  await expect(page.getByTestId('error-banner')).toBeVisible()
  await snap(page, '1280-code-error')
  await page.getByTestId('reset-code').click()
  await snap(page, '1280-code-reset-confirm')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await snap(page, '1920-code-reset-confirm')
  await page.setViewportSize({ width: 820, height: 1000 })
  await snap(page, 'narrow-code-reset-confirm')
})

test('code port busy and wrong chip', async ({ page }) => {
  await useFake(page, { portBusy: true })
  await page.goto('/#/project/01-hello-blink/code')
  await page.getByTestId('connect-top').click()
  await expect(page.getByTestId('connection-message')).toBeVisible()
  await snap(page, '1280-code-port-busy')
  await page.goto('/#/projects')
  await expect(page.getByTestId('board-message')).toBeVisible()
  await snap(page, '1280-board-popover')
})

test('code wrong chip', async ({ page }) => {
  await useFake(page, { machine: 'Generic ESP32S2 module with ESP32S2' })
  await page.goto('/#/project/01-hello-blink/code')
  await page.getByTestId('connect-top').click()
  await expect(page.getByTestId('wrong-chip')).toBeVisible()
  await snap(page, '1280-code-wrong-chip')
})

test('code without Web Serial', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'serial', { value: undefined, configurable: true })
  })
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('no-serial').first()).toBeVisible()
  await snap(page, '1280-code-no-serial')
})

test('start 3 setting up and ready', async ({ page }) => {
  await useFake(page)
  await page.goto('/#/start/3')
  await page.getByTestId('setup-board-button').click()
  await page.waitForTimeout(400)
  await snap(page, '1280-start-3-working')
  await expect(page.getByTestId('setup-status')).toContainText('Your board is ready!', { timeout: 30_000 })
  await snap(page, '1280-start-3-ready')
})

test('test tab: not yet and it worked', async ({ page }) => {
  await page.goto('/#/project/03-birthday-song-machine/test')
  await page.getByTestId('not-yet').click()
  await snap(page, '1280-test-not-yet')
  await page.getByTestId('it-worked').click()
  await page.waitForTimeout(2500)
  await snap(page, '1280-test-worked')
})

test('not ready for your board yet', async ({ page }) => {
  await page.route('**/content/boards/esp32c3/projects.json', async (route) => {
    const res = await route.fetch()
    const list = (await res.json()) as { slug: string }[]
    await route.fulfill({ response: res, json: list.filter((p) => p.slug !== '12-wi-fi-control-panel') })
  })
  await page.goto('/?board=esp32c3#/projects')
  await page.getByTestId('project-card-12').scrollIntoViewIfNeeded()
  await snap(page, '1280-projects-not-ready')
  await page.getByTestId('project-card-12').click()
  await snap(page, '1280-not-ready')
})

test('longest project title on the badge (P8)', async ({ page }) => {
  await page.goto('/#/project/08-bat-sonar-parking-sensor/test')
  await page.getByTestId('it-worked').click()
  await page.waitForTimeout(2500)
  await snap(page, '1280-test-worked-p08')
})

test('medium width (1100) Code, connected', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 720 })
  await useFake(page)
  await page.goto('/#/project/12-wi-fi-control-panel/code')
  await expect(page.locator('.cm-line').first()).toBeVisible()
  await connect(page)
  await snap(page, '1100-code-connected')
  await page.goto('/#/project/06-reaction-race/build')
  await snap(page, '1100-p06-build')
})

test('print sheet as PDF', async ({ page }) => {
  await page.goto('/#/project/06-reaction-race/build')
  await expect(page.getByTestId('print-map').locator('svg')).toBeAttached()
  await page.emulateMedia({ media: 'print' })
  await page.pdf({ path: path.join(DIR, '2026-11-28_d-print-p06.pdf'), format: 'A4' })
})
