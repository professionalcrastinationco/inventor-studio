import { expect, test, type Browser, type Page } from '@playwright/test'
import type { FakeBoardConfig } from '../../frontend/src/state/boardBackend'

// Design D rules: the welcome dialog, one orange "do this now" button per screen and
// state, and the longest code line fitting the editor at 1280x720.

const ORANGE = 'rgb(234, 88, 12)' // orange-600, the one "do this now" colour

const useFake = (page: Page, c: FakeBoardConfig = {}) =>
  page.addInitScript((cc) => {
    window.__INVENTOR_FAKE_BOARD__ = cc
  }, c)

/** A fresh visitor: no "welcome seen" flag, so the dialog opens. */
async function firstVisit(browser: Browser, viewport = { width: 1280, height: 720 }) {
  const ctx = await browser.newContext({ viewport, storageState: { cookies: [], origins: [] } })
  return { ctx, page: await ctx.newPage() }
}

const readSite = (page: Page) =>
  page.evaluate(async () => (await (await fetch('./content/site.json')).json()) as { welcomeDialog: { title: string; points: string[]; help: string; button: string; aboutLink: string } })

// ---------------- welcome dialog ----------------

const WELCOME = {
  title: 'Welcome To Inventor Studio, Grey!',
  points: [
    'This is your own guide to the ESP32 kit. It shows you what to build, one step at a time.',
    'Paper manuals are hard to follow. Here you add one wire at a time, send the code to your board with one button, and get help when something goes wrong.',
    'It was made just for you, as a birthday present, by Holly & her family. There is only one, and it is yours.',
  ],
  help: 'Board will not connect? Ask your mom or dad to message Holly’s Dad on WhatsApp and we will fix it together.',
  button: 'Let’s Go',
  aboutLink: 'About This App',
}

test.describe('welcome dialog', () => {
  test('opens on the first visit with the exact words, and is remembered', async ({ browser }) => {
    const { ctx, page } = await firstVisit(browser)
    await page.goto('/#/')
    const dlg = page.getByTestId('welcome-dialog')
    await expect(dlg).toBeVisible()
    await expect(dlg).toHaveAttribute('role', 'dialog')
    await expect(dlg).toHaveAttribute('aria-modal', 'true')
    const w = (await readSite(page)).welcomeDialog
    // the exact words (hardcoded, so a content edit cannot slip through)
    expect(w).toEqual(WELCOME)
    await expect(dlg.getByRole('heading', { level: 1 })).toHaveText(w.title)
    for (const p of w.points) await expect(dlg).toContainText(p)
    await expect(dlg).toContainText(w.help)
    await expect(page.getByTestId('welcome-go')).toHaveText(w.button)
    // the app behind it cannot be used
    await expect(page.locator('.app')).toHaveAttribute('inert', '')
    await page.getByTestId('welcome-go').click()
    await expect(dlg).toHaveCount(0)
    await expect(page.locator('.app')).not.toHaveAttribute('inert')
    await page.reload()
    await expect(page.getByTestId('progress-count')).toBeVisible()
    await expect(dlg).toHaveCount(0)
    await ctx.close()
  })

  test('closes with the X and with Esc; focus stays inside it', async ({ browser }) => {
    const { ctx, page } = await firstVisit(browser)
    await page.goto('/#/projects')
    const dlg = page.getByTestId('welcome-dialog')
    await expect(dlg).toBeVisible()
    // Tab and Shift+Tab never leave the dialog
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dlg).toHaveCount(0)
    // About This App on Home opens it again; the X closes it
    await page.goto('/#/')
    await page.getByTestId('about-app').click()
    await expect(page.getByTestId('about-app')).toHaveText((await readSite(page)).welcomeDialog.aboutLink)
    await expect(dlg).toBeVisible()
    await page.getByTestId('welcome-close').click()
    await expect(dlg).toHaveCount(0)
    // focus goes back to the button that opened it
    await expect(page.getByTestId('about-app')).toBeFocused()
    await ctx.close()
  })

  test('Reset my progress makes it show again', async ({ page }) => {
    await page.goto('/#/projects')
    await expect(page.getByTestId('welcome-dialog')).toHaveCount(0)
    await page.getByTestId('reset-progress').first().click()
    await page.getByRole('button', { name: 'Reset', exact: true }).click()
    await expect(page.getByTestId('welcome-dialog')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('welcome-dialog')).toBeVisible()
  })

  test('does not print', async ({ browser }) => {
    const { ctx, page } = await firstVisit(browser)
    await page.goto('/#/project/02-traffic-light/build')
    await expect(page.getByTestId('welcome-dialog')).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByTestId('welcome-scrim')).toBeHidden()
    await expect(page.locator('.print-sheet')).toBeVisible()
    await ctx.close()
  })

  test('fits the narrow layout without a page scroll', async ({ browser }) => {
    const { ctx, page } = await firstVisit(browser, { width: 820, height: 1000 })
    await page.goto('/#/')
    await expect(page.getByTestId('welcome-go')).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('welcome-close')).toBeInViewport({ ratio: 1 })
    await ctx.close()
  })
})

