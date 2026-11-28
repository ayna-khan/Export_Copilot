// Builds docs/Export_Copilot_Deck.pdf and a silent backup demo video from the running app.
// Usage (app running with the web build served):  BASE=http://127.0.0.1:8765 node scripts/make-deck.mjs
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, renameSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const BASE = process.env.BASE ?? 'http://127.0.0.1:8765'
const out = resolve(root, 'docs')
const tmp = resolve(root, 'apps/web/test-results/deck')
mkdirSync(tmp, { recursive: true })

const browser = await chromium.launch()
const size = { width: 1280, height: 720 }

// ---------- screenshots ----------
const page = await browser.newPage({ viewport: size })
const shot = async (name) => { await page.screenshot({ path: `${tmp}/${name}.png` }) }
const open = async (path) => { await page.goto(BASE + path); await page.waitForLoadState('networkidle'); await page.waitForTimeout(900) }
await open('/run')
await page.getByTestId('start-run').click()
await page.getByTestId('decision').waitFor({ timeout: 30000 })
await page.waitForTimeout(800)
await shot('run')
await open('/rfq'); await page.mouse.wheel(0, 420); await page.waitForTimeout(500); await shot('rfq')
await open('/quote'); await shot('quote')
await open('/simulator'); await shot('simulator')
await open('/alliance'); await shot('alliance')

// ---------- deck ----------
const img = (n) => `data:image/png;base64,${readFileSync(`${tmp}/${n}.png`).toString('base64')}`
const font = (w) => `data:font/woff2;base64,${readFileSync(resolve(root, `apps/web/node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-${w}-normal.woff2`)).toString('base64')}`
const slide = (title, body, kicker = '') => `<section><div class="bar"></div>${kicker ? `<div class="k">${kicker}</div>` : ''}<h2>${title}</h2>${body}<footer>Export Copilot · Team Ayna &amp; Adan · Capital Youth Expo Hackathon 2026</footer></section>`
const li = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`
const screen = (title, kicker, name, items) => slide(title, `<div class="two"><div>${li(items)}</div><img src="${img(name)}"></div>`, kicker)

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:J;font-weight:400;src:url(${font(400)})}@font-face{font-family:J;font-weight:800;src:url(${font(800)})}
@page{size:1280px 720px;margin:0}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:J,sans-serif;color:#12261A}section{width:1280px;height:720px;padding:60px 70px;position:relative;overflow:hidden;page-break-after:always;background:#F3FAF5}
.bar{position:absolute;left:0;top:0;width:100%;height:12px;background:linear-gradient(90deg,#01411C 0 80%,#C9A227 80%)}
.k{color:#8a6d12;font-size:17px;font-weight:800;letter-spacing:2px;text-transform:uppercase}h2{font-size:42px;color:#01411C;margin:6px 0 26px;font-weight:800;line-height:1.15}
ul{list-style:none}li{font-size:23px;line-height:1.4;margin-bottom:18px;padding-left:28px;position:relative}li:before{content:'◆';color:#C9A227;position:absolute;left:0}
.two{display:grid;grid-template-columns:390px 1fr;gap:34px}.two li{font-size:19px}.two img{width:100%;border-radius:14px;border:1px solid #D7E5DB;box-shadow:0 12px 30px #01411c22}
footer{position:absolute;bottom:22px;left:70px;font-size:13px;color:#4A5F52}b{color:#01411C}
.cover{background:#01411C;color:#fff;display:flex;flex-direction:column;justify-content:center}.cover h1{font-size:76px;font-weight:800}.cover p{font-size:28px;margin-top:18px;color:#E6F4EA}.cover b{color:#C9A227}
.flow{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.flow div{background:#fff;border:1px solid #D7E5DB;border-radius:14px;padding:18px;font-size:19px;min-height:120px}.flow b{display:block;font-size:15px;color:#8a6d12;margin-bottom:8px}
.note{margin-top:28px;font-size:21px}
</style>
<section class="cover"><h1>Export Copilot</h1><p><b>Your factory is local. Your opportunities aren't.</b></p><p>Export intelligence for Pakistan's small manufacturers, starting in Sialkot</p><p style="font-size:20px">Ayna &amp; Adan · Capital Youth Expo Hackathon 2026</p></section>
${slide('A world-class football, and an email he cannot confidently answer', li(['A Sialkot workshop owner with 40 families depending on him gets a German buyer inquiry.', 'Can I make it in time? What price loses money? Which certificate is missing? Is this buyer a scam?', 'Answering takes days of calls, spreadsheets and guesswork.', 'Pakistan’s makers do not lack talent. They lack access to intelligence.']), 'The problem')}
${slide('Work backwards from what the factory can make', `<div class="flow">${['Export DNA', 'Markets', 'Buyers', 'RFQ understood', 'Feasibility', 'ReverseQuote', 'Compliance', 'Trust Shield', 'Factory Alliance', 'Deal Pre-Mortem', 'GO / NO-GO package'].map((s, i) => `<div><b>STEP ${i + 1}</b>${s}</div>`).join('')}</div><p class="note">One button, streamed live. In the demo scenario: from buyer email to a priced, risk-checked, compliance-checked recommendation <b>in under 10 seconds on screen</b> (simulated demo data).</p>`, 'Flagship · Reverse Engineering Run')}
${screen('Watch it think', 'Live demo', 'run', ['11 isolated stages; one failure never stops the run', 'Ends in GO, GO WITH CONDITIONS or NO-GO with reasons', 'A product you do not make is NO-GO, never a made-up price'])}
${screen('The buyer’s email, understood', 'RFQ Translator', 'rfq', ['Each field linked to its exact source sentence', 'Missing details become questions to send', 'Hidden instructions in a message are ignored', 'Scam indicators with safeguards'])}
${screen('Priced backwards, by code', 'ReverseQuote', 'quote', ['Break-even, walk-away, anchor, minimum quantity', 'Decimal arithmetic with unit and property tests', 'Tap a number to see formula, inputs and source'])}
${screen('5,000 futures before saying yes', 'Deal Simulator', 'simulator', ['Delays, FX, raw materials, late payment, defects', 'Cash gap and what matters most', 'Safer terms re-simulated'])}
${screen('Small factories, one big order', 'Alliance Builder', 'alliance', ['OR-Tools CP-SAT splits stages across workshops', 'Capacity, minimum quantities, lead time, certificates', 'Partner profiles are simulated'])}
${slide('Why it can be trusted', li(['<b>AI for understanding, code for money.</b> The model never calculates a quoted number.', '<b>Provenance on screen:</b> Verified, Public source, You declared, AI suggested, Simulated.', '<b>Honest data:</b> demo buyers, partners and market scores are labelled SIMULATED; unchecked rules say “Needs verification”.', '<b>Private by default:</b> your factory profile stays in your browser; share links expire and can be revoked.', '<b>Decision support</b>, not legal or customs advice.']), 'Glass-box and safety')}
${slide('How it is built', li(['React + TypeScript PWA · FastAPI · SQLAlchemy + Postgres · Server-Sent Events', 'Groq (free tier): gpt-oss-120b, Qwen 3.8 vision, Whisper; rule-based fallback without it', 'Deterministic engines: pricing, feasibility, Monte-Carlo, matching, CP-SAT alliance and certificate ROI', 'Voice assistant that answers in English, Urdu and Roman Urdu · photo and form intake · PDF and WhatsApp outputs', 'Automated tests: API, engines, injection, isolation and end-to-end']), 'Technical execution')}
${slide('Impact and viability', li(['Days of work become minutes; fewer loss-making and fraudulent orders accepted.', 'Free for small makers → subscription for growing exporters → chamber and association licensing → qualified leads and commissions.', 'Cluster Intelligence shows trade bodies which certificates block the most orders.', 'These are plans to be validated with makers; no pilot has run yet.']), 'Business model')}
${slide('Roadmap and our ask', li(['Pilot with a Sialkot chamber or association and 10 to 20 makers', 'Real buyer-signal adapters and verified market statistics', 'Partner onboarding for factory alliances', 'Then Faisalabad and Gujranwala', '<b>Made in Pakistan. Sold to the world.</b>']), 'Next')}
`
await page.setContent(html, { waitUntil: 'networkidle' })
await page.pdf({ path: `${out}/Export_Copilot_Deck.pdf`, width: '1280px', height: '720px', printBackground: true })
await page.close()

