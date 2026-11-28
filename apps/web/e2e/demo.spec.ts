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

for (const path of ['/quote', '/simulator', '/rfq', '/compliance', '/alliance', '/dna', '/markets', '/buyers', '/roi', '/documents', '/passport', '/dojo', '/intake', '/settings', '/cluster']) {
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

test('a maker saves their own factory and the whole app uses it', async ({ page }) => {
  await page.goto('/intake')
  await page.getByRole('button', { name: 'Form', exact: true }).click()
  await page.getByRole('button', { name: 'Surgical instruments (sample)' }).click()
  await page.getByLabel('Workshop name').fill('Hamza Surgical Works')
  await page.getByRole('button', { name: 'Save and use my factory' }).click()
  await expect(page.getByRole('status')).toContainText('Saved')
  await page.goto('/dna')
  await expect(page.getByText('Hamza Surgical Works').first()).toBeVisible()
  await page.goto('/run')
  await page.getByTestId('start-run').click()
  await expect(page.getByTestId('decision')).toBeVisible({ timeout: 30_000 })
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/04-own-factory-run.png`, fullPage: true })
})

test('a pasted inquiry flows into pricing', async ({ page }) => {
  await page.goto('/rfq')
  await page.getByLabel('Buyer inquiry text').fill('Hello, we need 3,000 pcs hand stitched footballs size 5, target price USD 11.50 FOB Karachi, delivery Rotterdam. Regards, Anna')
  await page.getByRole('button', { name: /Translate for my factory/ }).click()
  await expect(page.getByText('now use this inquiry')).toBeVisible()
  await page.goto('/quote')
  await expect(page.getByText(/Quantity: 3,000 pcs/)).toBeVisible()
  await page.goto('/run')
  await page.getByTestId('start-run').click()
  await expect(page.getByTestId('decision')).toBeVisible({ timeout: 30_000 })
})

test('home icons take you to each part', async ({ page }) => {
  await page.goto('/')
  await page.locator('main').getByRole('link', { name: 'Price', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'ReverseQuote' })).toBeVisible()
})

test('assistant answers in English, Urdu and Roman Urdu', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('button', { name: 'Ask by voice' }).click()
  const box = page.getByRole('dialog', { name: 'Voice assistant' })
  const ask = async (q: string, n: number) => {
    await box.getByLabel('Your question').fill(q)
    await box.getByRole('button', { name: 'Send' }).click()
    const reply = box.getByTestId('agent-reply').nth(n)
    await expect(reply).toBeVisible({ timeout: 30_000 })
    return reply
  }
  await expect(await ask('What is my lowest price?', 0)).toContainText('8.36')
  await expect(await ask('میری کم از کم قیمت کیا ہے؟', 1)).toContainText(/[\u0600-\u06ff]{3}/)
  const roman = await ask('meri kam az kam qeemat kya hai?', 2)
  await expect(roman).toContainText(/hai|se|aap/i)
  await roman.getByRole('button', { name: /Open/ }).click()
  await expect(page.getByRole('heading', { name: 'ReverseQuote' })).toBeVisible()
  expect(errors).toEqual([])
})

test('interface switches to Urdu and Roman Urdu', async ({ page }) => {
  await page.goto('/quote')
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Roman' }).click()
  await expect(page.getByRole('heading', { name: 'Qeemat ka hisaab' })).toBeVisible()
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'اردو' }).click()
  await expect(page.getByRole('heading', { name: 'قیمت کا حساب' })).toBeVisible()
})