// ---------------- one orange button ----------------

/** Visible, enabled buttons and links whose background is the orange "do this now" colour. */
const orangeButtons = (page: Page) =>
  page.evaluate((orange) => {
    const out: string[] = []
    for (const el of document.querySelectorAll('button, a[href]')) {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      if (el.closest('[inert]') || (el as HTMLButtonElement).disabled) continue
      if (getComputedStyle(el).backgroundColor === orange) out.push((el.textContent ?? '').trim())
    }
    return out
  }, ORANGE)

async function expectOneOrange(page: Page, screen: string, label?: string | RegExp) {
  // move the mouse off the buttons: a hovered orange button turns a shade darker
  await page.mouse.move(1, 700)
  await page.waitForTimeout(250)
  const found = await orangeButtons(page)
  expect(found, `${screen}: exactly one orange button`).toHaveLength(1)
  if (label) expect(found[0], `${screen}: the orange button`).toMatch(label)
}

test.describe('exactly one orange button per screen and state', () => {
  const screens: [string, string, string | RegExp][] = [
    ['Home (new)', '/#/', 'Start Here'],
    ['Start Here 1', '/#/start/1', 'Next'],
    ['Start Here 2', '/#/start/2', 'Next'],
    ['Start Here 3', '/#/start/3', 'Set Up My Board'],
    ['Start Here 4', '/#/start/4', 'Next'],
    ['Start Here 5', '/#/start/5', 'Next'],
    ['Projects', '/#/projects', 'Start Here'],
    ['Parts', '/#/parts', 'Start Here'],
    ['Debug Detective', '/#/debug', 'Start Here'],
    ['Bonus', '/#/bonus', 'Start Here'],
    ['Gather', '/#/project/02-traffic-light/gather', 'Next: Build'],
    ['Build', '/#/project/02-traffic-light/build', 'Next Wire'],
    ['Code (not connected)', '/#/project/02-traffic-light/code', 'Connect'],
    ['Test', '/#/project/02-traffic-light/test', 'It Worked!'],
    ['Level Up', '/#/project/02-traffic-light/levelup', 'Next Project'],
  ]
  for (const [name, url, label] of screens) {
    test(name, async ({ page }) => {
      await page.goto(url)
      await page.waitForLoadState('networkidle')
      await expectOneOrange(page, name, label)
    })
  }

  test('Home and Projects once Start Here is done', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1')
        localStorage.setItem('inventor-studio:progress', JSON.stringify({ startHereDone: true, projectsDone: ['01-hello-blink'], wiresDone: {} }))
      }
    })
    await page.goto('/#/')
    await expectOneOrange(page, 'Home (one done)', 'Continue: Project 2')
    await page.goto('/#/projects')
    await expectOneOrange(page, 'Projects (one done)', 'Continue: Project 2')
  })

  test('Build: every wire, the last wire and the finished view', async ({ page }) => {
    await page.goto('/#/project/06-reaction-race/build')
    await page.waitForSelector('[data-testid="wiremap"] svg')
    const n = await page.getByTestId('wire-list').locator('li').count()
    for (let i = 0; i < n; i++) {
      await expectOneOrange(page, `Build wire ${i + 1}`, i === n - 1 ? 'Next: Code' : 'Next Wire')
      await page.getByTestId('next-wire').click()
    }
    await page.goto('/#/project/06-reaction-race/build')
    await expectOneOrange(page, 'Build finished', 'Next: Code')
  })

  test('Code: every state', async ({ page }) => {
    await useFake(page)
    await page.goto('/#/project/04-automatic-night-light/code')
    await expect(page.getByTestId('code-view')).toContainText('import time')
    await expectOneOrange(page, 'Code not connected', 'Connect')
    await page.getByTestId('connect-top').click()
    await expect(page.getByTestId('status-chip').first()).toHaveAttribute('data-on', 'true')
    await expectOneOrange(page, 'Code connected', 'Upload')
    await page.getByTestId('upload').click()
    await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
    await expectOneOrange(page, 'Code uploaded', 'Next: Test')
    await page.getByTestId('graph-toggle').click()
    await expectOneOrange(page, 'Code graph shown', 'Next: Test')
    await page.getByTestId('stop').click()
    await expect(page.getByTestId('output')).toContainText('Stopped.')
    await expectOneOrange(page, 'Code stopped', 'Upload')
    await page.locator('.cm-line', { hasText: 'import time' }).click()
    await page.keyboard.press('Home')
    await page.keyboard.type('  ')
    await page.getByTestId('upload').click()
    await expect(page.getByTestId('error-banner')).toBeVisible()
    await expectOneOrange(page, 'Code error', 'Upload')
    await page.getByTestId('reset-code').click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    // the confirm's Load Code is red (a change that cannot be undone), the dock keeps its one orange
    await expectOneOrange(page, 'Code reset confirm', 'Upload')
  })

  test('Code: port busy, unknown chip, no Web Serial', async ({ page, browser }) => {
    await useFake(page, { portBusy: true })
    await page.goto('/#/project/01-hello-blink/code')
    await page.getByTestId('connect-top').click()
    await expect(page.getByTestId('connection-message')).toBeVisible()
    await expectOneOrange(page, 'Code port busy', 'Connect')
    await page.goto('/#/projects')
    await expect(page.getByTestId('board-message')).toBeVisible()
    await expectOneOrange(page, 'Top-bar message', 'Start Here')

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const p2 = await ctx.newPage()
    await useFake(p2, { machine: 'Generic ESP32S2 module with ESP32S2' })
    await p2.goto('/#/project/01-hello-blink/code')
    await p2.getByTestId('connect-top').click()
    await expect(p2.getByTestId('wrong-chip')).toBeVisible()
    await expectOneOrange(p2, 'Code unknown chip', 'Debug Detective')
    await ctx.close()

    const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const p3 = await ctx3.newPage()
    await p3.addInitScript(() => {
      // @ts-expect-error remove Web Serial for this test
      delete Navigator.prototype.serial
    })
    await p3.goto('/#/project/01-hello-blink/code')
    await expect(p3.getByTestId('no-serial').first()).toBeVisible()
    await expectOneOrange(p3, 'Code without Web Serial', 'Next: Test')
    await ctx3.close()
  })

  test('Start Here 3: the board gets ready, then Next is the orange one', async ({ page }) => {
    await useFake(page)
    await page.goto('/#/start/3')
    await page.getByTestId('setup-board-button').click()
    await expect(page.getByTestId('setup-status')).toContainText('Your board is ready!', { timeout: 15_000 })
    await expectOneOrange(page, 'Start Here 3 ready', 'Next')
  })

  test('Test: Not Yet and It Worked!', async ({ page }) => {
    await page.goto('/#/project/02-traffic-light/test')
    await page.getByTestId('not-yet').click()
    await expectOneOrange(page, 'Test not yet', 'It Worked!')
    await page.getByTestId('it-worked').click()
    await expectOneOrange(page, 'Test worked', 'Level Up')
  })

  test('the last project points on to Bonus', async ({ page }) => {
    await page.goto('/#/project/12-wi-fi-control-panel/levelup')
    await expectOneOrange(page, 'Level Up (last project)', 'Bonus Ideas')
  })

  test('Not ready for your board yet', async ({ page }) => {
    await page.route('**/content/boards/esp32c3/projects.json', async (route) => {
      const res = await route.fetch()
      const list = (await res.json()) as { slug: string }[]
      await route.fulfill({ response: res, json: list.filter((p) => p.slug !== '12-wi-fi-control-panel') })
    })
    await page.goto('/?board=esp32c3#/project/12-wi-fi-control-panel/gather')
    await expect(page.getByRole('heading', { name: 'Not ready for your board yet' })).toBeVisible()
    await expectOneOrange(page, 'Not ready', 'See All Projects')
  })

  test('the welcome dialog and the reset confirm', async ({ browser, page }) => {
    const { ctx, page: fresh } = await firstVisit(browser)
    await fresh.goto('/#/project/02-traffic-light/build')
    await expect(fresh.getByTestId('welcome-dialog')).toBeVisible()
    await expectOneOrange(fresh, 'Welcome dialog', /Let/)
    await ctx.close()

    await page.goto('/#/projects')
    await page.getByTestId('reset-progress').first().click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await expectOneOrange(page, 'Reset confirm', 'Start Here')
  })

  test('narrow layout: Code and Build', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1000 })
    await page.goto('/#/project/02-traffic-light/build')
    await page.waitForSelector('[data-testid="wiremap"] svg')
    await expectOneOrange(page, 'Narrow Build', 'Next Wire')
    await page.goto('/#/project/02-traffic-light/code')
    await expect(page.getByTestId('code-view')).toContainText('Pin(13, Pin.OUT)')
    await expectOneOrange(page, 'Narrow Code', 'Connect')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await expectOneOrange(page, 'Narrow menu open', 'Connect')
  })
})

