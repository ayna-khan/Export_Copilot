import { expect, test } from '@playwright/test'

const SHOTS = process.env.E2E_SHOTS // optional folder for screenshots

test('demo path: landing → reverse engineering run → decision', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Made in Pakistan/ })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/01-landing.png`, fullPage: false })
  await page.getByRole('link', { name: /Try the Sialkot demo/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Reverse Engineering Run' })).toBeVisible()
  await page.getByTestId('start-run').click()
  await expect(page.getByTestId('decision')).toHaveText('GO WITH CONDITIONS', { timeout: 30_000 })
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/02-run.png`, fullPage: true })
  // Glass-box: tapping a number opens the explanation drawer
  await page.getByRole('button', { name: /Walk-away/ }).first().click()
  await expect(page.getByRole('dialog')).toContainText('Formula')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/03-explain.png` })
  expect(errors).toEqual([])
})

test('scam inquiry is flagged NO-GO', async ({ page }) => {
  await page.goto('/run')
  await page.getByLabel('Buyer inquiry to test').selectOption('rfq-scam')
  await page.getByTestId('start-run').click()
  await expect(page.getByTestId('decision')).toHaveText('NO-GO', { timeout: 30_000 })
})

for (const path of ['/quote', '/simulator', '/rfq', '/compliance', '/alliance', '/dna', '/markets', '/buyers', '/roi', '/documents', '/passport', '/dojo', '/intake', '/settings']) {
  test(`page renders without errors: ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(800)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p${path.replace('/', '-')}.png`, fullPage: true })
    await expect(page.locator('main h1').first()).toBeVisible()
    expect(errors).toEqual([])
  })
}
