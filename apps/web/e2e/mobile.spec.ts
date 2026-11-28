import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 360, height: 780 } })

test('mobile 360px: main screens have no horizontal scroll', async ({ page }) => {
  for (const path of ['/', '/run', '/intake', '/cluster', '/rfq', '/quote']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/m${path.replace('/', '-')}.png`, fullPage: false })
    expect(overflow).toBeLessThanOrEqual(1)
  }
  // phone bottom bar: voice assistant and icon menu
  await page.goto('/quote')
  await page.getByRole('navigation', { name: 'Quick' }).getByRole('button', { name: 'Voice assistant' }).click()
  await expect(page.getByRole('dialog', { name: 'Voice assistant' })).toBeVisible()
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/m-agent.png` })
  await page.getByRole('button', { name: 'Close assistant' }).click()
  await page.getByRole('navigation', { name: 'Quick' }).getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Risk' }).click()
  await expect(page.getByRole('heading', { name: 'Deal Simulator' })).toBeVisible()
})
