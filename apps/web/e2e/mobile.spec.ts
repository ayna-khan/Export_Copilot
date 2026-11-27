import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 360, height: 780 } })

test('mobile 360px: landing and run have no horizontal scroll', async ({ page }) => {
  for (const path of ['/', '/run']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/m${path.replace('/', '-') || '-home'}.png`, fullPage: false })
    expect(overflow).toBeLessThanOrEqual(1)
  }
})
