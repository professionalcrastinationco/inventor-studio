import fs from 'node:fs'
import { expect, test } from '@playwright/test'

// Print button: the project sheet (map + wire list + code + what should happen)
// must fit on one or two A4 pages. With SCREENSHOTS=1 the PDFs are kept in
// .0/SCREENSHOTS/ to look at.

const CASES = [
  { board: 'esp32', slug: '01-hello-blink' },
  { board: 'esp32', slug: '06-reaction-race' },
  { board: 'esp32', slug: '12-wi-fi-control-panel' },
  { board: 'esp32c3', slug: '07-pocket-weather-station' },
]

/** Pages in a PDF made by Chromium (each page object is "/Type /Page"). */
const pdfPageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length

for (const c of CASES) {
  test(`print fits on one or two pages: ${c.board} ${c.slug}`, async ({ page }, info) => {
    await page.goto(`/?board=${c.board}#/project/${c.slug}/test`)
    const sheet = page.locator('.print-sheet')
    await expect(page.getByTestId('print-map').locator('svg')).toBeAttached()
    await expect(sheet.locator('pre')).toContainText('import')
    await page.waitForLoadState('networkidle')
    await page.emulateMedia({ media: 'print' })
    await expect(sheet).toBeVisible()
    await expect(page.getByTestId('project-page')).toBeHidden()
    await expect(page.locator('nav, aside, header').filter({ visible: true })).toHaveCount(0)

    // the whole map is inside the sheet (not clipped)
    const map = await page.getByTestId('print-map').boundingBox()
    const box = await sheet.boundingBox()
    expect(map!.width).toBeGreaterThan(400)
    expect(map!.x + map!.width).toBeLessThanOrEqual(box!.x + box!.width + 1)

    const file = process.env.SCREENSHOTS ? `.0/SCREENSHOTS/2026-11-28_print-${c.board}-${c.slug.slice(0, 2)}.pdf` : info.outputPath('print.pdf')
    const pdf = await page.pdf({ path: file, format: 'A4', printBackground: true })
    const pages = pdfPageCount(pdf)
    expect(pages, `${c.slug} printed on ${pages} pages`).toBeGreaterThanOrEqual(1)
    expect(pages, `${c.slug} printed on ${pages} pages`).toBeLessThanOrEqual(2)
    if (!process.env.SCREENSHOTS) fs.rmSync(file, { force: true })
  })
}
