import { expect, test, type Page } from '@playwright/test'
import { FIRMWARE_BUILD } from '../../frontend/src/board/flasher'

// Runs against the BUILT site (vite preview), never the dev server: the service
// worker only exists in the build. Command: npm run test:offline

/** Every <img> on the page has decoded (naturalWidth > 0). Scrolls lazy ones into view first. */
async function expectImagesLoaded(page: Page, selector: string, min = 1) {
  const imgs = page.locator(selector)
  await expect.poll(() => imgs.count()).toBeGreaterThanOrEqual(min)
  for (const img of await imgs.all()) {
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth)).toBeGreaterThan(0)
  }
}

test('after one visit the whole site works offline', async ({ page, context }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await expect(page.getByTestId('progress-count')).toBeVisible()

  // Wait until the service worker has installed (precache done), is active and controls this page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
    }
  })

  await context.setOffline(true)
  await page.reload()

  // Home
  await expect(page.getByTestId('progress-count')).toHaveText('0 of 12 projects done')
  await expectImagesLoaded(page, 'main img')
  const hero = await page.locator('main img').first().getAttribute('src')
  expect(hero).toMatch(/esp32_hero\.webp$/)

  // A project's Build tab: the inlined map and every part picture inside it
  await page.goto('/#/project/06-reaction-race/build')
  const map = page.getByTestId('wiremap')
  await expect(map.locator('svg')).toBeVisible()
  await expect(page.getByTestId('wire-sentence')).toContainText('D13')
  await expect(page.getByTestId('wire-list').locator('li').first()).toHaveAttribute('aria-current', 'step')
  const hrefs = await map.locator('image').evaluateAll((els) => els.map((e) => e.getAttribute('href')!))
  expect(hrefs.length).toBeGreaterThan(0)
  const widths = await page.evaluate(
    (list) =>
      Promise.all(
        list.map(
          (h) =>
            new Promise<number>((resolve) => {
              const img = new Image()
              img.onload = () => resolve(img.naturalWidth)
              img.onerror = () => resolve(0)
              img.src = h
            }),
        ),
      ),
    hrefs,
  )
  expect(widths.every((w) => w > 0), `map images: ${hrefs.join(', ')}`).toBe(true)

  // Code tab: CodeMirror (a lazy chunk) and the project's code
  await page.goto('/#/project/06-reaction-race/code')
  await expect(page.getByTestId('code-view')).toContainText('Pin(')

  // The three self-hosted fonts load offline (no font CDN anywhere)
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(['800 40px "Outfit Variable"', '400 20px "Inter Variable"', '400 20px "JetBrains Mono Variable"'].map((f) => document.fonts.load(f)))
    const cached: string[] = []
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) if (req.url.endsWith('.woff2')) cached.push(req.url)
    return {
      outfit: document.fonts.check('800 40px "Outfit Variable"'),
      inter: document.fonts.check('400 20px "Inter Variable"'),
      mono: document.fonts.check('400 20px "JetBrains Mono Variable"'),
      cached: ['outfit-latin-wght', 'inter-latin-wght', 'jetbrains-mono-latin-wght'].map((n) => cached.some((u) => u.includes(n))),
    }
  })
  expect(fonts.outfit && fonts.inter && fonts.mono, 'fonts load offline').toBe(true)
  expect(fonts.cached, 'Outfit, Inter and JetBrains Mono woff2 are precached').toEqual([true, true, true])

  // A C3 board's Code tab too (all four boards are cached)
  await page.goto('/?board=esp32c3#/project/02-traffic-light/code')
  await expect(page.getByTestId('code-view')).toContainText('Pin(')

  // Parts
  await page.goto('/#/parts')
  await expectImagesLoaded(page, 'main img', 20)

  // Firmware and helper files come from the cache
  const files = await page.evaluate(async (build) => {
    const check = async (url: string) => {
      const cached = await caches.match(new URL(url, document.baseURI).href, { ignoreSearch: true })
      const res = await fetch(url)
      return { url, cached: !!cached, ok: res.ok, size: (await res.arrayBuffer()).byteLength }
    }
    return Promise.all([
      check(`firmware/ESP32_GENERIC-${build}.bin`),
      check(`firmware/ESP32_GENERIC_C6-${build}.bin`),
      check('helpers/ssd1306.py'),
      check('helpers/ir_rx/nec.py'),
    ])
  }, FIRMWARE_BUILD)
  for (const f of files) {
    expect(f.cached, `${f.url} is in the offline cache`).toBe(true)
    expect(f.ok, `${f.url} loads offline`).toBe(true)
  }
  expect(files[0]!.size).toBeGreaterThan(1_000_000)

  // The lazy chunks (CodeMirror was used above; esptool-js and its chip stubs
  // only load for Set Up My Board) are in the offline cache and load offline.
  const lazy = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) urls.push(req.url)
    const esptool = urls.find((u) => /\/assets\/esptoolDeps-[^/]+\.js/.test(u))
    const stubs = urls.filter((u) => /\/assets\/esp32(s3|c3|c6)?-[^/]+\.js/.test(u))
    let loaded = false
    if (esptool) loaded = typeof (await import(/* @vite-ignore */ esptool)).esptoolDeps?.createLoader === 'function'
    return { esptool: !!esptool, loaded, stubs: stubs.length }
  })
  expect(lazy.esptool, 'esptool-js chunk is cached').toBe(true)
  expect(lazy.loaded, 'esptool-js chunk loads offline').toBe(true)
  expect(lazy.stubs, 'chip stub chunks for ESP32, S3, C3, C6 are cached').toBeGreaterThanOrEqual(4)
  expect(files[2]!.size).toBeGreaterThan(1_000)
})
