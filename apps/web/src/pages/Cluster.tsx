import { useEffect, useState } from 'react'
import { Badge, Card, ErrorBox, Meter, PageHeader, Skeleton, Stat } from '../components/ui'
import { fmt, get } from '../lib/api'

interface Overview {
  workshops: number; buyer_signals: number; total_opportunity_usd: number
  certification_gaps: { certification: string; buyer_signals_asking: number; workshops_missing: number; workshops_total: number }[]
  capabilities: { stage: string; workshops: number }[]
  opportunity_by_market_usd: { market: string; value_usd: number }[]
}

export default function Cluster() {
  const [d, setD] = useState<Overview | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { get<Overview>('/api/cluster').then(setD).catch((e) => setErr(e.message)) }, [])
  if (err) return <ErrorBox error={err} />
  if (!d) return <Skeleton className="h-96" />
  const top = d.opportunity_by_market_usd[0]?.value_usd || 1
  return (
    <div>
      <PageHeader eyebrow="For chambers and trade bodies" title="Cluster Intelligence"
        subtitle="Anonymised, aggregated view of what buyers ask for and what the cluster is missing. No factory or buyer is named."><Badge kind="SIMULATED" /></PageHeader>
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <Stat label="Workshops in view" value={d.workshops} kind="SIMULATED" />
        <Stat label="Buyer signals" value={d.buyer_signals} kind="SIMULATED" />
        <Stat label="Indicated order value" value={fmt.money(d.total_opportunity_usd, 'USD', 0)} explain={{ title: 'Indicated order value', formula: 'Σ quantity × indicative price over buyer signals', provenance: { kind: 'SIMULATED', notes: 'Demo signals only.' } }} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Most common certification gaps">
          <ul className="space-y-3 text-sm">{d.certification_gaps.map((g) => (
            <li key={g.certification}><div className="flex justify-between gap-2"><b>{g.certification.replace(/_/g, ' ')}</b><span>{g.workshops_missing}/{g.workshops_total} workshops missing · asked by {g.buyer_signals_asking} buyers</span></div>
              <Meter value={g.workshops_missing / g.workshops_total} color="#C0392B" /></li>))}</ul>
        </Card>
        <Card title="Opportunity value by market">
          <ul className="space-y-3 text-sm">{d.opportunity_by_market_usd.map((m) => (
            <li key={m.market}><div className="flex justify-between"><b>{m.market}</b><span className="tabular">{fmt.money(m.value_usd, 'USD', 0)}</span></div><Meter value={m.value_usd / top} /></li>))}</ul>
        </Card>
        <Card title="Capabilities in the cluster" className="lg:col-span-2">
          <div className="flex flex-wrap gap-2">{d.capabilities.map((c) => <span key={c.stage} className="chip bg-green-100 px-3 py-1 text-green-900">{c.stage}: {c.workshops} workshop(s)</span>)}</div>
        </Card>
      </div>
    </div>
  )
}
