import { useEffect, useMemo, useRef, useState } from 'react'
import { Waterfall } from '../components/charts'
import { Badge, Card, ErrorBox, Jargon, PageHeader, Skeleton, Stat } from '../components/ui'
import { fmt, post } from '../lib/api'
import { rfqBody } from '../lib/session'
import type { QuoteResult, TraceStep } from '../lib/types'

const INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'DAP']
const TERMS = [['LC_AT_SIGHT', 'L/C at sight'], ['CAD', 'Against B/L copy (CAD)'], ['NET_30', '30 days after shipment'], ['NET_60', '60 days'], ['NET_90', '90 days']]

/** Debounce on a serialised key so a fresh object each render doesn't retrigger (avoids request loops). */
function useDebounced<T>(v: T, ms = 250): T {
  const key = JSON.stringify(v)
  const [d, setD] = useState(key)
  useEffect(() => { const t = setTimeout(() => setD(key), ms); return () => clearTimeout(t) }, [key, ms])
  return useMemo(() => JSON.parse(d) as T, [d])
}

interface Levers { price: number; qty: number; incoterm: string; advance: number; terms: string; pack: number; mat: number }

export default function Quote() {
  const [levers, setLevers] = useState<Levers | null>(null)
  const [res, setRes] = useState<{ inputs: any; result: QuoteResult } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const params = useDebounced(levers)
  const baseBom = useRef<any[]>([])

  useEffect(() => {
    post<{ inputs: any; result: QuoteResult }>('/api/quote', rfqBody()).then((r) => {
      const i = r.inputs
      baseBom.current = i.bom
      setRes(r)
      setLevers({ price: Number(i.target_price), qty: i.quantity, incoterm: i.incoterm, advance: Math.round(Number(i.advance_pct) * 100), terms: i.balance_terms, pack: Number(i.packaging_pkr_per_unit), mat: Number(i.bom[0].unit_price_pkr) })
    }).catch((e) => setErr(e.message))
  }, [])

  useEffect(() => {
    if (!params) return
    let alive = true
    const bom = baseBom.current.map((b, i) => (i === 0 ? { ...b, unit_price_pkr: String(params.mat) } : b))
    post<{ inputs: any; result: QuoteResult }>('/api/quote', {
      ...rfqBody(), price: params.price,
      overrides: { quantity: params.qty, incoterm: params.incoterm, advance_pct: params.advance / 100, balance_terms: params.terms,
        packaging_pkr_per_unit: params.pack, target_price: params.price, bom },
    }).then((r) => { if (alive) { setRes(r); setErr(null) } })
      .catch((e) => alive && setErr(e.message))
    return () => { alive = false }
  }, [params])

  const q = res?.result
  const tr = useMemo(() => Object.fromEntries((q?.trace ?? []).map((t) => [t.key, t])) as Record<string, TraceStep>, [q])
  const ex = (key: string, title: string, value: string) => ({ title, value, formula: tr[key]?.formula, inputs: tr[key]?.inputs,
    provenance: { kind: 'USER_DECLARED' as const, notes: 'Calculated by the ReverseQuote engine from your declared costs (Decimal arithmetic, unit-tested).' } })

  if (!levers) return err ? <ErrorBox error={err} /> : <Skeleton className="h-96" />
  const { price, qty, incoterm, advance, terms, pack, mat } = levers
  const set = <K extends keyof Levers>(k: K) => (v: Levers[K]) => setLevers((l) => ({ ...l!, [k]: v }))
  const range = (v: number) => ({ min: Math.max(1, Math.round(v * 0.5)), max: Math.round(v * 2) })
  const base = Number(baseBom.current[0]?.unit_price_pkr ?? mat)

  return (
    <div>
      <PageHeader eyebrow="Deterministic pricing engine" title="ReverseQuote"
        subtitle={<>Start from the buyer’s target price and work backwards. Move the sliders — every number is recalculated by tested code, and you can tap any number to see its formula.</>}>
        <Badge kind="USER_DECLARED" /><Badge kind="SIMULATED" />
      </PageHeader>
      {err && <div className="mb-4"><ErrorBox error={err} /></div>}
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card title="Deal levers">
          <div className="space-y-5">
            <Slider label={`Price per piece: USD ${price.toFixed(2)}`} min={Math.round(price * 6) / 10} max={Math.round(price * 14) / 10} step={0.05} value={price} onChange={set('price')} />
            <Slider label={`Quantity: ${fmt.int(qty)} pcs`} min={500} max={Math.max(30000, qty)} step={500} value={qty} onChange={set('qty')} />
            <div><div className="label mb-1"><Jargon term="Incoterm" /></div>
              <div className="flex flex-wrap gap-1.5">{INCOTERMS.map((i) => <button key={i} onClick={() => set('incoterm')(i)} className={`chip min-h-[36px] px-3 text-sm ${incoterm === i ? 'bg-green-900 text-white' : 'bg-green-100 text-green-900'}`}>{i}</button>)}</div>
              <p className="mt-1 text-xs text-ink-soft"><Jargon term={incoterm === 'CIF' ? 'CIF' : incoterm === 'DAP' ? 'DAP' : incoterm === 'EXW' ? 'EXW' : 'FOB'}>What does {incoterm} mean?</Jargon></p></div>
            <Slider label={`Advance payment: ${advance}%`} min={0} max={100} step={5} value={advance} onChange={set('advance')} />
            <div><label className="label" htmlFor="terms">Balance payment</label>
              <select id="terms" className="input mt-1" value={terms} onChange={(e) => set('terms')(e.target.value)}>{TERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <Slider label={`Packaging: PKR ${pack}/pc`} min={0} max={Math.max(150, pack)} step={5} value={pack} onChange={set('pack')} />
            <Slider label={`Material choice — ${baseBom.current[0]?.name}: PKR ${mat}`} {...range(base)} step={5} value={mat} onChange={set('mat')} />
          </div>
        </Card>

        <div className="min-w-0 space-y-5">
          {!q ? <Skeleton className="h-96" /> : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Landed cost / pc" value={fmt.money(q.landed_cost_per_unit)} explain={ex('landed', 'Landed cost per unit', fmt.money(q.landed_cost_per_unit))} />
                <Stat label="Break-even" value={fmt.money(q.break_even_price)} explain={ex('break_even', 'Break-even price', fmt.money(q.break_even_price))} />
                <Stat label="Walk-away" value={fmt.money(q.walk_away_price)} tone="warn" explain={ex('walk_away', 'Walk-away price (minimum margin)', fmt.money(q.walk_away_price))} />
                <Stat label="Anchor (open at)" value={fmt.money(q.anchor_price)} tone="good" explain={ex('anchor', 'Anchor / opening price', fmt.money(q.anchor_price))} />
                <Stat label="Margin at this price" value={fmt.pct(q.margin_pct)} sub={`${fmt.money(q.margin_per_unit)} per piece · ${q.verdict}`} tone={q.verdict === 'LOSS' ? 'bad' : q.verdict === 'GOOD' ? 'good' : 'warn'}
                  explain={ex('margin', 'Margin at evaluated price', fmt.pct(q.margin_pct))} />
                <Stat label="Order profit" value={fmt.money(Number(q.margin_per_unit) * q.quantity, 'USD', 0)} sub={fmt.pkr(Number(q.margin_per_unit) * q.quantity * Number(res!.inputs.fx_pkr_per_unit_currency))}
                  explain={{ title: 'Profit on the whole order', formula: 'margin per unit × quantity', inputs: { margin_per_unit: q.margin_per_unit, quantity: q.quantity, fx: res!.inputs.fx_pkr_per_unit_currency } }} />
                <Stat label={<Jargon term="MOQ">Min. viable qty</Jargon>} value={q.min_viable_quantity ? fmt.int(q.min_viable_quantity) : 'Not viable'} sub={q.min_viable_quantity_note}
                  explain={{ title: 'Minimum viable quantity', formula: 'fixed costs ÷ (price − variable cost − price × rates)', inputs: { fixed_costs_per_order: q.fixed_costs_per_order, variable_cost_per_unit: q.variable_cost_per_unit, price_rates: q.price_rate_total } }} />
                <Stat label="Fixed costs / order" value={fmt.money(q.fixed_costs_per_order, 'USD', 0)} explain={ex('fixed_per_order', 'Fixed costs per order', fmt.money(q.fixed_costs_per_order))} />
              </div>
              <Card title="Cost waterfall — where every dollar goes" badge="USER_DECLARED">
                <Waterfall lines={q.waterfall} price={Number(q.evaluated_price)} currency={q.currency} />
                <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-green-700">Table view</summary>
                  <table className="mt-2 w-full text-sm"><tbody>{q.waterfall.map((l) => <tr key={l.key} className="border-b border-line"><td className="py-1">{l.label}</td><td className="py-1 text-xs text-ink-soft">{l.formula}</td><td className="py-1 text-right tabular">{Number(l.amount).toFixed(3)}</td></tr>)}</tbody></table>
                </details>
              </Card>
              {q.warnings.length > 0 && <div className="rounded-2xl bg-gold-soft p-4 text-sm">{q.warnings.map((w) => <p key={w}>⚠ {w}</p>)}</div>}
              <div className="grid gap-5 md:grid-cols-2">
                <Card title="Concession ladder" right={<span className="text-xs text-ink-soft">give these first →</span>}>
                  <ol className="space-y-2">{q.concessions.map((c, i) => (
                    <li key={c.key} className="rounded-xl border border-line p-3">
                      <div className="flex items-center justify-between gap-2"><b>{i + 1}. {c.label}</b><span className="chip bg-green-100 text-green-900">buyer value: {c.value_to_buyer}</span></div>
                      <p className="text-sm text-ink-soft">Costs you {fmt.money(c.cost_to_maker_per_unit, 'USD', 3)}/pc. {c.explanation}</p>
                    </li>))}</ol>
                </Card>
                <Card title="Pricing strategy options">
                  <ul className="space-y-3">{q.strategies.map((s) => <li key={s} className="flex gap-2"><span className="text-gold">◆</span><span>{s}</span></li>)}</ul>
                  <p className="mt-4 text-xs text-ink-soft">FX rate {res!.inputs.fx_pkr_per_unit_currency} PKR/USD — {res!.inputs.fx_source}.</p>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (n: number) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-2 w-full cursor-pointer accent-green-900" aria-label={label} />
    </label>
  )
}
