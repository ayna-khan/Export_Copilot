import { useEffect, useState } from 'react'
import { CashTimeline, ProfitHistogram, Tornado } from '../components/charts'
import { Badge, Card, ErrorBox, Jargon, PageHeader, Skeleton, Stat } from '../components/ui'
import { fmt, post } from '../lib/api'
import { getProfile, getRfq, rfqBody } from '../lib/session'
import type { Mitigation, SimResult } from '../lib/types'
import { Slider } from './Quote'

export default function Simulator() {
  const [price, setPrice] = useState<number | null>(null)
  const [advance, setAdvance] = useState(30)
  const [fxVol, setFxVol] = useState(10)
  const [defect, setDefect] = useState(3)
  const [delayMax, setDelayMax] = useState(25)
  const [prodDays, setProdDays] = useState(55)
  const [range, setRange] = useState<[number, number]>([7, 11])
  const [solo, setSolo] = useState<number | null>(null)
  const [seed, setSeed] = useState(42)
  const [missingCert, setMissingCert] = useState(true)
  const [data, setData] = useState<{ result: SimResult; mitigations: Mitigation[]; inputs: any } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    post<{ inputs: any }>('/api/quote', rfqBody()).then(({ inputs }) => {
      const p = Number(inputs.target_price)
      setPrice(p); setRange([Math.round(p * 7.5) / 10, Math.round(p * 13) / 10])
      setAdvance(Math.round(Number(inputs.advance_pct) * 100))
      // The demo order is too big for one workshop: start from the Factory Alliance plan (55 days).
      const demo = !getRfq() && !getProfile()
      setProdDays(demo ? 55 : inputs.production_days); setSolo(demo ? inputs.production_days : null)
    }).catch((e) => setErr(e.message))
  }, [])

  useEffect(() => {
    if (price === null) return
    const t = setTimeout(() => {
      setBusy(true)
      // Beta(a, b) with mean = defect%: keep a=2, solve b
      const a = 2, b = Math.max(2, a / (defect / 100) - a)
      post<{ result: SimResult; mitigations: Mitigation[]; inputs: any }>('/api/simulate', {
        ...rfqBody(), price, advance_pct: advance / 100, production_days: prodDays, seed, runs: 5000, missing_certifications: missingCert,
        assumptions: { fx_annual_vol: fxVol / 100, defect_beta_a: a, defect_beta_b: b, prod_delay_max_days: delayMax },
      }).then((d) => { setData(d); setErr(null) }).catch((e) => setErr(e.message)).finally(() => setBusy(false))
    }, 300)
    return () => clearTimeout(t)
  }, [price, advance, fxVol, defect, delayMax, prodDays, seed, missingCert])

  const s = data?.result
  return (
    <div>
      <PageHeader eyebrow="Export pre-mortem" title="Deal Simulator"
        subtitle="Before you say yes, live through 5,000 possible futures of this deal: production delays, FX moves, raw-material price rises, late payments and defects.">
        <Badge kind="SIMULATED" />
      </PageHeader>
      {err && <div className="mb-4"><ErrorBox error={err} /></div>}
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card title="What if…">
          <div className="space-y-5">
            <Slider label={`Price: USD ${(price ?? 0).toFixed(2)}`} min={range[0]} max={range[1]} step={0.05} value={price ?? 0} onChange={setPrice} />
            <Slider label={`Advance: ${advance}%`} min={0} max={100} step={5} value={advance} onChange={setAdvance} />
            <Slider label={`Planned production: ${prodDays} days`} min={30} max={Math.max(120, prodDays)} step={1} value={prodDays} onChange={setProdDays} />
            {solo !== null && <p className="rounded-xl bg-blue-50 p-2 text-xs text-slateblue">Starts from the Factory Alliance plan (55 days). Working alone, this order needs about {solo} days.</p>}
            <Slider label={`FX volatility: ${fxVol}% / year`} min={0} max={30} step={1} value={fxVol} onChange={setFxVol} />
            <Slider label={`Average defect rate: ${defect}%`} min={1} max={12} step={0.5} value={defect} onChange={setDefect} />
            <Slider label={`Worst production delay: ${delayMax} days`} min={5} max={60} step={1} value={delayMax} onChange={setDelayMax} />
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-line p-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-green-900" checked={missingCert} onChange={(e) => setMissingCert(e.target.checked)} />
              <span><b>Required social audit (BSCI) still missing</b><br /><span className="text-ink-soft">Assumes a 15% chance the buyer rejects the shipment. Untick once you have the audit.</span></span>
            </label>
            <div className="flex items-center justify-between rounded-xl bg-green-50 p-3 text-sm">
              <span>Random seed: <b className="tabular">{seed}</b> · 5,000 runs</span>
              <button className="btn-ghost min-h-[36px] px-3 py-1 text-sm" onClick={() => setSeed((x) => x + 1)}>New seed</button>
            </div>
            <p className="text-xs text-ink-soft">All distributions are labelled SIMULATED ASSUMPTIONS. Same seed + same inputs = same result.</p>
          </div>
        </Card>
        <div className={`min-w-0 space-y-5 ${busy ? 'opacity-70' : ''} transition`}>
          {!s ? <Skeleton className="h-96" /> : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Chance of loss" value={fmt.pct(s.prob_loss)} tone={s.prob_loss > 0.1 ? 'bad' : 'good'} kind="SIMULATED"
                  explain={{ title: 'Probability of loss', value: fmt.pct(s.prob_loss), formula: 'runs with profit < 0 ÷ total runs', inputs: { runs: s.runs, seed: s.seed } }} />
                <Stat label="Typical profit (P50)" value={fmt.pkr(s.p50)} sub={<>P10 {fmt.pkr(s.p10)} · P90 {fmt.pkr(s.p90)}</>}
                  explain={{ title: 'Profit percentiles', formula: 'percentiles of the simulated profit distribution (PKR)', inputs: { P10: fmt.pkr(s.p10), P50: fmt.pkr(s.p50), P90: fmt.pkr(s.p90), mean: fmt.pkr(s.expected_profit_pkr) } }} />
                <Stat label="Late delivery" value={fmt.pct(s.prob_late, 0)} tone={s.prob_late > 0.25 ? 'bad' : 'default'}
                  explain={{ title: 'Probability of late delivery', formula: 'runs where production + delays + transit > deadline', inputs: { production_days: data!.inputs.production_days, transit_days: data!.inputs.transit_days, deadline_days: data!.inputs.deadline_days } }} />
                <Stat label={'Peak cash gap (P90)'} value={fmt.pkr(s.peak_cash_gap_p90)} sub={<Jargon term="Cash gap">what is this?</Jargon>}
                  explain={{ title: 'Peak cash gap', formula: 'max over time of (money out − money in), 90th percentile', inputs: { P50: fmt.pkr(s.peak_cash_gap_p50), P90: fmt.pkr(s.peak_cash_gap_p90) } }} />
              </div>
              <Card title="Profit across 5,000 futures" badge="SIMULATED"><ProfitHistogram sim={s} />
                <p className="text-xs text-ink-soft">Red bars are losing futures. Dashed lines mark <Jargon term="P50">P10 / P50 / P90</Jargon>.</p></Card>
              <div className="grid gap-5 xl:grid-cols-2">
                <Card title="What matters most (tornado)"><Tornado sim={s} /></Card>
                <Card title="Cash-flow timeline"><CashTimeline sim={s} /></Card>
              </div>
              <Card title="Safer deal terms — re-simulated" right={<span className="text-xs text-ink-soft">rule-based playbook</span>}>
                <div className="grid gap-3 md:grid-cols-2">
                  {data!.mitigations.map((m) => (
                    <div key={m.key} className="rounded-xl border border-line p-3">
                      <b className="text-green-900">{m.label}</b>
                      <p className="text-sm text-ink-soft">{m.why}</p>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
                        <Delta label="Loss chance" v={`${fmt.pct(m.result.prob_loss)}`} good={m.delta_prob_loss <= 0} d={`${m.delta_prob_loss > 0 ? '+' : ''}${(m.delta_prob_loss * 100).toFixed(1)} pts`} />
                        <Delta label="P50 profit" v={fmt.pkr(m.result.p50)} good={m.delta_p50 >= 0} d={`${m.delta_p50 >= 0 ? '+' : ''}${fmt.int(m.delta_p50)}`} />
                        <Delta label="Cash gap P90" v={fmt.pkr(m.result.peak_cash_gap_p90)} good={m.delta_peak_gap_p90 <= 0} d={`${fmt.int(m.delta_peak_gap_p90)}`} />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Delta({ label, v, d, good }: { label: string; v: string; d: string; good: boolean }) {
  return <div className="rounded-lg bg-green-50 p-2"><div className="text-[11px] text-ink-soft">{label}</div><div className="font-bold tabular">{v}</div><div className={`text-xs font-semibold ${good ? 'text-green-700' : 'text-danger'}`}>{d}</div></div>
}
