import { Check, Copy, Download, FileText, Link2, Mic, MicOff, QrCode, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Badge, Card, ErrorBox, Loading, Logo, PageHeader, Skeleton, Stat, StatusPill } from '../components/ui'
import { API_URL, download, fmt, get, localStorageSafe, post, postBlob } from '../lib/api'
import { useApp } from '../lib/store'
import { Slider } from './Quote'

/* ---------------- Negotiation Dojo ---------------- */
interface Turn { session_id: string; buyer_message: string; buyer_offer: number | null; guardrail: string | null; done: boolean; scorecard: any; tip: string | null }
export function DojoPage() {
  const [persona, setPersona] = useState('hard')
  const [sid, setSid] = useState<string | null>(null)
  const [log, setLog] = useState<{ who: 'buyer' | 'you' | 'coach' | 'guard'; text: string }[]>([])
  const [msg, setMsg] = useState('')
  const [score, setScore] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [log])

  async function begin() {
    setScore(null); setBusy(true)
    const t = await post<Turn>('/api/dojo/start', { persona })
    setSid(t.session_id); setLog([{ who: 'buyer', text: t.buyer_message }, ...(t.tip ? [{ who: 'coach' as const, text: t.tip }] : [])]); setBusy(false)
  }
  async function send() {
    if (!sid || !msg.trim()) return
    const m = msg; setMsg(''); setLog((l) => [...l, { who: 'you', text: m }]); setBusy(true)
    try {
      const t = await post<Turn>('/api/dojo/reply', { session_id: sid, message: m })
      setLog((l) => [...l, ...(t.guardrail ? [{ who: 'guard' as const, text: t.guardrail }] : []), { who: 'buyer', text: t.buyer_message }, ...(t.tip ? [{ who: 'coach' as const, text: t.tip }] : [])])
      if (t.done) setScore(t.scorecard)
    } catch (e: any) { setLog((l) => [...l, { who: 'guard', text: e.message }]) } finally { setBusy(false) }
  }
  return (
    <div>
      <PageHeader eyebrow="Practise before the real call" title="Negotiation Dojo"
        subtitle="A simulated procurement manager negotiates the Nordfeld order with you. Your walk-away price is enforced as a guardrail, and you get a score and coaching at the end. Tips are based on business practice, not stereotypes." />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card>
          {!sid ? (
            <div className="space-y-4 text-center py-8">
              <p>Choose the buyer’s style:</p>
              <div className="flex flex-wrap justify-center gap-2">{[['hard', 'Tough on price'], ['analytical', 'Analytical'], ['relationship', 'Relationship-focused']].map(([k, l]) => (
                <button key={k} className={`chip min-h-[40px] px-4 text-sm ${persona === k ? 'bg-green-900 text-white' : 'bg-green-100 text-green-900'}`} onClick={() => setPersona(k)}>{l}</button>))}</div>
              <button className="btn-primary" onClick={begin} disabled={busy}>Start practice</button>
            </div>
          ) : (
            <>
              <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1" aria-live="polite">
                {log.map((l, i) => (
                  <div key={i} className={`flex ${l.who === 'you' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${l.who === 'you' ? 'bg-green-900 text-white' : l.who === 'buyer' ? 'bg-green-50' : l.who === 'guard' ? 'bg-red-100 font-semibold text-danger' : 'bg-gold-soft text-ink'}`}>
                      {l.who === 'coach' && <b className="mr-1">Coach:</b>}{l.who === 'buyer' && <b className="mr-1 text-green-900">Buyer:</b>}{l.text}</div>
                  </div>))}
                <div ref={end} />
              </div>
              {!score && <div className="mt-3 flex gap-2">
                <input className="input" placeholder="e.g. Our price is 9.80 with 30% advance" value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} aria-label="Your reply" />
                <button className="btn-primary" onClick={send} disabled={busy}><Send size={18} /></button></div>}
            </>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Your guardrails" badge="USER_DECLARED"><p className="text-sm">From ReverseQuote for this order. The coach warns you instantly if you go below your walk-away.</p></Card>
          {score && (
            <Card title="Scorecard">
              <div className="text-5xl font-extrabold text-green-900 tabular">{score.total}<span className="text-lg text-ink-soft">/100</span></div>
              <ul className="mt-3 space-y-1 text-sm">
                <li>Final price: <b>USD {score.final_price.toFixed(2)}</b></li><li>Your walk-away: USD {score.walk_away.toFixed(2)} · anchor: USD {score.anchor.toFixed(2)}</li>
                <li>Buyer’s hidden maximum was: <b>USD {score.buyer_reserve_revealed.toFixed(2)}</b></li><li>Concessions given: {score.concessions.length}</li><li>Terms secured: {score.terms_secured.join(', ') || 'none'}</li>
              </ul>
              <p className="mt-3 rounded-xl bg-gold-soft p-3 text-sm">{score.feedback}</p>
              <button className="btn-ghost mt-3" onClick={() => { setSid(null); setLog([]) }}>Practise again</button>
            </Card>)}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Export Passport ---------------- */
export function PassportPage() {
  const [share, setShare] = useState<{ id: string; url: string; expires_at: string; qr: string } | null>(null)
  const [days, setDays] = useState(14)
  const [revoked, setRevoked] = useState(false)
  const [demo, setDemo] = useState<any>(null)
  useEffect(() => { get<any>('/api/demo').then(setDemo) }, [])
  const cap = demo?.factory.capability
  async function create() { setRevoked(false); setShare(await post('/api/passport/share', { days_valid: days })) }
  async function revoke() { if (share) { await post(`/api/passport/revoke/${share.id}`); setRevoked(true) } }
  return (
    <div>
      <PageHeader eyebrow="Reusable, verifiable identity" title="Export Passport" subtitle="Your factory’s credentials in one place. Share buyer-specific evidence packages through signed links that expire — and that you can revoke at any time." />
      {!cap ? <Skeleton className="h-80" /> : (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <section className="card overflow-hidden">
            <div className="craft-border" />
            <div className="bg-green-900 p-5 text-white"><div className="flex items-center gap-3"><Logo size={44} /><div><div className="text-xs uppercase tracking-widest text-gold">Export Passport · Pakistan</div><div className="text-2xl font-extrabold">{demo.factory.factory.name}</div><div className="text-sm text-green-100">{demo.factory.factory.city} · {demo.factory.factory.workers} workers</div></div></div></div>
            <div className="space-y-4 p-5">
              <div><div className="label">Products</div><p>{cap.product_description}</p></div>
              <div className="grid grid-cols-2 gap-3"><Stat label="Monthly capacity" value={fmt.int(cap.monthly_capacity_units)} kind="USER_DECLARED" /><Stat label="Minimum lead time" value={`${cap.lead_time_days_min} days`} kind="USER_DECLARED" /></div>
              <div><div className="label">Certificates</div>
                <ul className="mt-1 space-y-2">{cap.certifications.map((c: any) => (
                  <li key={c.code} className="flex items-center justify-between rounded-xl border border-line p-3"><div><b>{c.name}</b><div className="text-xs text-ink-soft">expiry: {c.expiry ?? 'not provided'} · document hash: {c.sha256 ?? 'no file uploaded yet'}</div></div><StatusPill status={c.status} /></li>))}</ul>
                <p className="mt-2 text-xs text-ink-soft">Uploaded evidence documents are fingerprinted with SHA-256 so buyers can tell if a file was altered. Self-declared claims are always shown as such.</p></div>
            </div>
          </section>
          <Card title="Share an evidence package">
            <Slider label={`Link valid for ${days} days`} min={1} max={90} step={1} value={days} onChange={setDays} />
            <button className="btn-primary mt-4 w-full" onClick={create}><Link2 size={18} />Create signed link</button>
            {share && (
              <div className="mt-4 space-y-3">
                <div className={`rounded-xl p-3 text-sm ${revoked ? 'bg-red-50 line-through' : 'bg-green-50'}`}><div className="break-all font-mono text-xs">{share.url}</div><div className="mt-1 text-xs text-ink-soft">expires {new Date(share.expires_at).toLocaleDateString()}</div></div>
                <div className="flex justify-center"><img alt="QR code to the verification page" className="h-40 w-40 rounded-xl border border-line bg-white p-1" src={share.qr} /></div>
                <p className="text-center text-xs text-ink-soft"><QrCode size={12} className="inline" /> QR generated on our server — the link is never sent to a third party.</p>
                <div className="flex gap-2"><a className="btn-ghost flex-1" href={share.url.replace(/^https?:\/\/[^/]+/, '')} target="_blank" rel="noreferrer">Open verify page</a><button className="btn-ghost flex-1 text-danger" onClick={revoke} disabled={revoked}>{revoked ? 'Revoked' : 'Revoke'}</button></div>
              </div>)}
          </Card>
        </div>
      )}
    </div>
  )
}

export function VerifyPage() {
  const { sid } = useParams()
  const [q] = useSearchParams()
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { get<any>(`/api/passport/verify/${sid}?e=${q.get('e')}&s=${q.get('s')}`).then(setD).catch((e) => setErr(e.message)) }, [sid, q])
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Public verification page" title="Export Passport verification" />
      {err && <ErrorBox error={err} />}
      {!d && !err && <Loading />}
      {d && (
        <Card title={d.payload.factory.name} right={<ShieldCheck className="text-green-700" />}>
          {d.payload.demo && <p className="mb-3 rounded-xl bg-blue-50 p-2 text-sm text-slateblue">This is a demo passport with simulated data.</p>}
          <p className="text-sm">{d.payload.factory.city}, {d.payload.factory.country} · {d.payload.factory.workers} workers</p>
          {d.payload.capacity && <p className="mt-2 text-sm">Capacity: {fmt.int(d.payload.capacity.monthly_capacity_units)} pcs/month <Badge kind="USER_DECLARED" /></p>}
          <ul className="mt-3 space-y-2">{d.payload.certifications?.map((c: any) => <li key={c.name} className="flex items-center justify-between rounded-xl border border-line p-3"><span>{c.name}</span><StatusPill status={c.status} /></li>)}</ul>
          <div className="mt-4 text-xs text-ink-soft">{Object.entries(d.legend).map(([k, v]) => <div key={k}><b>{k.replace('_', ' ')}</b>: {String(v)}</div>)}<div>Link expires {new Date(d.expires_at).toLocaleString()}.</div></div>
        </Card>)}
    </div>
  )
}

