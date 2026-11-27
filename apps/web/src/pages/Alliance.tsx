import { useEffect, useMemo, useState } from 'react'
import { Badge, Card, ErrorBox, PageHeader, Skeleton, Stat } from '../components/ui'
import { fmt, post } from '../lib/api'
import type { AllianceResult } from '../lib/types'
import { Slider } from './Quote'

interface Resp { result: AllianceResult; partners: { id: string; name: string; city: string; certifications: string[]; lead_time_days: number; moq: number }[]; terms_checklist: string[]; request: { stages: string[] } }
const PALETTE = ['#0B6B3A', '#B8901A', '#3E6FA8', '#7A4E9C', '#2A9D8F']

export default function Alliance() {
  const [qty, setQty] = useState(12000)
  const [days, setDays] = useState(79)
  const [exclude, setExclude] = useState<string[]>([])
  const [res, setRes] = useState<Resp | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => { setBusy(true); post<Resp>('/api/alliance', { quantity: qty, deadline_days: days, exclude }).then((r) => { setRes(r); setErr(null) }).catch((e) => setErr(e.message)).finally(() => setBusy(false)) }, 300)
    return () => clearTimeout(t)
  }, [qty, days, exclude])

  const r = res?.result
  const colorOf = useMemo(() => Object.fromEntries((res?.partners ?? []).map((p, i) => [p.id, PALETTE[i % PALETTE.length]])), [res])
  return (
    <div>
      <PageHeader eyebrow="Consortium optimiser · OR-Tools CP-SAT" title="Factory Alliance Builder"
        subtitle="A small factory can’t fill a big order — several small factories together can. We allocate each production stage across partner workshops to minimise cost while respecting capacity, minimum quantities, lead times and certificates.">
        <Badge kind="SIMULATED" />
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card title="Order">
          <div className="space-y-5">
            <Slider label={`Order size: ${fmt.int(qty)} pcs`} min={2000} max={60000} step={1000} value={qty} onChange={setQty} />
            <Slider label={`Production window: ${days} days`} min={20} max={150} step={1} value={days} onChange={setDays} />
            <div><div className="label mb-1">Partner workshops (simulated)</div>
              <ul className="space-y-1.5">{res?.partners.map((p) => (
                <li key={p.id}><label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-2 hover:bg-green-50">
                  <input type="checkbox" className="h-4 w-4 accent-green-900" checked={!exclude.includes(p.id)} disabled={p.id === 'demo-noor-sports'}
                    onChange={(e) => setExclude((x) => e.target.checked ? x.filter((i) => i !== p.id) : [...x, p.id])} />
                  <span className="h-3 w-3 rounded-full" style={{ background: colorOf[p.id] }} /><span className="text-sm">{p.name}</span></label></li>))}</ul>
              <p className="mt-1 text-xs text-ink-soft">Untick a partner to see the plan re-optimise without them.</p></div>
          </div>
        </Card>
        <div className={`min-w-0 space-y-5 ${busy ? 'opacity-70' : ''}`}>
          {err && <ErrorBox error={err} />}
          {!r ? <Skeleton className="h-80" /> : !r.feasible ? (
            <Card><p className="font-semibold text-danger">No feasible alliance.</p><p className="text-ink-soft">{r.notes.join(' ')}</p></Card>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Partners" value={new Set(r.allocations.map((a) => a.factory_id)).size} sub={`solver: ${r.solver} (${r.status.toLowerCase()})`} />
                <Stat label="Conversion cost / pc" value={fmt.money(r.cost_per_unit_usd)} explain={{ title: 'Joint conversion cost per unit', formula: '(Σ stage cost × units + coordination penalties) ÷ quantity', inputs: { total_cost_usd: r.total_cost_usd, coordination_usd: r.coordination_cost_usd, quantity: qty } }} />
                <Stat label="Coordination cost" value={fmt.money(r.coordination_cost_usd, 'USD', 0)} sub="extra partners & hand-offs" />
                <Stat label="Single points of failure" value={r.single_points_of_failure.length} tone={r.single_points_of_failure.length ? 'warn' : 'good'} />
              </div>
              <Card title="Who makes what">
                <FlowDiagram r={r} stages={res!.request.stages} colorOf={colorOf} qty={qty} />
                <table className="mt-4 w-full text-sm"><thead><tr className="text-left text-ink-soft"><th className="py-1">Stage</th><th>Workshop</th><th className="text-right">Units</th><th className="text-right">USD/pc</th><th className="text-right">Cost</th></tr></thead>
                  <tbody>{r.allocations.map((a) => <tr key={a.factory_id + a.stage} className="border-t border-line"><td className="py-1.5">{a.stage}</td><td><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: colorOf[a.factory_id] }} />{a.factory_name}</td><td className="text-right tabular">{fmt.int(a.units)}</td><td className="text-right tabular">{a.unit_cost_usd.toFixed(2)}</td><td className="text-right tabular">{fmt.int(a.cost_usd)}</td></tr>)}</tbody></table>
              </Card>
              <div className="grid gap-5 md:grid-cols-2">
                <Card title="Risks">
                  {[...r.single_points_of_failure, ...r.bottlenecks].length === 0 ? <p className="text-sm">No bottlenecks found.</p> :
                    <ul className="space-y-1 text-sm">{[...r.single_points_of_failure, ...r.bottlenecks].map((x) => <li key={x}>⚠ {x}</li>)}</ul>}
                  <div className="label mt-4">Suggested payment split (by work value)</div>
                  <ul className="mt-1 space-y-1 text-sm">{Object.entries(r.payment_split).map(([id, s]) => <li key={id} className="flex justify-between"><span>{res!.partners.find((p) => p.id === id)?.name}</span><b className="tabular">{fmt.pct(s, 0)}</b></li>)}</ul>
                </Card>
                <Card title="Collaboration terms checklist">
                  <ul className="space-y-1 text-sm">{res!.terms_checklist.map((t) => <li key={t}>☐ {t}</li>)}</ul>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function FlowDiagram({ r, stages, colorOf, qty }: { r: AllianceResult; stages: string[]; colorOf: Record<string, string>; qty: number }) {
  return (
    <div className="space-y-2" role="img" aria-label="Allocation of each stage across workshops">
      {stages.map((s) => (
        <div key={s} className="grid grid-cols-[130px_1fr] items-center gap-3">
          <div className="text-sm font-semibold capitalize">{s}</div>
          <div className="flex h-8 overflow-hidden rounded-lg bg-green-50">
            {r.allocations.filter((a) => a.stage === s).map((a) => (
              <div key={a.factory_id} className="flex items-center justify-center border-r-2 border-white text-[11px] font-semibold text-white" style={{ width: `${(a.units / qty) * 100}%`, background: colorOf[a.factory_id] }} title={`${a.factory_name}: ${a.units} units`}>
                {a.units / qty > 0.14 ? fmt.int(a.units) : ''}
              </div>))}
          </div>
        </div>))}
    </div>
  )
}
