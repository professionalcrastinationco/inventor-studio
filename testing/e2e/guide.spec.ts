import { expect, test, type Locator, type Page } from '@playwright/test'

// Every test starts with empty progress (fresh context = fresh localStorage).

async function expectInViewport(page: Page, loc: Locator) {
  const box = await loc.boundingBox()
  expect(box, 'element has a box').not.toBeNull()
  const vp = page.viewportSize()!
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 0.5)
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 0.5)
}

test('home shows Start Here first, the AI pill and the status chip', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.getByTestId('progress-count')).toHaveText('0 of 12 projects done')
  await expect(page.getByRole('link', { name: 'Start Here' }).last()).toBeVisible()
  await expect(page.getByTestId('ai-pill').first()).toHaveText('AI-written guide · may contain mistakes')
  await expect(page.getByTestId('status-chip').first()).toHaveText('Not connected')
})

test('Start Here flow: 5 steps, then marked done', async ({ page }) => {
  await page.goto('/#/start/1')
  const titles = ['Before You Start', 'Meet Your ESP32', 'Set Up Your Board', 'How a Breadboard Works', 'Put the ESP32 on Your Breadboards']
  for (let i = 0; i < titles.length; i++) {
    await expect(page.getByTestId('start-step-title')).toHaveText(`${i + 1}. ${titles[i]}`)
    if (i === 1) await expect(page.getByTestId('pin-cheat-sheet')).toContainText('D13')
    if (i === 2) await expect(page.getByTestId('setup-board-button')).toHaveText('Set Up My Board')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(page).toHaveURL(/#\/projects$/)
  await page.goto('/#/')
  await expect(page.getByRole('link', { name: 'Continue: Project 1' })).toBeVisible()
  // Back works
  await page.goto('/#/start/3')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByTestId('start-step-title')).toHaveText('2. Meet Your ESP32')
})

for (const slug of ['02-traffic-light', '09-joystick-robot-arm', '06-reaction-race', '01-hello-blink']) {
  test(`wire stepper highlights each net and fits 1280x720: ${slug}`, async ({ page }) => {
    await page.goto(`/#/project/${slug}/build`)
    const map = page.getByTestId('wiremap')
    await expect(map.locator('svg')).toBeVisible()
    const nets = await page.evaluate(async (s) => {
      const r = await fetch(`./content/boards/esp32/projects.json`)
      const all = (await r.json()) as { slug: string; wires: { net: string | number }[] }[]
      return all.find((p) => p.slug === s)!.wires.map((w) => String(w.net))
    }, slug)

    for (let i = 0; i < nets.length; i++) {
      const net = nets[i]!
      await expect(map).toHaveAttribute('data-active-net', net)
      await expect(map).toHaveAttribute('data-mode', 'step')
      // the net group is highlighted and nothing else is
      await expect(map.locator(`g.net[data-net="${net}"]`)).toHaveAttribute('data-state', 'active')
      await expect
        .poll(() => map.locator('[data-state="active"]').evaluateAll((els) => els.every((e) => e.getAttribute('data-net') === els[0]!.getAttribute('data-net'))))
        .toBe(true)
      const other = nets.find((n) => n !== net)
      if (other) {
        // Dimming fades over 0.2s (CSS transition), so the wire that was just
        // active is still mid-fade right after Next Wire: retry, don't read once.
        const otherNet = map.locator(`g.net[data-net="${other}"]`).first()
        await expect.poll(async () => Number(await otherNet.evaluate((e) => getComputedStyle(e).opacity))).toBeLessThan(0.5)
      }
      // the wire list in the trail marks this wire as the current one
      const rows = page.getByTestId('wire-list').locator('li')
      await expect(rows).toHaveCount(nets.length)
      await expect(rows.nth(i)).toHaveAttribute('aria-current', 'step')
      await expect(page.getByTestId('wire-list').locator('[aria-current]')).toHaveCount(1)
      // map + current wire step + its buttons all visible without scrolling
      await expectInViewport(page, map)
      await expectInViewport(page, page.getByTestId('wire-step'))
      await expectInViewport(page, page.getByTestId('next-wire'))
      await expect(page.getByTestId('next-wire')).toHaveText(i === nets.length - 1 ? 'Next: Code' : 'Next Wire')
      await expectInViewport(page, page.getByRole('button', { name: 'Show All' }))
      expect(await page.locator('main').evaluate((m) => m.scrollHeight <= m.clientHeight + 1), 'no scroll in main').toBe(true)
      await page.getByTestId('next-wire').click()
    }
    // the last wire's button goes on to Code
    await expect(page).toHaveURL(new RegExp(`${slug}/code$`))
    await page.goto(`/#/project/${slug}/build`)
    await expect(page.getByTestId('wire-list').locator('[data-done]')).toHaveCount(nets.length)
    await expect(map).toHaveAttribute('data-mode', 'all')
    // images inside the inlined SVG resolve
    const broken = await map.locator('image').evaluateAll(async (imgs) => {
      const hrefs = imgs.map((i) => i.getAttribute('href')!)
      const res = await Promise.all(hrefs.map((h) => fetch(h).then((r) => r.ok && (r.headers.get('content-type') ?? '').startsWith('image/'))))
      return hrefs.filter((_, i) => !res[i])
    })
    expect(broken).toEqual([])
  })
}

test('wire sentence wording and Show All / Back', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/build')
  await expect(page.getByTestId('wire-sentence')).toHaveText('D13 → 220 Ω resistor → Red')
  await expect(page.getByTestId('wire-leg')).toHaveText('+ leg (the long one)')
  await page.getByRole('button', { name: 'Show All' }).click()
  await expect(page.getByTestId('wiremap')).toHaveAttribute('data-mode', 'all')
  await page.getByRole('button', { name: 'Next Wire' }).click()
  await expect(page.getByTestId('wire-sentence')).toHaveText('D14 → 220 Ω resistor → Yellow')
  await expect(page.getByTestId('wire-leg')).toHaveText('+ leg (the long one)')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByTestId('wiremap')).toHaveAttribute('data-active-net', '0')
})