// ---------------- code width ----------------

test('Code at 1280x720: the longest line of every code file fits at 20px or more, no sideways scroll', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/#/projects')
  const projects = await page.evaluate(async () => {
    const r = await fetch('./content/boards/esp32/projects.json')
    return ((await r.json()) as { slug: string }[]).map((p) => p.slug)
  })
  expect(projects).toHaveLength(12)
  let longest = 0
  for (const slug of projects) {
    await page.goto(`/#/project/${slug}/code`)
    await expect(page.locator('.cm-line').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const raw = await page.evaluate(async (s) => (await fetch(`./content/boards/esp32/code/${s}.py`)).text(), slug)
    const max = Math.max(...raw.split('\n').map((l) => [...l].length))
    longest = Math.max(longest, max)
    const info = await page.locator('.cm-content').evaluate((c) => {
      const cs = getComputedStyle(c)
      return { size: parseFloat(cs.fontSize), family: cs.fontFamily, mono: document.fonts.check(`${cs.fontSize} "JetBrains Mono Variable"`) }
    })
    expect(info.size, `${slug} editor font size`).toBeGreaterThanOrEqual(20)
    expect(info.family).toContain('JetBrains Mono')
    expect(info.mono, 'JetBrains Mono is loaded').toBe(true)
    // walk the whole file: every rendered line ends inside the visible editor
    const result = await page.locator('.cm-scroller').evaluate(async (sc) => {
      const bad: string[] = []
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      for (let top = 0; ; top += sc.clientHeight / 2) {
        sc.scrollTop = top
        await frame()
        const right = sc.getBoundingClientRect().left + sc.clientWidth
        for (const line of sc.querySelectorAll('.cm-line')) {
          const range = document.createRange()
          range.selectNodeContents(line)
          const r = range.getBoundingClientRect()
          if (r.width > 0 && r.right > right + 0.5) bad.push(`${line.textContent} (${Math.round(r.right - right)}px over)`)
        }
        if (top + sc.clientHeight >= sc.scrollHeight) break
      }
      sc.scrollTop = 0
      return { bad, sideways: sc.scrollWidth - sc.clientWidth }
    })
    expect(result.bad, `${slug}: lines cut off`).toEqual([])
    expect(result.sideways, `${slug}: no sideways scroll`).toBeLessThanOrEqual(1)
  }
  expect(longest).toBe(61)
})