/* ---------------- Documents Center ---------------- */
export function DocumentsPage() {
  const [sum, setSum] = useState<any>(null)
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => { post('/api/documents/summary', { rfq_id: 'rfq-nordfeld' }).then(setSum) }, [])
  const copy = (k: string, t: string) => { navigator.clipboard?.writeText(t); setCopied(k); setTimeout(() => setCopied(null), 1500) }
  return (
    <div>
      <PageHeader eyebrow="One click, buyer-ready" title="Documents Center" subtitle="Quotation / proforma, specification sheet, clarifying questions and WhatsApp summaries — each with provenance notes and a disclaimer." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Quotation / Proforma (PDF)" right={<FileText className="text-green-700" />}>
          <p className="text-sm text-ink-soft">Priced at your anchor price, with Incoterm, payment, packaging, compliance notes, provenance footnotes and a disclaimer. The internal pricing basis is marked “remove before sending”.</p>
          <button className="btn-primary mt-3" onClick={async () => download(await postBlob('/api/documents/quotation.pdf', { rfq_id: 'rfq-nordfeld' }), 'quotation.pdf')}><Download size={18} />Download PDF</button>
        </Card>
        {!sum ? <Skeleton /> : (
          <>
            <Card title="WhatsApp summary — English"><pre className="whitespace-pre-wrap text-sm">{sum.whatsapp_en}</pre>
              <button className="btn-ghost mt-2 min-h-[40px]" onClick={() => copy('en', sum.whatsapp_en)}>{copied === 'en' ? <Check size={16} /> : <Copy size={16} />}Copy</button></Card>
            <Card title="WhatsApp summary — اردو"><pre className="urdu whitespace-pre-wrap text-base" dir="rtl" lang="ur">{sum.whatsapp_ur}</pre>
              <p className="text-xs text-ink-soft">{sum.urdu_note}</p>
              <button className="btn-ghost mt-2 min-h-[40px]" onClick={() => copy('ur', sum.whatsapp_ur)}>{copied === 'ur' ? <Check size={16} /> : <Copy size={16} />}Copy</button></Card>
            <Card title="Specification sheet" badge="AI_SUGGESTED">
              <table className="w-full text-sm"><tbody>{sum.spec_sheet.map((r: any) => <tr key={r.field} className="border-b border-line"><td className="py-1.5 pr-2 font-semibold text-ink-soft">{r.field}</td><td>{r.value}</td></tr>)}</tbody></table>
              <p className="mt-2 text-xs text-ink-soft">Each value is linked to the buyer’s original sentence in the RFQ Translator.</p></Card>
            <Card title="Clarifying questions for the buyer"><ol className="list-decimal space-y-1 pl-5 text-sm">{sum.clarifying_questions.map((q: string) => <li key={q}>{q}</li>)}</ol></Card>
          </>)}
      </div>
    </div>
  )
}