// ---------- silent backup video (add voice-over from docs/DEMO_SCRIPT.md) ----------
const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: tmp, size } })
const v = await ctx.newPage()
const pause = (ms) => v.waitForTimeout(ms)
const scroll = async (n = 4) => { for (let i = 0; i < n; i++) { await v.mouse.wheel(0, 220); await pause(700) } }
await v.goto(BASE + '/'); await pause(5000)
await v.getByRole('link', { name: /Try the Sialkot demo/ }).first().click(); await pause(2000)
await v.getByTestId('start-run').click(); await v.getByTestId('decision').waitFor({ timeout: 30000 }); await pause(3500); await scroll(4); await pause(2000)
await v.goto(BASE + '/rfq'); await pause(2500); await scroll(4); await pause(2000)
await v.goto(BASE + '/quote'); await pause(3000)
await v.getByRole('button', { name: /Walk-away/ }).first().click(); await pause(4000); await v.keyboard.press('Escape'); await pause(800); await scroll(3)
await v.goto(BASE + '/simulator'); await pause(3500); await v.getByRole('checkbox').uncheck(); await pause(3500); await scroll(4)
await v.goto(BASE + '/alliance'); await pause(4000); await scroll(2)
await v.goto(BASE + '/run'); await pause(1000); await v.getByLabel('Buyer inquiry to test').selectOption('rfq-scam'); await v.getByTestId('start-run').click(); await v.getByTestId('decision').waitFor({ timeout: 30000 }); await pause(4000)
await v.goto(BASE + '/'); await pause(2500); await v.getByRole('button', { name: 'Ask by voice' }).click(); await pause(1200)
const box = v.getByRole('dialog', { name: 'Voice assistant' })
await box.getByLabel('Your question').pressSequentially('meri kam az kam qeemat kya hai?', { delay: 40 }); await box.getByRole('button', { name: 'Send' }).click(); await pause(4500)
await v.goto(BASE + '/documents'); await pause(3000); await scroll(2); await pause(1000)
const video = v.video()
await ctx.close()
renameSync(await video.path(), `${out}/demo-backup.webm`)
await browser.close()
console.log('done')
