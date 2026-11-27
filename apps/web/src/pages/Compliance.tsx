import { ExternalLink } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Badge, Card, ErrorBox, Jargon, PageHeader, Skeleton, StatusPill } from '../components/ui'
import { fmt, post } from '../lib/api'
import type { ComplianceResult } from '../lib/types'

const MARKETS = [['DE', 'Germany'], ['GB', 'United Kingdom'], ['US', 'United States'], ['NL', 'Netherlands'], ['AE', 'UAE']]
const FAMILIES = [['footballs', 'Footballs', 'hand stitched match football'], ['goalkeeper gloves', 'Goalkeeper gloves', 'goalkeeper gloves latex palm leather'],
  ['surgical instruments', 'Surgical instruments', 'stainless steel surgical scissors forceps'], ['leather goods', 'Leather goods', 'leather jacket apparel']]
const STATUS_COLOR: Record<string, string> = { VERIFIED: '#01411C', SELF_DECLARED: '#9CA3AF', MISSING: '#C0392B', EXPIRED: '#C0392B', EXPIRING_SOON: '#E08E0B', BUYER_HANDLES: '#3E6FA8' }

export default function Compliance() {
  const [market, setMarket] = useState('DE')
  const [fam, setFam] = useState(0)
  const [res, setRes] = useState<ComplianceResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    setRes(null)
    post<ComplianceResult>('/api/compliance', { product_family: FAMILIES[fam][0], product_text: FAMILIES[fam][2], market, required_by_buyer: fam === 0 ? ['BSCI'] : [] })
      .then(setRes).catch((e) => setErr(e.message))
  }, [market, fam])

  return (
    <div>
      <PageHeader eyebrow="Evidence-backed requirements" title="Compliance Radar"
        subtitle="What certificates, registrations and documents this product needs for this market — each with its official source, what it depends on, and what to do next." />
      <Card className="mb-5">
        <div className="grid gap-3 md:grid-cols-2">
          <div><label className="label" htmlFor="fam">Product</label><select id="fam" className="input mt-1" value={fam} onChange={(e) => setFam(Number(e.target.value))}>{FAMILIES.map((f, i) => <option key={f[0]} value={i}>{f[1]}</option>)}</select></div>
          <div><label className="label" htmlFor="mk">Destination</label><select id="mk" className="input mt-1" value={market} onChange={(e) => setMarket(e.target.value)}>{MARKETS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        </div>
      </Card>
      {err && <ErrorBox error={err} />}
      {!res ? <Skeleton className="h-96" /> : (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
            <Card title={<><Jargon term="HS code">HS code</Jargon> suggestions</>} badge="PUBLIC_SOURCE">
              <ol className="space-y-2">{res.hs_candidates.map((h, i) => (
                <li key={h.code} className={`rounded-xl p-3 ${i === 0 ? 'bg-green-50 ring-1 ring-green-500/40' : 'bg-white border border-line'}`}>
                  <div className="flex items-center justify-between"><b className="font-mono text-lg text-green-900">{h.code}</b><span className="chip bg-amber-100 text-amber-800">text similarity {Math.round(h.confidence * 100)}%</span></div>
                  <p className="text-sm">{h.description}</p></li>))}</ol>
              <p className="mt-3 rounded-xl bg-gold-soft p-3 text-sm"><b>Verify:</b> {res.hs_candidates[0]?.note}</p>
            </Card>
            <Card title="Requirement map" right={<span className="text-sm text-ink-soft">{res.summary}</span>}>
              <DepGraph res={res} />
            </Card>
          </div>
          <Card title="Checklist">
            <ul className="divide-y divide-line">
              {res.items.map((it) => (
                <li key={it.id} className="grid gap-2 py-3 md:grid-cols-[1fr_auto]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><b className="text-green-900">{it.requirement}</b><StatusPill status={it.status} />
                      {it.blocks_deal && <span className="chip bg-danger text-white">blocks this deal</span>}
                      {it.freshness !== 'VERIFIED_RECENTLY' && <span className="chip bg-amber-50 text-amber-800" title="This rule has not been re-checked line by line against its source recently">{it.freshness === 'STALE' ? 'Stale — re-check' : 'Needs verification'}</span>}
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">{it.text}</p>
                    <p className="mt-1 text-sm"><b>Next:</b> {it.next_action}{it.who && <span className="text-ink-soft"> · usually handled by: {it.who}</span>}</p>
                  </div>
                  <div className="text-sm md:text-right">
                    {it.source_url ? <a className="inline-flex items-center gap-1 text-green-700 underline" href={it.source_url} target="_blank" rel="noreferrer">{it.source_title}<ExternalLink size={12} /></a>
                      : <span className="text-ink-soft">{it.source_title}</span>}
                    <div className="mt-1">{it.source_url ? <Badge kind="PUBLIC_SOURCE" /> : <Badge kind="USER_DECLARED" title="Team-curated common buyer requirement" />}</div>
                    {(it.est_cost_pkr || it.est_days) && <div className="mt-1 text-xs text-ink-soft">{it.est_cost_pkr ? fmt.pkr(it.est_cost_pkr) : ''}{it.est_days ? ` · ~${it.est_days} days` : ''}{it.estimate_provenance ? ` (${it.estimate_provenance})` : ''}</div>}
                    <div className="text-xs text-ink-soft">last verified: {it.last_verified ?? '—'}</div>
                  </div>
                </li>))}
            </ul>
            <p className="mt-3 text-xs text-ink-soft">{res.disclaimer}</p>
          </Card>
        </div>
      )}
    </div>
  )
}