/* ---------------- Certification ROI ---------------- */
export function RoiPage() {
  const [budget, setBudget] = useState(1500000)
  const [months, setMonths] = useState(6)
  const [d, setD] = useState<any>(null)
  useEffect(() => { const t = setTimeout(() => post('/api/cert-roi', { budget_pkr: budget, max_months: months }).then(setD), 250); return () => clearTimeout(t) }, [budget, months])
  const r = d?.result
  return (
    <div>
      <PageHeader eyebrow="Invest where it pays" title="Certification ROI Planner" subtitle="Which certificate unlocks the most revenue? We pick the best set within your budget and time — buyers are only counted as unlocked when you hold every certificate they require."><Badge kind="SIMULATED" /></PageHeader>
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card title="Your limits"><div className="space-y-5">
          <Slider label={`Budget: ${fmt.pkr(budget)}`} min={200000} max={5000000} step={50000} value={budget} onChange={setBudget} />
          <Slider label={`Time: ${months} months`} min={1} max={18} step={1} value={months} onChange={setMonths} /></div>
          {d && <p className="mt-4 rounded-xl bg-blue-50 p-3 text-xs text-slateblue">{d.provenance.notes}</p>}</Card>
        <div className="min-w-0 space-y-5">
          {!r ? <Skeleton className="h-80" /> : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Recommended" value={r.chosen.length ? r.chosen.join(' + ').replace(/_/g, ' ') : 'None'} />
                <Stat label="Investment" value={fmt.pkr(r.total_cost_pkr)} />
                <Stat label="Expected yearly gain" value={fmt.pkr(r.expected_annual_gain_pkr)} tone="good" explain={{ title: 'Expected annual margin gain', formula: 'Σ (annual margin × win probability) over newly unlocked buyers', inputs: { unlocked: r.unlocked.length } }} />
                <Stat label="Payback" value={r.payback_months ? `${r.payback_months} months` : '—'} />
              </div>
              <Card title="Each certificate on its own">
                <table className="w-full text-sm"><thead><tr className="text-left text-ink-soft"><th className="py-1">Certificate</th><th className="text-right">Cost</th><th className="text-right">Time</th><th className="text-right">Yearly gain</th><th className="text-right">Payback</th></tr></thead>
                  <tbody>{r.ranking.map((x: any) => <tr key={x.code} className={`border-t border-line ${r.chosen.includes(x.code) ? 'bg-green-50 font-semibold' : ''}`}><td className="py-2">{x.name}</td><td className="text-right tabular">{fmt.pkr(x.cost_pkr)}</td><td className="text-right">{x.months} mo</td><td className="text-right tabular">{fmt.pkr(x.solo_annual_gain_pkr)}</td><td className="text-right">{x.solo_payback_months ? `${x.solo_payback_months} mo` : '—'}</td></tr>)}</tbody></table>
              </Card>
              <Card title="Assumptions"><ul className="space-y-1 text-sm">{r.assumptions.map((a: string) => <li key={a}>• {a}</li>)}</ul></Card>
            </>)}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Intake (voice / form) ---------------- */
export function IntakePage() {
  const [mode, setMode] = useState<'voice' | 'form'>('voice')
  const [transcript, setTranscript] = useState('hum football banate hain, mahine mein paanch hazaar, 40 karigar hain, PU aur latex use karte hain')
  const [listening, setListening] = useState(false)
  const [res, setRes] = useState<any>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const rec = useRef<any>(null)
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

  function listen() {
    if (!SR) { setErr('Voice input is not supported in this browser — type instead (Chrome on Android supports it).'); return }
    const r = new SR(); r.lang = 'ur-PK'; r.interimResults = true; r.continuous = false
    r.onresult = (e: any) => setTranscript(Array.from(e.results).map((x: any) => x[0].transcript).join(' '))
    r.onend = () => setListening(false); r.onerror = () => { setListening(false); setErr('Could not hear you — please try again or type.') }
    rec.current = r; r.start(); setListening(true)
  }
  async function understand() { setErr(null); setConfirmed(false); try { setRes(await post('/api/voice/intake', { transcript })) } catch (e: any) { setErr(e.message) } }

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="First useful result in 5 minutes" title="Tell us about your factory" subtitle="Speak in Urdu, Roman Urdu or English. We read back what we understood — nothing is saved until you confirm." />
      <div className="mb-4 flex gap-2">{(['voice', 'form'] as const).map((m) => <button key={m} className={`chip min-h-[40px] px-4 text-sm ${mode === m ? 'bg-green-900 text-white' : 'bg-green-100 text-green-900'}`} onClick={() => setMode(m)}>{m === 'voice' ? 'Speak / type' : 'Guided form'}</button>)}</div>
      {mode === 'voice' ? (
        <Card>
          <div className="flex flex-col items-center gap-3 py-4">
            <button onClick={listening ? () => rec.current?.stop() : listen} className={`grid h-24 w-24 place-items-center rounded-full ${listening ? 'animate-pulse bg-danger' : 'bg-green-900'} text-white shadow-lg`} aria-label={listening ? 'Stop listening' : 'Start speaking'}>
              {listening ? <MicOff size={40} /> : <Mic size={40} />}</button>
            <p className="text-sm text-ink-soft">{listening ? 'Listening… (ur-PK)' : 'Tap and speak, e.g. “hum football banate hain, mahine mein paanch hazaar…”'}</p>
          </div>
          <textarea className="input min-h-[90px] py-2" value={transcript} onChange={(e) => setTranscript(e.target.value)} aria-label="Transcript" />
          <button className="btn-primary mt-3" onClick={understand}>Understand</button>
          {err && <div className="mt-3"><ErrorBox error={err} /></div>}
          {res && (
            <div className="mt-5 rounded-2xl border-2 border-gold p-4">
              <div className="flex items-center justify-between"><b className="text-green-900">Here’s what we understood</b><Badge kind="AI_SUGGESTED" /></div>
              <p className="mt-2">{res.extracted.readback_en}</p>
              <p className="urdu mt-1 text-lg" dir="rtl" lang="ur">{res.extracted.readback_ur}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">{[['Product', res.extracted.product], ['Monthly capacity', res.extracted.monthly_capacity_units], ['Workers', res.extracted.workers], ['Materials', res.extracted.materials?.join(', ')], ['Machinery', res.extracted.machinery?.join(', ')]].map(([k, v]) => <div key={k} className="rounded-lg bg-green-50 p-2"><dt className="text-xs text-ink-soft">{k}</dt><dd className="font-semibold">{v || '—'}</dd></div>)}</dl>
              <div className="mt-3 flex gap-2"><button className="btn-primary" onClick={() => setConfirmed(true)}><Check size={18} />Yes, that’s right</button><button className="btn-ghost" onClick={() => setRes(null)}>No, let me fix it</button></div>
              {confirmed && <p className="mt-3 rounded-xl bg-green-100 p-3 text-sm text-green-900">Confirmed. In the demo we use the Noor Sports Works profile; sign in (Settings) to save your own profile privately.</p>}
              <p className="mt-2 text-xs text-ink-soft">Extractor: {res.extractor}. {res.provenance}.</p>
            </div>)}
        </Card>
      ) : (
        <Card title="Guided form">
          <div className="grid gap-3 md:grid-cols-2">
            {[['Product you make', 'Hand-stitched footballs'], ['Monthly capacity (pcs)', '4500'], ['Workers', '40'], ['Main materials', 'PU, latex bladder'], ['Machinery', 'Cutting press, printing table'], ['Certificates', 'ISO 9001 (self-declared)']].map(([l, p]) => (
              <label key={l}><span className="label">{l}</span><input className="input mt-1" placeholder={p} /></label>))}
          </div>
          <p className="mt-3 text-sm text-ink-soft">Photos of products and machines can be added in the next version (Machine Eye) — everything detected will be marked AI suggested until you confirm.</p>
        </Card>
      )}
    </div>
  )
}

