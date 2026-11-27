import { Camera, Check, Mic, MicOff, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, ErrorBox, Loading, PageHeader } from '../components/ui'
import { post, upload } from '../lib/api'
import { CERT_OPTIONS, getProfile, PRESETS, setProfile, STAGE_OPTIONS, type FactoryInput } from '../lib/session'

type Mode = 'voice' | 'photos' | 'form'
interface Seen { name: string; confidence: number }
interface Eye { machinery: Seen[]; materials: Seen[]; product_categories: Seen[]; process_stages: string[]; finish_quality: string; notes: string }
const MODES: [Mode, string][] = [['voice', 'Speak'], ['photos', 'Photos (Machine Eye)'], ['form', 'Form']]
const merge = (a: string[], b: (string | null | undefined)[]) => [...new Set([...a, ...b.filter((x): x is string => !!x)])]
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)

export default function Intake() {
  const [mode, setMode] = useState<Mode>('voice')
  const [form, setForm] = useState<FactoryInput>(() => getProfile() ?? PRESETS[0].value)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = <K extends keyof FactoryInput>(k: K, v: FactoryInput[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  async function save() {
    setErr(null)
    const before = getProfile()
    setProfile(form)
    try { await post('/api/quote', {}); setSaved(true) } // the server validates the profile
    catch (e: any) { setProfile(before); setErr(`${e.message} Check that every number is filled in.`) }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader eyebrow="First useful result in 5 minutes" title="Tell us about your factory"
        subtitle="Speak, add photos or fill the form. Whatever we detect goes into the form below for you to check — nothing is used until you save." />
      <div className="flex flex-wrap gap-2">{MODES.map(([m, label]) => <button key={m} className={`chip min-h-[44px] px-4 text-sm ${mode === m ? 'bg-green-900 text-white' : 'bg-green-100 text-green-900'}`} onClick={() => setMode(m)}>{label}</button>)}</div>

      {mode === 'voice' && <Voice onUse={(x) => {
        setForm((f) => ({
          ...f,
          product_description: x.product ? `${x.product} (from voice — please describe)` : f.product_description,
          monthly_capacity_units: x.monthly_capacity_units ?? f.monthly_capacity_units,
          workers: x.workers ?? f.workers,
          materials_available: merge(f.materials_available, x.materials ?? []),
          machinery: merge(f.machinery, x.machinery ?? []),
        }))
        setSaved(false); setMode('form')
      }} />}

      {mode === 'photos' && <MachineEye onUse={(x) => {
        setForm((f) => ({
          ...f,
          machinery: merge(f.machinery, x.machinery.map((m) => m.name)),
          materials_available: merge(f.materials_available, x.materials.map((m) => m.name)),
          process_stages: merge(f.process_stages, x.process_stages),
        }))
        setSaved(false); setMode('form')
      }} />}

      <Card title="Your factory profile" badge="USER_DECLARED">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-soft">Start from:</span>
          {PRESETS.map((p) => <button key={p.label} className="chip min-h-[36px] border border-line bg-white px-3 text-green-900" onClick={() => { setForm(p.value); setSaved(false) }}>{p.label}</button>)}
          <span className="text-xs text-ink-soft">Sample numbers are SIMULATED — replace them with yours.</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Text label="Workshop name" value={form.name} onChange={(v) => set('name', v)} />
          <Text label="City" value={form.city} onChange={(v) => set('city', v)} />
          <label><span className="label">Product family</span>
            <select className="input mt-1" value={form.product_family} onChange={(e) => set('product_family', e.target.value)}>
              {['footballs', 'goalkeeper gloves', 'surgical instruments', 'leather goods'].map((x) => <option key={x}>{x}</option>)}</select></label>
          <Num label="Workers" value={form.workers} onChange={(v) => set('workers', v)} />
          <div className="md:col-span-2"><Text label="What you make" value={form.product_description} onChange={(v) => set('product_description', v)} /></div>
          <Num label="Monthly capacity (pieces)" value={form.monthly_capacity_units} onChange={(v) => set('monthly_capacity_units', v)} />
          <Num label="Already committed per month" value={form.committed_units_per_month} onChange={(v) => set('committed_units_per_month', v)} />
          <Num label="Minimum lead time (days)" value={form.lead_time_days_min} onChange={(v) => set('lead_time_days_min', v)} />
          <Text label="Exchange rate (PKR per USD)" value={form.fx_pkr_per_usd} onChange={(v) => set('fx_pkr_per_usd', v)} />
          <Text label="Machinery (comma separated)" value={form.machinery.join(', ')} onChange={(v) => set('machinery', v.split(',').map((x) => x.trimStart()))} onBlur={() => set('machinery', list(form.machinery.join(',')))} />
          <Text label="Materials you use (comma separated)" value={form.materials_available.join(', ')} onChange={(v) => set('materials_available', v.split(',').map((x) => x.trimStart()))} onBlur={() => set('materials_available', list(form.materials_available.join(',')))} />
        </div>

        <Toggles label="Process stages you do in-house" options={STAGE_OPTIONS.map((s) => [s, s])} selected={form.process_stages}
          onToggle={(s) => set('process_stages', form.process_stages.includes(s) ? form.process_stages.filter((x) => x !== s) : [...form.process_stages, s])} />
        <Toggles label="Certificates you hold (shown as self-declared)" options={CERT_OPTIONS} selected={form.certifications.map((c) => c.code)}
          onToggle={(code) => set('certifications', form.certifications.some((c) => c.code === code)
            ? form.certifications.filter((c) => c.code !== code)
            : [...form.certifications, { code, name: CERT_OPTIONS.find((c) => c[0] === code)![1], expiry: null }])} />

        <Rows title="Materials per piece" cols={[['name', 'Material'], ['qty_per_unit', 'Qty'], ['unit_price_pkr', 'PKR each']]} rows={form.bom}
          blank={{ name: '', qty_per_unit: '1', unit_price_pkr: '' }} onChange={(r) => set('bom', r)} />
        <Rows title="Labour per piece" cols={[['name', 'Step'], ['minutes_per_unit', 'Minutes'], ['wage_pkr_per_minute', 'PKR/min']]} rows={form.labour}
          blank={{ name: '', minutes_per_unit: '', wage_pkr_per_minute: '' }} onChange={(r) => set('labour', r)} />
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Text label="Packaging (PKR/piece)" value={form.packaging_pkr_per_unit} onChange={(v) => set('packaging_pkr_per_unit', v)} />
          <Text label="Overhead (0.12 = 12%)" value={form.overhead_pct_of_direct} onChange={(v) => set('overhead_pct_of_direct', v)} />
          <Text label="Material waste (0.06 = 6%)" value={form.waste_pct} onChange={(v) => set('waste_pct', v)} />
        </div>
        <p className="mt-2 text-xs text-ink-soft">Freight, tooling, samples and bank-rate figures stay at the demo defaults and can be changed in ReverseQuote’s inputs later.</p>

        {err && <div className="mt-3"><ErrorBox error={err} /></div>}
        <button className="btn-primary mt-4" onClick={save}><Check size={18} />Save and use my factory</button>
        {saved && (
          <div className="mt-3 rounded-xl bg-green-100 p-3 text-sm text-green-900" role="status">
            Saved in this browser. Every screen now uses your numbers.
            <div className="mt-2 flex flex-wrap gap-2"><a className="btn-primary" href="/run">Run it for my factory</a><Link className="btn-ghost" to="/dna">See my Export DNA</Link></div>
          </div>)}
      </Card>
    </div>
  )
}

function Voice({ onUse }: { onUse: (x: any) => void }) {
  const [transcript, setTranscript] = useState('hum football banate hain, mahine mein paanch hazaar, 40 karigar hain, PU aur latex use karte hain')
  const [state, setState] = useState<'idle' | 'listening' | 'working'>('idle')
  const [res, setRes] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  const stop = useRef<() => void>(() => {})
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

  async function record() {
    // Fallback for browsers without speech recognition: record and transcribe on the server.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => chunks.push(e.data)
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop())
      setState('working')
      try { setTranscript((await upload<{ transcript: string }>('/api/voice/transcribe', 'file', [new Blob(chunks, { type: rec.mimeType })], 'speech')).transcript) }
      catch (e: any) { setErr(e.message) }
      setState('idle')
    }
    stop.current = () => rec.stop()
    rec.start(); setState('listening')
  }

  function listen() {
    setErr(null); setRes(null)
    if (!SR) { record().catch(() => setErr('Microphone not available — please type instead.')); return }
    const r = new SR(); r.lang = 'ur-PK'; r.interimResults = true; r.continuous = false
    r.onresult = (e: any) => setTranscript(Array.from(e.results).map((x: any) => x[0].transcript).join(' '))
    r.onend = () => setState('idle')
    r.onerror = () => { setState('idle'); setErr('Could not hear you — please try again or type.') }
    stop.current = () => r.stop()
    r.start(); setState('listening')
  }

  async function understand() {
    setErr(null); setState('working')
    try { setRes(await post('/api/voice/intake', { transcript })) } catch (e: any) { setErr(e.message) }
    setState('idle')
  }
  const x = res?.extracted
  return (
    <Card title="Speak in Urdu, Roman Urdu or English">
      <div className="flex flex-col items-center gap-3 py-2">
        <button onClick={state === 'listening' ? () => stop.current() : listen} className={`grid h-24 w-24 place-items-center rounded-full ${state === 'listening' ? 'animate-pulse bg-danger' : 'bg-green-900'} text-white shadow-lg`} aria-label={state === 'listening' ? 'Stop listening' : 'Start speaking'}>
          {state === 'listening' ? <MicOff size={40} /> : <Mic size={40} />}</button>
        <p className="text-sm text-ink-soft">{state === 'listening' ? 'Listening… tap to stop' : 'Tap and speak, e.g. “hum football banate hain, mahine mein paanch hazaar…”'}</p>
      </div>
      <textarea className="input min-h-[90px] py-2" value={transcript} onChange={(e) => setTranscript(e.target.value)} aria-label="Transcript" />
      <button className="btn-primary mt-3" onClick={understand} disabled={state !== 'idle' || transcript.length < 3}>Understand</button>
      {state === 'working' && <div className="mt-2"><Loading /></div>}
      {err && <div className="mt-3"><ErrorBox error={err} /></div>}
      {x && (
        <div className="mt-4 rounded-2xl border-2 border-gold p-4">
          <div className="flex items-center justify-between gap-2"><b className="text-green-900">Here’s what we understood</b><Badge kind="AI_SUGGESTED" /></div>
          <p className="mt-2">{x.readback_en}</p>
          <p className="urdu mt-1 text-lg" dir="rtl" lang="ur">{x.readback_ur}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button className="btn-primary" onClick={() => onUse(x)}><Check size={18} />Yes, put it in the form</button><button className="btn-ghost" onClick={() => setRes(null)}>No, let me fix it</button></div>
          <p className="mt-2 text-xs text-ink-soft">Read by: {res.extractor === 'ai' ? 'AI model' : 'built-in rules'}.</p>
        </div>)}
    </Card>
  )
}

