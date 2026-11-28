import { AnimatePresence, motion } from 'framer-motion'
import { AlertOctagon, CheckCircle2, Circle, Download, Loader2, MessageCircle, Play, RotateCcw, Timer, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, ErrorBox, Jargon, PageHeader, Stat, StatusPill } from '../components/ui'
import { download, fmt, get, post, postBlob, streamEvents } from '../lib/api'
import { getRfq } from '../lib/session'
import type { AllianceResult, Match, QuoteResult, SimResult, StageEvent, TrustResult } from '../lib/types'

interface DemoRfq { id: string; title: string; channel: string; sender: string; text: string }

const LINKS: Record<string, string> = {
  dna: '/dna', markets: '/markets', buyers: '/buyers', rfq: '/rfq', feasibility: '/rfq', pricing: '/quote', compliance: '/compliance',
  trust: '/rfq', simulation: '/simulator', alliance: '/alliance', package: '/documents',
}
const MIN_STAGE_MS = 420 // display pacing so humans can follow; real server time is shown separately

export default function Run() {
  const [rfqs, setRfqs] = useState<DemoRfq[]>([])
  const [rfqId, setRfqId] = useState(getRfq() ? 'mine' : 'rfq-nordfeld')
  const [stages, setStages] = useState<{ key: string; label: string }[]>([])
  const [events, setEvents] = useState<Record<string, StageEvent>>({})
  const [results, setResults] = useState<Record<string, any> | null>(null)
  const [serverSeconds, setServerSeconds] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wa, setWa] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const queue = useRef<any[]>([])
  const timer = useRef<number | null>(null)
  const t0 = useRef(0)

  useEffect(() => { get<{ rfqs: DemoRfq[] }>('/api/demo').then((d) => { const mine = getRfq(); setRfqs([...(mine ? [{ id: 'mine', title: 'My own buyer inquiry', channel: 'pasted', sender: mine.sender || 'unknown', text: mine.text }] : []), ...d.rfqs]) }).catch(() => setError('The server is waking up — please try again in a few seconds.')) }, [])
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current) }, [])

  function start() {
    setError(null); setEvents({}); setResults(null); setServerSeconds(null); setWa(null); setRunning(true); setStages([])
    queue.current = []
    t0.current = performance.now()
    if (timer.current) window.clearInterval(timer.current)
    timer.current = window.setInterval(() => setElapsed((performance.now() - t0.current) / 1000), 100)
    let draining = false
    const drain = () => {
      if (draining) return
      draining = true
      const step = () => {
        const ev = queue.current.shift()
        if (!ev) { draining = false; return }
        if (ev.type === 'start') setStages(ev.stages)
        if (ev.type === 'stage') setEvents((p) => ({ ...p, [ev.key]: ev }))
        if (ev.type === 'result') {
          setResults(ev.results); setServerSeconds(ev.elapsed_seconds); setRunning(false)
          if (timer.current) window.clearInterval(timer.current)
          setElapsed((performance.now() - t0.current) / 1000)
        }
        window.setTimeout(step, ev.type === 'stage' && ev.status !== 'running' ? MIN_STAGE_MS : 60)
      }
      step()
    }
    const mine = rfqId === 'mine' ? getRfq() : null
    streamEvents(mine ? '/api/run/stream' : `/api/run/stream?rfq_id=${encodeURIComponent(rfqId)}`, mine ? { text: mine.text, sender: mine.sender || null } : null,
      (ev) => { queue.current.push(ev); drain() })
      .catch((e) => { setRunning(false); if (timer.current) window.clearInterval(timer.current); setError(e.message) })
  }

  const rfq = rfqs.find((r) => r.id === rfqId)
  const quote: QuoteResult | undefined = results?.pricing?.result
  const sim: SimResult | undefined = results?.simulation?.result
  const trust: TrustResult | undefined = results?.trust
  const pkg = results?.package
  const all: AllianceResult | undefined = results?.alliance?.result
  const matches: Match[] = results?.buyers?.matches ?? []

  const docBody = () => (rfqId === 'mine' ? { rfq_text: getRfq()?.text } : { rfq_id: rfqId })
  async function pdf() { download(await postBlob('/api/documents/quotation.pdf', docBody()), 'quotation.pdf') }
  async function whatsapp() { const d = await post<{ whatsapp_en: string }>('/api/documents/summary', docBody()); setWa(d.whatsapp_en) }

  return (
    <div>
      <PageHeader eyebrow="Flagship · Export Opportunity Reverse Engineering" title="Reverse Engineering Run"
        subtitle="One button: from your factory’s capabilities and a buyer’s email to markets, buyers, price, compliance, risk and a buyer-ready package. Watch every step think." />

      <Card className="mb-6">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <label className="label" htmlFor="rfq">Buyer inquiry to test</label>
            <select id="rfq" className="input mt-1" value={rfqId} onChange={(e) => setRfqId(e.target.value)} disabled={running}>
              {rfqs.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
          </div>
          <button className="btn-primary text-lg" onClick={start} disabled={running || !rfqs.length} data-testid="start-run">
            {running ? <Loader2 className="animate-spin" /> : results ? <RotateCcw /> : <Play />} {running ? 'Running…' : results ? 'Run again' : 'Start the run'}
          </button>
        </div>
        {rfq && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-green-700">Show the buyer’s message ({rfq.channel}, from {rfq.sender})</summary>
            <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl bg-green-50 p-3 text-sm">{rfq.text}</pre>
          </details>
        )}
      </Card>

      {error && <div className="mb-4"><ErrorBox error={error} onRetry={start} /></div>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <div className="mb-3 flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl bg-green-900 px-4 py-2 font-mono text-xl font-bold text-white tabular" aria-live="polite">
              <Timer size={20} /> {elapsed.toFixed(1)}s
            </div>
            {serverSeconds !== null && <div className="text-sm text-ink-soft">Server compute: <b>{serverSeconds}s</b> · display paced for readability</div>}
          </div>
          <ol className="relative space-y-2" aria-label="Pipeline stages">
            {(stages.length ? stages : PLACEHOLDER).map((s, i) => {
              const ev = events[s.key]
              const status = (ev ? ev.status : 'pending') as string
              return (
                <motion.li key={s.key} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }}
                  className={`card flex gap-3 p-3.5 ${status === 'running' ? 'ring-2 ring-gold' : ''} ${status === 'failed' ? 'border-danger/40 bg-red-50' : ''}`}>
                  <div className="mt-0.5">
                    {status === 'done' && <CheckCircle2 className="text-green-500" />}
                    {status === 'running' && <Loader2 className="animate-spin text-gold" />}
                    {status === 'failed' && <XCircle className="text-danger" />}
                    {status === 'pending' && <Circle className="text-line" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link to={LINKS[s.key] ?? '#'} className="font-bold text-green-900 hover:underline">{i + 1}. {s.label}</Link>
                      {ev?.ms !== undefined && <span className="text-xs text-ink-soft tabular">{ev.ms} ms</span>}
                    </div>
                    <AnimatePresence mode="wait">
                      <motion.button type="button" key={status} initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-expanded={expanded === s.key}
                        onClick={() => setExpanded((k) => (k === s.key ? null : s.key))}
                        className={`block w-full text-left text-sm text-ink-soft ${expanded === s.key ? '' : 'line-clamp-1'}`}>
                        {status === 'running' ? ev?.message : ev?.finding ?? 'Waiting…'}
                      </motion.button>
                    </AnimatePresence>
                  </div>
                </motion.li>
              )
            })}
          </ol>
        </div>

        <div>
          {!results && (
            <Card className="h-full">
              <div className="grid h-full min-h-[300px] place-items-center text-center text-ink-soft">
                <div><div className="text-5xl">⚽</div><p className="mt-3 max-w-sm">Press <b>Start the run</b>. Your Best Realistic Opportunity will appear here with the reasons behind it.</p></div>
              </div>
            </Card>
          )}
          {results && pkg && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
              <section className="card overflow-hidden">
                <div className="craft-border" />
                <div className="p-5">
                  <div className="label text-gold-dark">Best realistic opportunity</div>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <h2 className="text-2xl font-extrabold text-green-900">{rfq?.title}</h2>
                    <span data-testid="decision"><StatusPill status={pkg.decision} /></span>
                  </div>
                  {pkg.decision === 'NO-GO' && <p className="mt-2 flex items-center gap-2 font-semibold text-danger"><AlertOctagon size={18} />{pkg.reasons.join(' ')}</p>}
                  {pkg.decision !== 'NO-GO' && <p className="mt-2 text-ink">Great — this order looks workable. Here’s what to check first:</p>}
                  <ul className="mt-2 space-y-1">{pkg.conditions.map((c: string) => <li key={c} className="flex gap-2 text-sm"><span className="text-gold">◆</span>{c}</li>)}</ul>
                  <p className="mt-3 text-sm text-ink-soft">From buyer email to a priced, risk-checked, compliance-checked recommendation in <b>{elapsed.toFixed(1)} s</b> (server {serverSeconds}s). {results?.rfq?.extractor_used === 'rules' && <span>Extraction: deterministic parser (AI unavailable or off).</span>}</p>
                </div>
              </section>

              {quote && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Stat label="Margin at target" value={fmt.pct(quote.margin_pct)} tone={quote.verdict === 'LOSS' ? 'bad' : quote.verdict === 'GOOD' ? 'good' : 'warn'} sub={quote.verdict}
                    explain={{ title: 'Margin at target price', value: fmt.pct(quote.margin_pct), formula: '(price − landed cost) ÷ price', inputs: { price: quote.evaluated_price, landed_cost: quote.landed_cost_per_unit } }} />
                  <Stat label="Walk-away" value={fmt.money(quote.walk_away_price, quote.currency)} sub={<Jargon term="Walk-away">what is this?</Jargon>}
                    explain={{ title: 'Walk-away price', value: fmt.money(quote.walk_away_price, quote.currency), formula: quote.trace.find((t) => t.key === 'walk_away')?.formula, inputs: quote.trace.find((t) => t.key === 'walk_away')?.inputs }} />
                  <Stat label="Open at (anchor)" value={fmt.money(quote.anchor_price, quote.currency)}
                    explain={{ title: 'Anchor price', value: fmt.money(quote.anchor_price, quote.currency), formula: quote.trace.find((t) => t.key === 'anchor')?.formula, inputs: quote.trace.find((t) => t.key === 'anchor')?.inputs }} />
                  {sim && <Stat label="Chance of loss" value={fmt.pct(sim.prob_loss, 0)} tone={sim.prob_loss > 0.1 ? 'bad' : 'good'} sub={`P50 ${fmt.pkr(sim.p50)}`}
                    kind="SIMULATED" explain={{ title: 'Probability of loss', value: fmt.pct(sim.prob_loss), formula: 'share of 5,000 Monte-Carlo runs with profit < 0', inputs: { seed: sim.seed, runs: sim.runs, P10: fmt.pkr(sim.p10), P90: fmt.pkr(sim.p90) }, provenance: { kind: 'SIMULATED', notes: 'Distributions are documented SIMULATED ASSUMPTIONS (editable in the Deal Simulator).' } }} />}
                </div>
              )}

              {trust && trust.risk_level !== 'LOW' && (
                <Card title="Buyer Trust Shield" right={<StatusPill status={trust.risk_level} />}>
                  <ul className="space-y-1 text-sm">{trust.flags.slice(0, 4).map((f) => <li key={f.key}><b>{f.label}:</b> “{f.evidence}”</li>)}</ul>
                  <p className="mt-2 text-xs text-ink-soft">{trust.disclaimer}</p>
                </Card>
              )}

              {results.alliance?.needed && all?.feasible && (
                <Card title="Factory Alliance" badge="SIMULATED" right={<Link className="text-sm font-semibold text-green-700 underline" to="/alliance">Open</Link>}>
                  <p className="text-sm">A small factory can’t fill {fmt.int(quote?.quantity ?? 0)} units — <b>{new Set(all.allocations.map((a) => a.factory_name)).size} workshops together can.</b> Joint cost ≈ USD {results.alliance.joint_cost_per_unit_usd}/unit (solver: {all.solver}).</p>
                </Card>
              )}

              {matches.length > 0 && (
                <Card title="Ranked buyer shortlist" badge="SIMULATED" right={<Link className="text-sm font-semibold text-green-700 underline" to="/buyers">All buyers</Link>}>
                  <ol className="space-y-2">{matches.slice(0, 3).map((m, i) => (
                    <li key={m.signal.id} className="rounded-xl bg-green-50 p-3">
                      <div className="flex items-center justify-between gap-2"><b>{i + 1}. {m.signal.buyer_label}</b><span className="chip bg-green-900 text-white">{Math.round(m.match.score * 100)}%</span></div>
                      <p className="mt-1 text-sm text-ink-soft">{m.match.why}</p>
                    </li>))}</ol>
                </Card>
              )}

              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" onClick={pdf}><Download size={18} />Quotation PDF</button>
                <button className="btn-ghost" onClick={whatsapp}><MessageCircle size={18} />WhatsApp summary</button>
                <Link to="/simulator" className="btn-ghost">Stress-test the deal</Link>
                <Link to="/dojo" className="btn-ghost">Practise negotiating</Link>
              </div>
              {wa && <Card title="WhatsApp-ready summary" badge="USER_DECLARED"><pre className="whitespace-pre-wrap text-sm">{wa}</pre>
                <button className="btn-ghost mt-2 min-h-[40px]" onClick={() => navigator.clipboard?.writeText(wa)}>Copy</button></Card>}
              <div className="flex flex-wrap gap-2 text-xs"><Badge kind="USER_DECLARED" /><Badge kind="AI_SUGGESTED" /><Badge kind="SIMULATED" /><Badge kind="PUBLIC_SOURCE" /> <span className="text-ink-soft">Badges show where every number comes from. Tap any figure to see its formula.</span></div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}

const PLACEHOLDER = [
  { key: 'dna', label: 'Export DNA' }, { key: 'markets', label: 'Market discovery' }, { key: 'rfq', label: 'RFQ Translator' },
  { key: 'buyers', label: 'Buyer Intent Radar' }, { key: 'feasibility', label: 'Feasibility check' }, { key: 'pricing', label: 'ReverseQuote' },
  { key: 'compliance', label: 'Compliance Radar' }, { key: 'trust', label: 'Buyer Trust Shield' }, { key: 'alliance', label: 'Factory Alliance' },
  { key: 'simulation', label: 'Deal Pre-Mortem' }, { key: 'package', label: 'Export package' },
]
