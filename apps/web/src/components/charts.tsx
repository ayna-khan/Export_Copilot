/* Charts — palette validated with the dataviz validator: #0B6B3A, #B8901A, #3E6FA8 (light surface).
   Gold has <3:1 contrast, so gold marks always carry visible labels/tooltips. One axis per chart. */
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { SimResult, WaterfallLine } from '../lib/types'

export const C = { green: '#0B6B3A', gold: '#B8901A', blue: '#3E6FA8', grid: '#E3EDE6', axis: '#4A5F52', loss: '#C0392B' }
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #D7E5DB', fontSize: 13 }, cursor: { fill: 'rgba(1,65,28,.05)' } }
const axis = { stroke: C.axis, fontSize: 12, tickLine: false, axisLine: false }
const k = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${Math.round(v / 1e3)}k` : `${Math.round(v)}`)

/** Cost waterfall: floating bars built from cumulative sums (stacked invisible base + visible step). */
export function Waterfall({ lines, price, currency }: { lines: WaterfallLine[]; price: number; currency: string }) {
  let acc = 0
  const data = lines.filter((l) => Number(l.amount) > 0.00005).map((l) => {
    const v = Number(l.amount); const row = { name: l.label.replace(/\(.*\)/, '').trim(), base: acc, value: v, kind: l.kind, formula: l.formula }
    acc += v; return row
  })
  const landed = acc
  data.push({ name: 'Landed cost', base: 0, value: landed, kind: 'total', formula: 'sum of all lines' })
  const margin = price - landed
  data.push({ name: margin >= 0 ? 'Margin' : 'Loss', base: Math.min(landed, price), value: Math.abs(margin), kind: margin >= 0 ? 'margin' : 'loss', formula: 'price − landed cost' })
  const color = (kind: string) => ({ variable: C.green, fixed_per_order: C.blue, price_rate: C.gold, total: '#01411C', margin: '#1F9D55', loss: C.loss }[kind] ?? C.green)
  return (
    <div>
      <div className="h-[340px]" role="img" aria-label={`Cost waterfall: landed cost ${currency} ${landed.toFixed(2)} versus price ${currency} ${price.toFixed(2)}`}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 60 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="name" {...axis} interval={0} angle={-35} textAnchor="end" height={70} />
            <YAxis {...axis} tickFormatter={(v) => v.toFixed(1)} width={40} />
            <Tooltip {...tip} formatter={(v: number, n: string) => (n === 'base' ? [null, null] : [`${currency} ${v.toFixed(3)}`, 'per unit'])} />
            <ReferenceLine y={price} stroke={C.gold} strokeDasharray="5 4" strokeWidth={2} label={{ value: `Target ${currency} ${price.toFixed(2)}`, position: 'insideTopRight', fill: '#8A6D12', fontSize: 12 }} />
            <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
            <Bar dataKey="value" stackId="w" radius={[4, 4, 0, 0]} stroke="#fff" strokeWidth={2}>
              {data.map((d) => <Cell key={d.name} fill={color(d.kind)} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-3 text-xs text-ink-soft">
        <LegendDot c={C.green} t="Production & per-unit costs" /><LegendDot c={C.blue} t="Per-order fixed costs ÷ qty" /><LegendDot c={C.gold} t="Price-linked (FX buffer, commission…)" /><LegendDot c="#1F9D55" t="Margin" />
      </div>
    </div>
  )
}

export function LegendDot({ c, t, dashed }: { c: string; t: string; dashed?: boolean }) {
  return <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: dashed ? 'transparent' : c, border: dashed ? `2px dashed ${c}` : undefined }} />{t}</span>
}

export function ProfitHistogram({ sim }: { sim: SimResult }) {
  const data = sim.histogram.map((h) => ({ mid: (h.from + h.to) / 2, count: h.count, loss: h.to <= 0 }))
  return (
    <div className="h-[260px]" role="img" aria-label={`Profit distribution: P10 ${k(sim.p10)}, P50 ${k(sim.p50)}, P90 ${k(sim.p90)} PKR`}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 22, right: 10, left: 0, bottom: 4 }} barCategoryGap={1}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="mid" type="number" domain={['dataMin', 'dataMax']} {...axis} tickFormatter={k} />
          <YAxis {...axis} width={36} />
          <Tooltip {...tip} labelFormatter={(v) => `Profit ≈ PKR ${k(Number(v))}`} formatter={(v: number) => [`${v} runs`, 'Simulated futures']} />
          <Bar dataKey="count" radius={[3, 3, 0, 0]}>{data.map((d, i) => <Cell key={i} fill={d.loss ? C.loss : C.green} />)}</Bar>
          {[['P10', sim.p10], ['P50', sim.p50], ['P90', sim.p90]].map(([n, v]) => (
            <ReferenceLine key={n} x={v as number} stroke={C.gold} strokeWidth={2} strokeDasharray="4 3" label={{ value: n as string, position: 'top', fill: '#8A6D12', fontSize: 12, fontWeight: 700 }} />
          ))}
          <ReferenceLine x={0} stroke={C.axis} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Tornado: diverging bars around the base profit (loss side red, gain side green). */
export function Tornado({ sim }: { sim: SimResult }) {
  const base = sim.base_profit_pkr
  const data = sim.tornado.map((t) => ({ factor: t.factor, down: t.low_profit - base, up: t.high_profit - base, low: t.low_profit, high: t.high_profit }))
  return (
    <div className="h-[260px]" role="img" aria-label="Tornado chart of what moves profit most">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" stackOffset="sign" margin={{ top: 4, right: 16, left: 8, bottom: 4 }} barCategoryGap={8}>
          <CartesianGrid horizontal={false} stroke={C.grid} />
          <XAxis type="number" {...axis} tickFormatter={k} />
          <YAxis type="category" dataKey="factor" {...axis} width={170} />
          <Tooltip {...tip} formatter={(v: number, n: string) => [`PKR ${k(v)} vs base`, n === 'down' ? 'Bad case' : 'Good case']} />
          <ReferenceLine x={0} stroke={C.axis} />
          <Bar dataKey="down" stackId="t" fill={C.loss} radius={[4, 0, 0, 4]} />
          <Bar dataKey="up" stackId="t" fill={C.green} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CashTimeline({ sim }: { sim: SimResult }) {
  const data = sim.cash_timeline.map((c) => ({ day: c.day, p50: c.p50_cumulative, p10: c.p10_cumulative }))
  return (
    <div className="h-[260px]" role="img" aria-label={`Cash position over time; peak cash gap P90 ${k(sim.peak_cash_gap_p90)} PKR`}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="gap" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.loss} stopOpacity={0.05} /><stop offset="100%" stopColor={C.loss} stopOpacity={0.25} /></linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="day" {...axis} tickFormatter={(d) => `day ${d}`} />
          <YAxis {...axis} tickFormatter={k} width={44} />
          <Tooltip {...tip} labelFormatter={(d) => `Day ${d}`} formatter={(v: number, n: string) => [`PKR ${k(v)}`, n === 'p50' ? 'Typical (P50)' : 'Bad case (P10)']} />
          <ReferenceLine y={0} stroke={C.axis} />
          <Area type="stepAfter" dataKey="p10" stroke={C.blue} strokeWidth={2} strokeDasharray="5 4" fill="url(#gap)" />
          <Area type="stepAfter" dataKey="p50" stroke={C.green} strokeWidth={2} fill="transparent" />
          <Legend formatter={(v) => (v === 'p50' ? 'Typical cash position (P50)' : 'Bad case (P10) — shaded = cash gap')} wrapperStyle={{ fontSize: 12 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CapabilityRadar({ data }: { data: { skill: string; value: number }[] }) {
  return (
    <div className="h-[300px]" role="img" aria-label="Capability radar">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke={C.grid} />
          <PolarAngleAxis dataKey="skill" tick={{ fill: C.axis, fontSize: 12 }} />
          <PolarRadiusAxis domain={[0, 1]} tick={false} axisLine={false} />
          <Radar dataKey="value" stroke={C.green} strokeWidth={2} fill={C.green} fillOpacity={0.2} dot={{ r: 4, fill: C.green }} />
          <Tooltip {...tip} formatter={(v: number) => [`${Math.round(v * 100)} / 100`, 'Self-assessed']} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}
