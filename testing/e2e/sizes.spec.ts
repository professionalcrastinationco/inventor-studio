import { expect, test, type Page } from '@playwright/test'
import type { FakeBoardConfig } from '../../frontend/src/state/boardBackend'

// The spec's "Look and feel": "Click targets ≥ 48px. Body text ≥ 18px."
// Sweeps every main screen at 1280x720 (and the narrow top bar) and checks:
//  - every visible button, tab, nav item and button-like link is at least 48 x 48 px
//  - every visible piece of text is at least 18px
// The ONLY things allowed to be smaller are listed here, each with its reason.

const MIN_TARGET = 48
const MIN_TEXT = 18

/** Click targets that may be smaller than 48px. */
const TARGET_EXEMPT: { why: string; selector: string }[] = [
  { why: 'the spec calls it a small link: "Reset my progress"', selector: '[data-testid="reset-progress"]' },
  { why: 'the spec calls it a small link: "Board setup"', selector: '[data-testid="board-setup-link"]' },
  { why: 'inline text link inside a sentence (CP210x driver help)', selector: '[data-testid="driver-help"] a' },
  {
    why: 'inline "Debug Detective" / "Build Tab" text link inside a banner or board message',
    selector: [
      'error-debug-link',
      'error-build-link',
      'upload-hint-debug-link',
      'wrong-chip-debug-link',
      'action-error-debug-link',
      'board-message-debug-link',
    ]
      .map((id) => `[data-testid="${id}"]`)
      .join(', '),
  },
]

/** Text that may be smaller than 18px. */
const TEXT_EXEMPT: { why: string; selector: string }[] = [
  { why: 'the two small links the spec names', selector: '[data-testid="reset-progress"], [data-testid="board-setup-link"]' },
  { why: 'pills, badges and labels that are not clickable (level, Team-up, Next up, AI pill, status chip, step numbers, Bonus part, the wire indicator chips under the wire sentence)', selector: '[data-badge]' },
  { why: 'eyebrow, caption and meta text ("WIRE 1 OF 7", "Guide for: ...", main.py and Output panel titles, firmware version)', selector: '[data-caption]' },
  { why: 'table headers', selector: 'th' },
  { why: 'the code editor (the spec sets it separately: 20px or more)', selector: '.cm-editor' },
  { why: 'the Output panel text (the spec sets it separately: monospace)', selector: '[data-testid="output"]' },
  { why: 'SVG map labels', selector: 'svg' },
]

interface Problem {
  kind: 'target' | 'text'
  what: string
  size: string
}

async function audit(page: Page): Promise<Problem[]> {
  return page.evaluate(
    ({ MIN_TARGET, MIN_TEXT, targetExempt, textExempt }) => {
      const out: { kind: 'target' | 'text'; what: string; size: string }[] = []
      const visible = (el: Element) => {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
        const r = el.getBoundingClientRect()
        return r.width > 1 && r.height > 1
      }
      const describe = (el: Element) => {
        const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50)
        const id = el.getAttribute('data-testid')
        return `<${el.tagName.toLowerCase()}${id ? ` data-testid=${id}` : ''}> "${t || el.getAttribute('aria-label') || ''}"`
      }
      const tExempt = targetExempt.join(', ')
      const xExempt = textExempt.join(', ')

      const targets = document.querySelectorAll('button, a[href], [role="tab"], [role="button"], label:has(input)')
      for (const el of targets) {
        if (!visible(el) || el.closest('.cm-editor')) continue
        if (el.closest(tExempt)) continue
        const r = el.getBoundingClientRect()
        if (r.height < MIN_TARGET - 0.5 || r.width < MIN_TARGET - 0.5)
          out.push({ kind: 'target', what: describe(el), size: `${Math.round(r.width)}x${Math.round(r.height)}` })
      }

      const seen = new Set<Element>()
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent?.trim()) continue
        const el = n.parentElement
        if (!el || seen.has(el)) continue
        seen.add(el)
        if (el.closest('script, style, noscript, .print-only, .sr-only')) continue
        if (el.closest(xExempt)) continue
        if (!visible(el)) continue
        const fs = parseFloat(getComputedStyle(el).fontSize)
        if (fs < MIN_TEXT - 0.01) out.push({ kind: 'text', what: describe(el), size: `${fs}px` })
      }
      return out
    },
    {
      MIN_TARGET,
      MIN_TEXT,
      targetExempt: TARGET_EXEMPT.map((e) => e.selector),
      textExempt: TEXT_EXEMPT.map((e) => e.selector),
    },
  )
}