function MachineEye({ onUse }: { onUse: (x: Eye) => void }) {
  const [res, setRes] = useState<Eye | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function analyse(files: FileList) {
    setBusy(true); setErr(null); setRes(null)
    try { setRes((await upload<{ result: Eye }>('/api/vision/machine-eye', 'files', Array.from(files).slice(0, 3))).result) }
    catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  const group = (title: string, items: Seen[]) => items.length > 0 && (
    <div><div className="label">{title}</div><ul className="mt-1 space-y-1 text-sm">{items.map((i) => <li key={i.name} className="flex justify-between gap-2 rounded-lg bg-green-50 px-2 py-1"><span>{i.name}</span><span className="tabular text-ink-soft">{Math.round(i.confidence * 100)}%</span></li>)}</ul></div>)
  return (
    <Card title="Machine Eye: photos to capabilities">
      <p className="text-sm text-ink-soft">Up to 3 photos of machines or products (max 4 MB each). Photos are sent to the AI model for this request only and are not stored by us.</p>
      <label className="btn-primary mt-3 cursor-pointer"><Camera size={18} />Choose photos
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => e.target.files?.length && analyse(e.target.files)} /></label>
      {busy && <div className="mt-2"><Loading text="Looking at your photos…" /></div>}
      {err && <div className="mt-3"><ErrorBox error={err} /></div>}
      {res && (
        <div className="mt-4 space-y-3 rounded-2xl border-2 border-gold p-4">
          <div className="flex items-center justify-between gap-2"><b className="text-green-900">Suggested from your photos</b><Badge kind="AI_SUGGESTED" /></div>
          {group('Machinery', res.machinery)}{group('Materials', res.materials)}{group('Products', res.product_categories)}
          <p className="text-sm">Finish quality: {res.finish_quality}. {res.notes}</p>
          <button className="btn-primary" onClick={() => onUse(res)}><Check size={18} />Add to the form for review</button>
        </div>)}
    </Card>
  )
}