// ---------------- the AI pills ----------------

const AI_NOTE = 'AI-written guide · may contain mistakes'
const AI_CODE_NOTE = 'AI-written code · may contain mistakes'

test('the AI pill shows on every page and size; the code pill on the editor', async ({ page }) => {
  test.setTimeout(120_000)
  await page.route('**/content/boards/esp32c3/projects.json', async (route) => {
    const res = await route.fetch()
    const list = (await res.json()) as { slug: string }[]
    await route.fulfill({ response: res, json: list.filter((p) => p.slug !== '12-wi-fi-control-panel') })
  })
  const routes = [
    '/#/',
    ...[1, 2, 3, 4, 5].map((n) => `/#/start/${n}`),
    '/#/projects',
    '/#/parts',
    '/#/debug',
    '/#/bonus',
    ...['gather', 'build', 'code', 'test', 'levelup'].map((t) => `/#/project/02-traffic-light/${t}`),
    '/#/project/01-hello-blink/build',
    '/?board=esp32c3#/project/12-wi-fi-control-panel/gather',
  ]
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 820, height: 1000 },
  ]) {
    await page.setViewportSize(size)
    for (const url of routes) {
      await page.goto(url)
      await page.waitForLoadState('networkidle')
      const pill = page.locator('[data-testid="ai-pill"]:visible').filter({ hasText: AI_NOTE })
      await expect(pill.first(), `${url} at ${size.width}`).toBeVisible()
      if (url.endsWith('/code')) await expect(page.locator('[data-testid="ai-pill"]:visible').filter({ hasText: AI_CODE_NOTE }).first(), `${url} code pill`).toBeVisible()
    }
  }
})