test('board query parameter switches to GPIO labels', async ({ page }) => {
  await page.goto('/?board=esp32c3#/project/02-traffic-light/build')
  await expect(page.getByTestId('wire-sentence')).toHaveText(/^GPIO 3 → /)
  await expect(page.getByTestId('wiremap').locator('text', { hasText: 'GPIO 3' })).toHaveCount(1)
})

test('project done flow: It Worked! marks done and offers Level Up / Next Project', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/test')
  await page.getByTestId('it-worked').click()
  await expect(page.getByTestId('worked-panel')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Level Up' })).toBeVisible()
  await page.getByRole('link', { name: 'Next Project' }).click()
  await expect(page).toHaveURL(/03-birthday-song-machine\/gather$/)
  await page.goto('/#/projects')
  await expect(page.getByTestId('project-card-2').getByTestId('done-check')).toBeVisible()
  await expect(page.getByTestId('project-card-1')).toContainText('Next Up')
  await page.goto('/#/')
  await expect(page.getByTestId('progress-count')).toHaveText('1 of 12 projects done')
})

test('Not Yet shows the tip, Debug Detective rows and the grown-up line', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/test')
  await page.getByTestId('not-yet').click()
  const panel = page.getByTestId('not-yet-panel')
  await expect(panel).toContainText('Light never changes?')
  await expect(panel.getByTestId('debug-table')).toBeVisible()
  await expect(panel).toContainText('Still stuck? The AI may have made a mistake! Ask a grown-up.')
})

test('Open Code on a level-up card jumps to the Code tab', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/levelup')
  await expect(page.getByTestId('open-code')).toHaveCount(2) // the "Play" card has none
  await page.getByTestId('open-code').first().click()
  await expect(page).toHaveURL(/02-traffic-light\/code$/)
  await expect(page.getByTestId('code-view')).toContainText('Pin(13, Pin.OUT)')
})