async function expectSizesOk(page: Page, screen: string) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(150)
  const problems = await audit(page)
  expect(problems.map((p) => `${screen}: ${p.kind} ${p.size} ${p.what}`)).toEqual([])
}

async function useFake(page: Page, config: FakeBoardConfig = {}) {
  await page.addInitScript((c) => {
    window.__INVENTOR_FAKE_BOARD__ = c
  }, config)
}

/** One project done, Start Here done: Home shows "Continue", Projects shows a ✓ and "Next up". */
async function withOneDone(page: Page) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1')
      localStorage.setItem(
        'inventor-studio:progress',
        JSON.stringify({ startHereDone: true, projectsDone: ['01-hello-blink'], wiresDone: {} }),
      )
    }
  })
}

const SIMPLE: [string, string][] = [
  ['Home', '/#/'],
  ['Start Here 1', '/#/start/1'],
  ['Start Here 2', '/#/start/2'],
  ['Start Here 3', '/#/start/3'],
  ['Start Here 4', '/#/start/4'],
  ['Start Here 5', '/#/start/5'],
  ['Projects', '/#/projects'],
  ['Parts', '/#/parts'],
  ['Debug Detective', '/#/debug'],
  ['Bonus', '/#/bonus'],
  ['Gather', '/#/project/02-traffic-light/gather'],
  ['Build P1 (with How to Read a Map)', '/#/project/01-hello-blink/build'],
  ['Build P6', '/#/project/06-reaction-race/build'],
  ['Code (not connected)', '/#/project/06-reaction-race/code'],
  ['Test', '/#/project/02-traffic-light/test'],
  ['Level Up', '/#/project/02-traffic-light/levelup'],
  ['Build C3', '/?board=esp32c3#/project/02-traffic-light/build'],
]

