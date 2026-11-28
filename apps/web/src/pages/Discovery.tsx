import { Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CapabilityRadar } from '../components/charts'
import { Badge, Card, ErrorBox, Jargon, Meter, PageHeader, Skeleton } from '../components/ui'
import { fmt, get, post } from '../lib/api'
import type { Match } from '../lib/types'
import { Slider } from './Quote'

/* ---------------- Export DNA ---------------- */
interface Dna { profile: any; radar: { skill: string; value: number }[]; ladder: { product: string; family: string; rung: string; missing: string[]; note: string | null }[]; missing_certifications: string[]; summary: string }
const RUNGS: [string, string, string][] = [['READY_NOW', 'Ready now', 'bg-green-900 text-white'], ['ONE_STEP', 'One step away', 'bg-gold text-green-900'], ['NEEDS_INVESTMENT', 'Needs investment', 'bg-white text-green-900 border border-line']]

export function DnaPage() {
  const [d, setD] = useState<Dna | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { get<Dna>('/api/dna').then(setD).catch((e) => setErr(e.message)) }, [])
  if (err) return <ErrorBox error={err} />
  if (!d) return <Skeleton className="h-96" />
  const f = d.profile.factory, cap = d.profile.capability
  return (
    <div>
      <PageHeader eyebrow="Capability-based discovery" title="Export DNA" subtitle={d.summary}><Badge kind="USER_DECLARED" /><Badge kind="SIMULATED" /></PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Manufacturing profile" className="lg:col-span-1">
          <dl className="space-y-2 text-sm">
            {[['Workshop', f.name], ['City', f.city], ['Workers', `${f.workers} (≈${f.workers} families)`], ['Capacity', `${fmt.int(cap.monthly_capacity_units)} pcs / month`], ['Already committed', `${fmt.int(cap.committed_units_per_month)} pcs / month`], ['Lead time', `${cap.lead_time_days_min} days minimum`]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line pb-1"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>))}
          </dl>
          <div className="label mt-4">Machinery</div>
          <ul className="mt-1 text-sm">{cap.machinery.map((m: any) => <li key={m.name}>• {m.count} × {m.name}</li>)}</ul>
          <div className="label mt-4">Process stages</div>
          <div className="mt-1 flex flex-wrap gap-1">{cap.process_stages.map((s: string) => <span key={s} className="chip bg-green-100 text-green-900">{s}</span>)}</div>
        </Card>
        <Card title="Capability radar" badge="USER_DECLARED"><CapabilityRadar data={d.radar} /><p className="text-xs text-ink-soft">Self-assessed skill levels (0–100). Upload evidence to verify.</p></Card>
        <Card title="Gaps to close">
          <div className="label">Certificates not yet verified</div>
          <ul className="mt-1 space-y-1 text-sm">{d.missing_certifications.map((c) => <li key={c} className="flex items-center justify-between rounded-lg bg-red-50 px-2 py-1"><span>{c.replace('_', ' ')}</span><span className="chip bg-red-100 text-danger">missing</span></li>)}</ul>
          <div className="label mt-4">Weakest skills</div>
          <ul className="mt-1 space-y-2 text-sm">{[...d.radar].sort((a, b) => a.value - b.value).slice(0, 3).map((r) => <li key={r.skill}>{r.skill}<Meter value={r.value} color="#C0392B" /></li>)}</ul>
        </Card>
      </div>
      <Card title="Opportunity ladder" className="mt-5">
        <div className="grid gap-4 md:grid-cols-3">
          {RUNGS.map(([key, label, cls]) => (
            <div key={key}>
              <div className={`chip ${cls} mb-2 px-3 py-1 text-sm`}>{label}</div>
              <ul className="space-y-2">{d.ladder.filter((l) => l.rung === key).map((l) => (
                <li key={l.product} className="rounded-xl border border-line p-3"><b className="text-green-900">{l.product}</b>
                  {l.missing.length > 0 && <p className="text-sm text-ink-soft">Missing: {l.missing.join(', ')}</p>}</li>))}</ul>
            </div>))}
        </div>
      </Card>
    </div>
  )
}

/* ---------------- Opportunity Map ---------------- */
interface MarketsResp { weights: Record<string, number>; criteria: Record<string, string>; provenance: { kind: string; notes: string }; markets: { code: string; name: string; flag: string; score: number; contributions: Record<string, number>; scores: Record<string, number>; access_note: string; access_source: any; buyer_signals: number; why: string }[] }
const CRIT_COLORS: Record<string, string> = { demand: '#0B6B3A', access: '#B8901A', competition: '#3E6FA8', compliance: '#7A4E9C', logistics: '#2A9D8F', fit: '#9AA94A' }

export function MarketsPage() {
  const [w, setW] = useState<Record<string, number>>({ demand: 25, access: 20, competition: 15, compliance: 15, logistics: 10, fit: 15 })
  const [d, setD] = useState<MarketsResp | null>(null)
  useEffect(() => { const t = setTimeout(() => post<MarketsResp>('/api/markets', { weights: w }).then(setD), 200); return () => clearTimeout(t) }, [w])
  return (
    <div>
      <PageHeader eyebrow="Product–market discovery" title="Opportunity Map" subtitle="Markets ranked for your footballs using transparent, weighted criteria. Change the weights to match what matters to you — and see exactly why each market ranks where it does.">
        <Badge kind="SIMULATED" /><Badge kind="PUBLIC_SOURCE" />
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card title="What matters to you?">
          <div className="space-y-4">{Object.keys(w).map((k) => (
            <div key={k}><Slider label={`${k[0].toUpperCase() + k.slice(1)}: ${w[k]}`} min={0} max={50} step={5} value={w[k]} onChange={(v) => setW({ ...w, [k]: v })} />
              {d && <p className="text-xs text-ink-soft">{d.criteria[k]}</p>}</div>))}</div>
          {d && <p className="mt-4 rounded-xl bg-blue-50 p-3 text-xs text-slateblue">{d.provenance.notes}</p>}
        </Card>
        <div className="min-w-0 space-y-3">
          {!d ? <Skeleton className="h-96" /> : d.markets.map((m, i) => (
            <div key={m.code} className="card p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-green-900 font-bold text-white">{i + 1}</span>
                <span className="text-2xl" aria-hidden>{m.flag}</span><b className="text-lg text-green-900">{m.name}</b>
                <span className="chip bg-green-100 text-green-900">{m.buyer_signals} buyer signal(s)</span>
                <span className="ml-auto text-xl font-extrabold tabular text-green-900">{(m.score * 100).toFixed(0)}</span>
              </div>
              <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-green-50" role="img" aria-label={`Score breakdown for ${m.name}`}>
                {Object.entries(m.contributions).map(([k, v]) => <div key={k} style={{ width: `${v * 100}%`, background: CRIT_COLORS[k] }} className="border-r-2 border-white" title={`${k}: ${(v * 100).toFixed(1)} pts`} />)}
              </div>
              <p className="mt-2 text-sm"><b>Why:</b> {m.why}</p>
              <p className="mt-1 text-sm text-ink-soft"><Jargon term="GSP+">Trade access</Jargon>: {m.access_note} {m.access_source?.source_url && <a className="text-green-700 underline" href={m.access_source.source_url} target="_blank" rel="noreferrer">source</a>}</p>
            </div>))}
          <div className="flex flex-wrap gap-3 text-xs text-ink-soft">{Object.entries(CRIT_COLORS).map(([k, c]) => <span key={k} className="inline-flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: c }} />{k}</span>)}</div>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Buyer Radar ---------------- */
export function BuyersPage() {
  const [d, setD] = useState<{ matches: Match[]; floor_price_usd: number; provenance: any } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => { post<any>('/api/buyers/match', {}).then(setD) }, [])
  return (
    <div>
      <PageHeader eyebrow="Buyer Intent Radar" title="Buyers who need what you make"
        subtitle="Each match score is a transparent weighted sum of product fit, quantity, capacity, certificates, price and terms — with the evidence behind it. Outreach drafts only cite evidence we actually hold.">
        <Badge kind="SIMULATED" />
      </PageHeader>
      {d && <p className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-slateblue">{d.provenance.notes}</p>}
      {!d ? <Skeleton className="h-96" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {d.matches.map((m) => (
            <div key={m.signal.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div><b className="text-green-900">{m.signal.buyer_label}</b>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs"><span className="chip bg-green-100 text-green-900">{m.signal.region}</span><span className="chip bg-gray-100 text-gray-700">{m.signal.signal_type.replace(/_/g, ' ')}</span><Badge kind="SIMULATED" /></div></div>
                <div className="text-right"><div className="text-3xl font-extrabold tabular text-green-900">{Math.round(m.match.score * 100)}%</div><div className="text-xs text-ink-soft">match</div></div>
              </div>
              <p className="mt-2 text-sm">Wants: <b>{m.signal.product_interest}</b>{m.signal.quantity ? ` · ${fmt.int(m.signal.quantity)} pcs` : ''}{m.signal.indicative_price_usd ? ` · ~USD ${m.signal.indicative_price_usd}` : ''}</p>
              <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-green-700">Why this match?</summary>
              <ul className="mt-3 space-y-1.5">{m.match.factors.map((f) => (
                <li key={f.key} className="grid grid-cols-[120px_1fr_40px] items-center gap-2 text-xs" title={f.explanation}>
                  <span className="text-ink-soft">{f.label}</span><Meter value={f.value} color={f.value < 0.4 ? '#C0392B' : '#0B6B3A'} /><span className="text-right tabular">{Math.round(f.value * 100)}</span>
                </li>))}</ul>
              <p className="mt-3 text-sm text-ink-soft"><b className="text-ink">Why this buyer:</b> {m.match.why}</p>
              <p className="mt-1 text-xs text-ink-soft">Evidence: {m.signal.evidence} (retrieved {m.signal.retrieved_at}, confidence {Math.round(m.signal.confidence * 100)}%)</p>
              </details>
              <button className="btn-ghost mt-3 min-h-[40px]" onClick={() => setOpen(open === m.signal.id ? null : m.signal.id)}><Mail size={16} />{open === m.signal.id ? 'Hide' : 'Draft outreach email'}</button>
              {open === m.signal.id && <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-green-50 p-3 text-xs">{m.outreach}</pre>}
            </div>))}
        </div>
      )}
    </div>
  )
}
