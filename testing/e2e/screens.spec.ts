import { expect, test } from '@playwright/test'
import path from 'node:path'

// Screenshot tour at 1280x720 for visual review. Saves into .0/SCREENSHOTS/.
const DIR = path.join(process.cwd(), '.0', 'SCREENSHOTS')
const shot = (name: string) => path.join(DIR, `2026-11-28_final-${name}.png`)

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
  ['p02-code', '/#/project/02-traffic-light/code'],
  ['p02-test', '/#/project/02-traffic-light/test'],
  ['p02-levelup', '/#/project/02-traffic-light/levelup'],
  ['p01-build', '/#/project/01-hello-blink/build'],
  ['p06-build', '/#/project/06-reaction-race/build'],
  ['c3-p02-build', '/?board=esp32c3#/project/02-traffic-light/build'],
  ['c3-start-2', '/?board=esp32c3#/start/2'],
]

test.describe('screenshots', () => {
  test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to take the review screenshots')
  for (const [name, url] of pages) {
    test(name, async ({ page }) => {
      await page.goto(url)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(300)
      await page.screenshot({ path: shot(name) })
    })
  }

  test('p06 GND step (longest wire step)', async ({ page }) => {
    await page.goto('/#/project/06-reaction-race/build')
    // the GND step is the last one: step there with Next Wire (the wire chips are indicators)
    const n = await page.locator('[data-testid="wire-list"] li').count()
    for (let i = 1; i < n; i++) await page.getByRole('button', { name: 'Next Wire' }).click()
    await page.waitForTimeout(300)
    await page.screenshot({ path: shot('p06-build-gnd') })
  })

  for (const board of ['esp32s3', 'esp32c3']) {
    test(`${board} p06 GND step`, async ({ page }) => {
      await page.goto(`/?board=${board}#/project/06-reaction-race/build`)
      await page.waitForSelector('[data-testid="wiremap"] svg')
      for (let i = 1; i < 7; i++) await page.getByRole('button', { name: 'Next Wire' }).click()
      await page.waitForTimeout(300)
      await page.screenshot({ path: shot(`${board}-p06-build-gnd`) })
    })
  }

  for (const slug of ['02-traffic-light', '09-joystick-robot-arm']) {
    test(`build steps ${slug}`, async ({ page }) => {
      await page.goto(`/#/project/${slug}/build`)
      await page.waitForSelector('[data-testid="wiremap"] svg')
      const n = await page.locator('[data-testid="wire-list"] li').count()
      for (let i = 0; i < n; i++) {
        await page.waitForTimeout(250)
        await page.screenshot({ path: shot(`build-${slug.slice(0, 2)}-wire${i + 1}`) })
        await page.getByRole('button', { name: 'Next Wire' }).click()
      }
      await page.waitForTimeout(250)
      await page.screenshot({ path: shot(`build-${slug.slice(0, 2)}-done`) })
    })
  }
})

test('narrow build tab screenshot', async ({ page }) => {
  test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1')
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto('/#/project/01-hello-blink/build')
  await page.waitForSelector('[data-testid="wiremap"] svg')
  await page.waitForTimeout(300)
  await page.screenshot({ path: shot('narrow-p01-build'), fullPage: true })
})

test.describe('screenshots of states', () => {
  test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1')

  test('one project done: Home and Projects', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1')
        localStorage.setItem('inventor-studio:progress', JSON.stringify({ startHereDone: true, projectsDone: ['01-hello-blink'], wiresDone: {} }))
      }
    })
    await page.goto('/#/')
    await expect(page.getByRole('link', { name: 'Continue: Project 2' })).toBeVisible()
    await expect(page.getByTestId('progress-count')).toHaveText('1 of 12 projects done')
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: shot('home-one-done') })
    await page.goto('/#/projects')
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: shot('projects-one-done') })
  })

  test('Test tab: Not Yet, then It Worked!', async ({ page }) => {
    await page.goto('/#/project/02-traffic-light/test')
    await page.getByTestId('not-yet').click()
    await page.waitForTimeout(200)
    await page.screenshot({ path: shot('p02-test-notyet') })
    await page.screenshot({ path: shot('p02-test-notyet-full'), fullPage: true })
    await page.getByTestId('it-worked').click()
    await page.waitForTimeout(2500) // let the confetti settle
    await page.screenshot({ path: shot('p02-test-worked') })
  })

  test('Code tab connected: output, graph, error banner', async ({ page }) => {
    await page.addInitScript(() => {
      window.__INVENTOR_FAKE_BOARD__ = {}
    })
    await page.goto('/#/project/04-automatic-night-light/code')
    await expect(page.getByTestId('code-view')).toContainText('import time')
    await page.screenshot({ path: shot('p04-code-not-connected') })
    await page.getByTestId('connect-side').click()
    await expect(page.getByTestId('status-chip').first()).toHaveText('Connected · ESP32')
    await page.getByTestId('upload').click()
    await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: shot('p04-code-output') })
    await page.getByTestId('graph-toggle').click()
    await page.waitForTimeout(1000)
    await page.screenshot({ path: shot('p04-code-graph') })
    await page.locator('.cm-line', { hasText: 'import time' }).click()
    await page.keyboard.press('Home')
    await page.keyboard.type('  ')
    await page.getByTestId('upload').click()
    await expect(page.getByTestId('error-banner')).toBeVisible()
    await expect(page.getByTestId('upload')).toBeEnabled()
    await page.screenshot({ path: shot('p04-code-error') })
    await page.getByTestId('reset-code').click()
    await page.screenshot({ path: shot('p04-code-reset-confirm') })
  })

  test('sidebar board message (port busy)', async ({ page }) => {
    await page.addInitScript(() => {
      window.__INVENTOR_FAKE_BOARD__ = { portBusy: true }
    })
    await page.goto('/#/project/01-hello-blink/code')
    await page.getByTestId('connect-side').click()
    await expect(page.getByTestId('board-message')).toBeVisible()
    await page.screenshot({ path: shot('p01-code-port-busy') })
  })

  test('reset my progress confirm in the sidebar', async ({ page }) => {
    await page.goto('/#/projects')
    await page.getByTestId('reset-progress').first().click()
    await page.screenshot({ path: shot('reset-confirm') })
  })

  test('narrow layout with the menu open', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 })
    await page.goto('/#/project/01-hello-blink/build')
    await page.waitForSelector('[data-testid="wiremap"] svg')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.waitForTimeout(200)
    await page.screenshot({ path: shot('narrow-menu-open') })
    await page.getByRole('button', { name: 'Close menu' }).click()
    await page.goto('/#/project/04-automatic-night-light/code')
    await page.waitForSelector('.cm-line')
    await page.screenshot({ path: shot('narrow-p04-code'), fullPage: true })
  })

  test('print PDF', async ({ page }) => {
    await page.goto('/#/project/06-reaction-race/build')
    await expect(page.getByTestId('print-map').locator('svg')).toBeAttached()
    await page.waitForLoadState('networkidle')
    await page.emulateMedia({ media: 'print' })
    await page.pdf({ path: path.join(DIR, '2026-11-28_final-print-p06.pdf'), format: 'Letter', printBackground: true })
  })
})