test.describe('click targets 48px+ and text 18px+ at 1280x720', () => {
  test('exemption list is short and explained', () => {
    for (const e of [...TARGET_EXEMPT, ...TEXT_EXEMPT]) expect(e.why.length).toBeGreaterThan(10)
  })

  test('the sweep really catches a small button and small text', async ({ page }) => {
    await page.goto('/#/parts')
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => {
      const b = document.createElement('button')
      b.textContent = 'Tiny'
      b.style.cssText = 'height:30px;font-size:14px'
      document.querySelector('main')!.prepend(b)
    })
    const problems = await audit(page)
    expect(problems.some((p) => p.kind === 'target' && p.what.includes('Tiny'))).toBe(true)
    expect(problems.some((p) => p.kind === 'text' && p.what.includes('Tiny'))).toBe(true)
  })

  test('the wire chips are indicators, not buttons', async ({ page }) => {
    await page.goto('/#/project/06-reaction-race/build')
    await page.waitForSelector('[data-testid="wiremap"] svg')
    await expect(page.getByTestId('wire-list').locator('button, a')).toHaveCount(0)
  })

  for (const [name, url] of SIMPLE) {
    test(name, async ({ page }) => {
      await page.goto(url)
      await expectSizesOk(page, name)
    })
  }

  test('Home and Projects with one project done', async ({ page }) => {
    await withOneDone(page)
    await page.goto('/#/')
    await expect(page.getByRole('link', { name: 'Continue: Project 2' })).toBeVisible()
    await expectSizesOk(page, 'Home (one done)')
    await page.goto('/#/projects')
    await expectSizesOk(page, 'Projects (one done)')
  })

  test('Build: every wire step and the done step', async ({ page }) => {
    await page.goto('/#/project/09-joystick-robot-arm/build')
    await page.waitForSelector('[data-testid="wiremap"] svg')
    const n = await page.locator('[data-testid="wire-list"] li').count()
    for (let i = 0; i < n; i++) {
      await expectSizesOk(page, `Build P9 wire ${i + 1}`)
      await page.getByRole('button', { name: 'Next Wire' }).click()
    }
    await expectSizesOk(page, 'Build P9 done')
  })

  test('Test: It Worked! and Not Yet', async ({ page }) => {
    await page.goto('/#/project/02-traffic-light/test')
    await page.getByTestId('not-yet').click()
    await expectSizesOk(page, 'Test (Not Yet)')
    await page.getByTestId('it-worked').click()
    await expectSizesOk(page, 'Test (It Worked!)')
  })

  test('Code: connected with output, Show Graph, error banner, Reset Code confirm', async ({ page }) => {
    await useFake(page)
    await page.goto('/#/project/04-automatic-night-light/code')
    await expect(page.getByTestId('code-view')).toContainText('import time')
    await page.getByTestId('connect-side').click()
    await expect(page.getByTestId('status-chip').first()).toHaveText('Connected · ESP32')
    await page.getByTestId('upload').click()
    await expect(page.getByTestId('upload-status')).toHaveText('Uploaded!')
    await expect(page.getByTestId('output')).toContainText(/\d{3,4}/)
    await page.getByTestId('graph-toggle').click()
    await expectSizesOk(page, 'Code (connected, output, graph)')
    await page.locator('.cm-line', { hasText: 'import time' }).click()
    await page.keyboard.press('Home')
    await page.keyboard.type('  ')
    await page.getByTestId('upload').click()
    await expect(page.getByTestId('error-banner')).toBeVisible()
    await expectSizesOk(page, 'Code (error banner)')
    await page.getByTestId('reset-code').click()
    await expectSizesOk(page, 'Code (Reset Code confirm)')
  })

  test('Code and sidebar: board unplugged message', async ({ page }) => {
    await useFake(page, { portBusy: true })
    await page.goto('/#/project/01-hello-blink/code')
    await page.getByTestId('connect-side').click()
    await expect(page.getByTestId('board-message')).toBeVisible()
    await expectSizesOk(page, 'Code (port busy)')
    // the taller 18px message still leaves the sidebar footer on screen
    await expect(page.getByTestId('reset-progress').first()).toBeInViewport({ ratio: 1 })
    expect(await page.locator('aside').evaluate((a) => a.scrollHeight <= a.clientHeight + 1)).toBe(true)
  })

  test('sidebar with the longest board message (unknown chip) fits without scrolling', async ({ page }) => {
    await useFake(page, { machine: 'Generic ESP32S2 module with ESP32S2' })
    await page.goto('/#/project/01-hello-blink/code')
    await page.getByTestId('connect-side').click()
    await expect(page.getByTestId('board-message')).toBeVisible()
    await expectSizesOk(page, 'Sidebar (unknown chip)')
    await expect(page.getByTestId('reset-progress').first()).toBeInViewport({ ratio: 1 })
    expect(await page.locator('aside').evaluate((a) => a.scrollHeight <= a.clientHeight + 1)).toBe(true)
  })

  test('Reset my progress confirm', async ({ page }) => {
    await page.goto('/#/projects')
    await page.getByTestId('reset-progress').first().click()
    await expectSizesOk(page, 'Reset progress confirm')
    // the confirm floats: the sidebar does not grow a scrollbar and both buttons are on screen
    expect(await page.locator('aside').evaluate((a) => a.scrollHeight <= a.clientHeight + 1)).toBe(true)
    await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 1 })
  })

  test('narrow top bar (800 wide) with the menu open', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 })
    await page.goto('/#/project/01-hello-blink/build')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await expectSizesOk(page, 'Narrow (menu open)')
    // the five step tabs and Print stay on one row
    const tops = await page.getByTestId('project-tabs').locator('li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)
    await page.goto('/#/projects')
    await expectSizesOk(page, 'Narrow Projects')
  })
})