// ---------------- build on every board ----------------

for (const board of ['esp32', 'esp32s3', 'esp32c3', 'esp32c6']) {
  test(`Build at 1280x720 on ${board}: every wire of every project fits, the tools never cover the map`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto(`/?board=${board}#/projects`)
    const projects = await page.evaluate(async (b) => {
      const r = await fetch(`./content/boards/${b}/projects.json`)
      return ((await r.json()) as { slug: string; wires: unknown[] }[]).map((p) => ({ slug: p.slug, n: p.wires.length }))
    }, board)
    expect(projects.length).toBeGreaterThan(0)
    for (const p of projects) {
      await page.goto(`/?board=${board}#/project/${p.slug}/build`)
      await expect(page.getByTestId('wiremap').locator('svg')).toBeVisible()
      for (let i = 0; i < p.n; i++) {
        const where = `${board} ${p.slug} wire ${i + 1}`
        for (const id of ['wiremap', 'wire-step', 'next-wire', 'show-all']) await expect(page.getByTestId(id), `${where}: ${id}`).toBeInViewport({ ratio: 1 })
        const fit = await page.evaluate(() => {
          const main = document.querySelector('main')!
          const rail = document.querySelector('[data-testid="rail"]')!
          const step = document.querySelector('[data-testid="wire-step"]')!
          const box = document.querySelector('.mapbox')!.getBoundingClientRect()
          const tools = document.querySelector('.maptools')!.getBoundingClientRect()
          const overlap = !(tools.right <= box.left || tools.left >= box.right || tools.bottom <= box.top || tools.top >= box.bottom)
          return {
            main: main.scrollHeight <= main.clientHeight + 1,
            rail: rail.scrollHeight <= rail.clientHeight + 1,
            step: step.scrollHeight <= step.clientHeight + 1,
            overlap,
          }
        })
        expect(fit, where).toEqual({ main: true, rail: true, step: true, overlap: false })
        if (i < p.n - 1) await page.getByTestId('next-wire').click()
      }
    }
  })
}

// ---------------- page width ----------------

test('content stops at 1600px on a very wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 })
  for (const url of ['/#/projects', '/#/project/02-traffic-light/build', '/#/project/02-traffic-light/code']) {
    await page.goto(url)
    await page.waitForLoadState('networkidle')
    const widest = await page.evaluate(() =>
      Math.max(...[...document.querySelectorAll('main > *, main > .in > *, .dock')].map((e) => e.getBoundingClientRect().width)),
    )
    expect(widest, url).toBeLessThanOrEqual(1600.5)
  }
})
