import { Copy, FileUp, ShieldAlert, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, ErrorBox, Loading, PageHeader, StatusPill } from '../components/ui'
import { fmt, get, post, upload as uploadFile } from '../lib/api'
import { getRfq, setRfq } from '../lib/session'
import type { Field, RfqParse, TrustResult } from '../lib/types'

interface Resp {
  parse: RfqParse; trust: TrustResult
  feasibility: { verdict: string; summary: string; constraints: { key: string; label: string; status: string; reason: string; cheapest_fix: string | null }[]; months_needed: number }
  extra_production_cost: { total_pkr: number; items: { label: string; pkr: number; provenance: 'USER_DECLARED' | 'SIMULATED' }[] }
  quote_preview: { margin_pct: string; verdict: string; walk_away: string; break_even: string; currency: string; target_assumed: boolean }
}

export default function Rfq() {
  const [demo, setDemo] = useState<{ id: string; title: string; text: string; sender: string }[]>([])
  const [text, setText] = useState('')
  const [sender, setSender] = useState('')
  const [res, setRes] = useState<Resp | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    get<{ rfqs: any[] }>('/api/demo').then((d) => {
      setDemo(d.rfqs)
      const start = getRfq() ?? d.rfqs[0]
      // never overwrite what the user already typed while this was loading
      let typed = false
      setText((t) => { typed = t.length > 0; return t || start.text })
      setSender((s) => s || start.sender)
      if (typed) return
      post<Resp>('/api/rfq/parse', { text: start.text, sender: start.sender }).then(setRes).catch(() => {})
    }).catch(() => setErr('The server is waking up — please try again in a few seconds.'))
  }, [])

  async function analyse() {
    setBusy(true); setErr(null)
    try {
      setRes(await post<Resp>('/api/rfq/parse', { text, sender }))
      // Quote, Simulator, Documents and the Run now work on this inquiry.
      const isDemo = demo[0]?.text === text
      setRfq(isDemo ? null : { text, sender })
      setNote(isDemo ? null : 'ReverseQuote, Deal Simulator, Documents and the Run now use this inquiry.')
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  async function upload(f: File) {
    setErr(null); setBusy(true)
    try {
      const r = await uploadFile<{ text: string; ocr: boolean }>('/api/rfq/upload', 'file', [f])
      setText(r.text); setRes(null)
      setNote(r.ocr ? 'Read from an image by AI — please check the text before translating.' : null)
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  const fields = res ? Object.values(res.parse.fields) : []
  const segments = useMemo(() => highlight(text, fields, res?.parse.suspicious ?? []), [text, res])

  return (
    <div>
      <PageHeader eyebrow="Understand any buyer inquiry" title="RFQ-to-Factory Translator"
        subtitle="Paste an email, WhatsApp message or upload a PDF. Every requirement is pulled out with the exact sentence it came from, missing details become questions you can send, and hidden instructions are ignored." />
      <Card className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          {demo.map((d) => <button key={d.id} className="chip min-h-[36px] bg-green-100 px-3 text-sm text-green-900 hover:bg-green-900 hover:text-white" onClick={() => { setText(d.text); setSender(d.sender); setRes(null) }}>{d.title}</button>)}
          <label className="chip min-h-[36px] cursor-pointer bg-white px-3 text-sm text-green-900 border border-line"><FileUp size={14} />Upload PDF / photo / .txt
            <input type="file" accept=".pdf,.txt,application/pdf,text/plain,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_260px]">
          <textarea className="input min-h-[160px] py-2 font-mono text-sm" value={text} onChange={(e) => { setText(e.target.value); setRes(null) }} aria-label="Buyer inquiry text" />
          <div className="space-y-3">
            <div><label className="label" htmlFor="sender">Sender (email / phone)</label><input id="sender" className="input mt-1" value={sender} onChange={(e) => setSender(e.target.value)} /></div>
            <button className="btn-primary w-full" onClick={analyse} disabled={busy || text.length < 10}><Sparkles size={18} />{busy ? 'Reading…' : 'Translate for my factory'}</button>
            <p className="text-xs text-ink-soft">Buyer documents are treated as untrusted data. Nothing inside them can change prices, share data or send messages.</p>
          </div>
        </div>
      </Card>
      {note && <p className="mb-4 rounded-xl bg-gold-soft p-3 text-sm">{note}</p>}
      {busy && <Loading text="Reading the inquiry…" />}
      {err && <ErrorBox error={err} />}
      {res && (
        <div className="space-y-5">
          {res.parse.suspicious.length > 0 && (
            <div className="card flex gap-3 border-danger/40 bg-red-50 p-4"><ShieldAlert className="shrink-0 text-danger" />
              <div><b className="text-danger">Hidden instructions detected and ignored.</b> <span>This message contains text that tries to give orders to software (e.g. “{res.parse.suspicious[0].span.text}”). It was not used for any field and cannot change prices or share data.</span></div></div>
          )}
          <div className="grid gap-5 xl:grid-cols-2">
            <Card title="Original message" right={<span className="text-xs text-ink-soft">tap a field to see its source</span>}>
              <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap text-sm leading-relaxed">
                {segments.map((s, i) => s.kind === 'text' ? <span key={i}>{s.text}</span>
                  : s.kind === 'bad' ? <mark key={i} className="bad" title="Ignored instruction">{s.text}</mark>
                  : <mark key={i} className={`src ${active === s.key ? 'active' : ''}`} onMouseEnter={() => setActive(s.key!)} title={s.key}>{s.text}</mark>)}
              </pre>
            </Card>
            <Card title="What the buyer wants" right={<div className="flex gap-1"><Badge kind="AI_SUGGESTED" /><span className="chip bg-green-50 text-xs text-green-900">{res.parse.extractor_used}</span></div>}>
              <table className="w-full text-sm"><tbody>
                {fields.filter((f) => f.key !== 'currency').map((f) => (
                  <tr key={f.key} className={`cursor-pointer border-b border-line ${active === f.key ? 'bg-gold-soft' : 'hover:bg-green-50'}`} onMouseEnter={() => setActive(f.key)} onClick={() => setActive(f.key)}>
                    <td className="py-2 pr-3 align-top font-semibold text-ink-soft">{f.label}</td>
                    <td className="py-2 align-top">{f.value}{f.confidence < 0.7 && <span className="ml-2 chip bg-amber-100 text-amber-800">check</span>}</td>
                  </tr>))}
              </tbody></table>
              <p className="mt-2 text-xs text-ink-soft">Suggested by software from the buyer’s text — confirm or edit before quoting. {res.parse.notes.join(' ')}</p>
            </Card>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Feasibility for your factory" right={<StatusPill status={res.feasibility.verdict} />}>
              <p className="mb-2 font-semibold">{res.feasibility.summary}</p>
              <ul className="space-y-2 text-sm">{res.feasibility.constraints.map((c) => (
                <li key={c.key} className="rounded-xl bg-green-50 p-2"><div className="flex items-center gap-2"><StatusPill status={c.status} /><b>{c.label}</b></div>
                  <p className="mt-1 text-ink-soft">{c.reason}</p>{c.cheapest_fix && <p className="mt-1 text-green-900">→ {c.cheapest_fix}</p>}</li>))}</ul>
              <div className="mt-3 rounded-xl border border-line p-3 text-sm">
                Price check: margin at buyer target <b>{fmt.pct(res.quote_preview.margin_pct)}</b> ({res.quote_preview.verdict}); walk-away {res.quote_preview.currency} {res.quote_preview.walk_away}.
                {res.quote_preview.target_assumed && <span className="text-warn"> No target price was given — placeholder used.</span>}
                <Link className="ml-1 font-semibold text-green-700 underline" to="/quote">Open ReverseQuote</Link>
              </div>
              <div className="mt-3 rounded-xl border border-line p-3 text-sm">
                <b>Extra one-off cost to say yes: {fmt.pkr(res.extra_production_cost.total_pkr)}</b>
                <ul className="mt-1 space-y-1">{res.extra_production_cost.items.map((i) => <li key={i.label} className="flex flex-wrap items-center justify-between gap-1"><span>{i.label}</span><span className="flex items-center gap-1"><span className="tabular">{fmt.pkr(i.pkr)}</span><Badge kind={i.provenance} /></span></li>)}</ul>
              </div>
            </Card>
            <Card title="Questions to send the buyer">
              <ol className="list-decimal space-y-2 pl-5 text-sm">{res.parse.missing_questions.map((q) => <li key={q}>{q}</li>)}</ol>
              <button className="btn-ghost mt-3 min-h-[40px]" onClick={() => navigator.clipboard?.writeText(res.parse.missing_questions.map((q, i) => `${i + 1}. ${q}`).join('\n'))}><Copy size={16} />Copy all</button>
            </Card>
            <Card title="Buyer Trust Shield" right={<StatusPill status={res.trust.risk_level} />}>
              {res.trust.flags.length === 0 ? <p className="text-sm">No risk indicators found in this message.</p> : (
                <ul className="space-y-2 text-sm">{res.trust.flags.map((f) => <li key={f.key} className="rounded-xl bg-red-50 p-2"><b className="text-danger">{f.label}</b> — “{f.evidence}”<p className="text-ink-soft">{f.explanation}</p></li>)}</ul>)}
              <div className="mt-3 label">Recommended safeguards</div>
              <ul className="mt-1 space-y-1 text-sm">{res.trust.safeguards.map((s) => <li key={s}>✓ {s}</li>)}</ul>
              <p className="mt-2 text-xs text-ink-soft">{res.trust.disclaimer}</p>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

type Seg = { kind: 'text' | 'field' | 'bad'; text: string; key?: string }
function highlight(text: string, fields: Field[], bad: { span: { start: number; end: number } }[]): Seg[] {
  const marks: { s: number; e: number; kind: 'field' | 'bad'; key?: string }[] = []
  bad.forEach((b) => marks.push({ s: b.span.start, e: b.span.end, kind: 'bad' }))
  fields.forEach((f) => f.span && f.key !== 'currency' && marks.push({ s: f.span.start, e: f.span.end, kind: 'field', key: f.key }))
  marks.sort((a, b) => a.s - b.s || b.e - a.e)
  const out: Seg[] = []
  let pos = 0
  for (const m of marks) {
    if (m.s < pos || m.e > text.length) continue // skip overlaps
    if (m.s > pos) out.push({ kind: 'text', text: text.slice(pos, m.s) })
    out.push({ kind: m.kind, text: text.slice(m.s, m.e), key: m.key })
    pos = m.e
  }
  out.push({ kind: 'text', text: text.slice(pos) })
  return out
}