test('without Web Serial the guide still works and board features say why', async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error remove Web Serial for this test
    delete Navigator.prototype.serial
  })
  await page.goto('/#/project/01-hello-blink/code')
  await expect(page.getByTestId('no-serial')).toHaveText('Use Chrome or Edge on a laptop, desktop or Chromebook to talk to your board.')
  await page.goto('/#/start/3')
  await expect(page.getByTestId('no-serial')).toBeVisible()
})

test('reset my progress uses an in-page confirm', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/test')
  await page.getByTestId('it-worked').click()
  // the reset link lives at the foot of the list pages (and in the narrow menu)
  await page.goto('/#/projects')
  page.on('dialog', () => {
    throw new Error('native dialog used')
  })
  await page.getByRole('button', { name: 'Reset my progress' }).click()
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await page.goto('/#/')
  await expect(page.getByTestId('progress-count')).toHaveText('0 of 12 projects done')
})

test('every project: wire panel never overflows and no raw ** shows on any tab', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/#/projects')
  const projects = await page.evaluate(async () => {
    const r = await fetch('./content/boards/esp32/projects.json')
    return ((await r.json()) as { slug: string; wires: unknown[] }[]).map((p) => ({ slug: p.slug, n: p.wires.length }))
  })
  for (const p of projects) {
    await page.goto(`/#/project/${p.slug}/build`)
    await expect(page.getByTestId('wiremap').locator('svg')).toBeVisible()
    for (let i = 0; i < p.n; i++) {
      const fits = await page.getByTestId('wire-step').evaluate((e) => e.scrollHeight <= e.clientHeight + 1)
      expect(fits, `${p.slug} wire ${i + 1} fits its panel`).toBe(true)
      await expectInViewport(page, page.getByTestId('wire-step'))
      await page.getByTestId('next-wire').click()
    }
    for (const tab of ['gather', 'test', 'levelup']) {
      await page.goto(`/#/project/${p.slug}/${tab}`)
      await expect(page.getByTestId(`${tab}-tab`)).toBeVisible()
      if (tab === 'test') await page.getByTestId('not-yet').click()
      expect(await page.locator('main').innerText(), `${p.slug}/${tab}`).not.toContain('**')
    }
  }
})

test('print renders the project sheet (map, wires, code)', async ({ page }) => {
  await page.goto('/#/project/02-traffic-light/build')
  await expect(page.getByTestId('print-map').locator('svg')).toBeAttached()
  await page.emulateMedia({ media: 'print' })
  const sheet = page.locator('.print-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('D27 → 100 Ω resistor → Green, + leg (the long one)')
  await expect(sheet).toContainText('Pin(26, Pin.IN, Pin.PULL_UP)')
  await expect(page.getByTestId('project-page')).toBeHidden()
  const box = await sheet.boundingBox()
  expect(box!.height).toBeGreaterThan(800) // not clipped to the screen height
  if (process.env.SCREENSHOTS) await page.pdf({ path: '.0/SCREENSHOTS/2026-11-28_print-p02.pdf', format: 'A4' })
})

test('a project made for the kit board only shows "Not ready for your board yet" on other boards', async ({ page }) => {
  // Pretend Project 12 has not been made for the C3 yet (drop it from that board's list).
  await page.route('**/content/boards/esp32c3/projects.json', async (route) => {
    const res = await route.fetch()
    const list = (await res.json()) as { slug: string }[]
    await route.fulfill({ response: res, json: list.filter((p) => p.slug !== '12-wi-fi-control-panel') })
  })
  await page.goto('/?board=esp32c3#/projects')
  const card = page.getByTestId('project-card-12')
  await expect(card).toContainText('Not ready for your board yet')
  await expect(card).toHaveAttribute('data-not-ready', '')
  await expect(page.getByTestId('project-card-11')).not.toHaveAttribute('data-not-ready')
  await card.click()
  await expect(page.getByRole('heading', { name: 'Not ready for your board yet' })).toBeVisible()
  // the kit board still lists it normally
  await page.goto('/?board=esp32#/projects')
  await expect(page.getByTestId('project-card-12')).not.toHaveAttribute('data-not-ready')
})