function Text({ label, value, onChange, onBlur }: { label: ReactNode; value: string; onChange: (v: string) => void; onBlur?: () => void }) {
  return <label className="block"><span className="label">{label}</span><input className="input mt-1" value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} /></label>
}
function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return <label className="block"><span className="label">{label}</span><input className="input mt-1" type="number" min={0} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
}
function Toggles({ label, options, selected, onToggle }: { label: string; options: [string, string][]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <fieldset className="mt-4"><legend className="label">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-1.5">{options.map(([v, l]) => <button type="button" key={v} aria-pressed={selected.includes(v)} onClick={() => onToggle(v)} className={`chip min-h-[40px] px-3 text-sm ${selected.includes(v) ? 'bg-green-900 text-white' : 'bg-green-100 text-green-900'}`}>{l}</button>)}</div>
    </fieldset>
  )
}
function Rows<T extends Record<string, string>>({ title, cols, rows, blank, onChange }: { title: string; cols: [keyof T & string, string][]; rows: T[]; blank: T; onChange: (r: T[]) => void }) {
  return (
    <fieldset className="mt-4"><legend className="label">{title}</legend>
      {rows.map((row, i) => (
        <div key={i} className="mt-1 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5">
          {cols.map(([k, l]) => <input key={k} className="input min-w-0" placeholder={l} aria-label={`${title}: ${l} ${i + 1}`} value={row[k]} onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)))} />)}
          <button type="button" className="btn-ghost min-h-[40px] px-2" aria-label={`Remove row ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
        </div>))}
      <button type="button" className="btn-ghost mt-2 min-h-[40px]" onClick={() => onChange([...rows, { ...blank }])}><Plus size={16} />Add row</button>
    </fieldset>
  )
}