/* ---------------- Settings & Privacy ---------------- */
export function SettingsPage() {
  const { lang, setLang, fontScale, setFontScale } = useApp()
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [me, setMe] = useState<string | null>(localStorageSafe('ec_email'))
  const [msg, setMsg] = useState<string | null>(null)
  async function auth(kind: 'login' | 'register') {
    try { const r = await post<{ token: string; email: string }>(`/api/auth/${kind}`, { email, password: pw }); localStorageSafe('ec_token', r.token); localStorageSafe('ec_email', r.email); setMe(r.email); setMsg(null) }
    catch (e: any) { setMsg(e.message) }
  }
  async function authed(path: string, method: string) {
    const r = await fetch(API_URL + path, { method, headers: { Authorization: `Bearer ${localStorageSafe('ec_token')}` } })
    if (!r.ok) throw new Error((await r.json()).detail); return r.json()
  }
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Settings & Privacy" />
      <Card title="Display">
        <div className="flex flex-wrap items-center gap-3"><span className="label">Language</span>
          <button className={`chip min-h-[40px] px-4 ${lang === 'en' ? 'bg-green-900 text-white' : 'bg-green-100'}`} onClick={() => setLang('en')}>English</button>
          <button className={`chip min-h-[40px] px-4 urdu ${lang === 'ur' ? 'bg-green-900 text-white' : 'bg-green-100'}`} onClick={() => setLang('ur')}>اردو</button></div>
        <div className="mt-4"><Slider label={`Text size: ${fontScale}px`} min={15} max={22} step={1} value={fontScale} onChange={setFontScale} /></div>
      </Card>
      <Card title="Account (optional)">
        {me ? (
          <div className="space-y-3"><p>Signed in as <b>{me}</b>. Your factory profile is stored privately and only visible to you.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={async () => { try { const d = await authed('/api/me/export', 'GET'); download(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), 'my-export-copilot-data.json') } catch (e: any) { setMsg(e.message) } }}><Download size={18} />Export my data</button>
              <button className="btn-ghost text-danger" onClick={async () => { if (!confirm('Delete your account and all your data permanently?')) return; try { await authed('/api/me', 'DELETE'); localStorageSafe('ec_token', null); localStorageSafe('ec_email', null); setMe(null) } catch (e: any) { setMsg(e.message) } }}><Trash2 size={18} />Delete my account</button>
              <button className="btn-ghost" onClick={() => { localStorageSafe('ec_token', null); localStorageSafe('ec_email', null); setMe(null) }}>Sign out</button></div></div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
            <input className="input" type="password" placeholder="Password (8+ characters)" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" />
            <button className="btn-primary" onClick={() => auth('login')}>Sign in</button><button className="btn-ghost" onClick={() => auth('register')}>Create account</button>
          </div>)}
        {msg && <p className="mt-3 text-sm text-danger">{msg}</p>}
      </Card>
      <Card title="Privacy in plain words">
        <ul className="space-y-2 text-sm">
          <li>• Your costs, margins, customers and documents are <b>private by default</b>. Nothing is shared without your explicit action.</li>
          <li>• Share links are <b>signed, expire</b>, and can be <b>revoked</b> any time. Every share and export is recorded in an audit log.</li>
          <li>• We <b>never use your data to train AI models</b>. When AI is used to read a buyer’s email, only that text is sent.</li>
          <li>• You can <b>download</b> or <b>delete</b> all your data at any time.</li>
        </ul>
        <p className="urdu mt-3 text-base" dir="rtl" lang="ur">آپ کا ڈیٹا صرف آپ کا ہے۔ آپ کی اجازت کے بغیر کچھ شیئر نہیں ہوتا، اور آپ کسی بھی وقت اپنا ڈیٹا ڈاؤن لوڈ یا ختم کر سکتے ہیں۔</p>
        <p className="text-xs text-ink-soft">Urdu text to be reviewed by a native speaker.</p>
      </Card>
    </div>
  )
}