/** Layered dependency graph: prerequisites on the left, final requirements on the right. */
function DepGraph({ res }: { res: ComplianceResult }) {
  const layout = useMemo(() => {
    const deps: Record<string, string[]> = {}
    res.graph.edges.forEach((e) => { (deps[e.to] ||= []).push(e.from) })
    const depth: Record<string, number> = {}
    const d = (id: string, seen = new Set<string>()): number => {
      if (depth[id] !== undefined) return depth[id]
      if (seen.has(id)) return 0
      seen.add(id)
      depth[id] = (deps[id] ?? []).length ? 1 + Math.max(...deps[id].map((x) => d(x, seen))) : 0
      return depth[id]
    }
    res.graph.nodes.forEach((n) => d(n.id))
    const cols: Record<number, string[]> = {}
    res.graph.nodes.forEach((n) => (cols[depth[n.id]] ||= []).push(n.id))
    const ncol = Math.max(...Object.keys(cols).map(Number)) + 1
    const W = 640, colW = W / ncol, rowH = 46
    const pos: Record<string, { x: number; y: number }> = {}
    Object.entries(cols).forEach(([c, ids]) => ids.forEach((id, i) => { pos[id] = { x: Number(c) * colW + 8, y: i * rowH + 8 } }))
    const H = Math.max(...Object.values(cols).map((c) => c.length)) * rowH + 16
    return { pos, W, H, colW }
  }, [res])
  const node = Object.fromEntries(res.graph.nodes.map((n) => [n.id, n]))
  const bw = layout.colW - 28
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${layout.W} ${layout.H}`} className="min-w-[560px] w-full" role="img" aria-label="Requirement dependency graph">
        {res.graph.edges.map((e) => { const a = layout.pos[e.from], b = layout.pos[e.to]; if (!a || !b) return null
          return <path key={e.from + e.to} d={`M${a.x + bw},${a.y + 17} C${a.x + bw + 20},${a.y + 17} ${b.x - 20},${b.y + 17} ${b.x},${b.y + 17}`} fill="none" stroke="#B8C9BD" strokeWidth={2} /> })}
        {Object.entries(layout.pos).map(([id, p]) => (
          <g key={id} transform={`translate(${p.x},${p.y})`}>
            <rect width={bw} height={34} rx={9} fill="#fff" stroke={STATUS_COLOR[node[id].status] ?? '#9CA3AF'} strokeWidth={2} />
            <circle cx={12} cy={17} r={5} fill={STATUS_COLOR[node[id].status] ?? '#9CA3AF'} />
            <text x={22} y={21} fontSize={11} fill="#12261A">{node[id].label.length > bw / 6.2 ? node[id].label.slice(0, Math.floor(bw / 6.2) - 1) + '…' : node[id].label}<title>{node[id].label} — {node[id].status}</title></text>
          </g>))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-ink-soft">{Object.entries(STATUS_COLOR).map(([s, c]) => <span key={s} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{s.replace('_', ' ').toLowerCase()}</span>)}</div>
    </div>
  )
}
