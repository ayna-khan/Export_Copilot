import { AlertTriangle, BadgeCheck, Bot, FlaskConical, HelpCircle, Info, Link2, Loader2, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useApp, type Explain, type Provenance } from '../lib/store'
import { PAGE, pick, tr } from '../lib/i18n'

const BADGE: Record<Provenance['kind'], { label: string; cls: string; icon: ReactNode; help: string }> = {
  VERIFIED_DOCUMENT: { label: 'Verified', cls: 'bg-green-900 text-white', icon: <BadgeCheck size={12} />, help: 'Checked against an uploaded document.' },
  PUBLIC_SOURCE: { label: 'Public source', cls: 'border border-green-700 text-green-900 bg-white', icon: <Link2 size={12} />, help: 'From a public, cited source. Verify for your case.' },
  USER_DECLARED: { label: 'You declared', cls: 'bg-gray-100 text-gray-700 border border-gray-300', icon: <UserRound size={12} />, help: 'Entered by the maker; not independently verified.' },
  AI_SUGGESTED: { label: 'AI suggested', cls: 'bg-amber-100 text-amber-800 border border-amber-300', icon: <Bot size={12} />, help: 'Suggested by software. Please confirm or edit.' },
  SIMULATED: { label: 'DEMO · Simulated', cls: 'hatched text-slateblue border border-slateblue/40', icon: <FlaskConical size={12} />, help: 'Simulated demo data or assumption — not real-world data.' },
}

export function Badge({ kind, title }: { kind: Provenance['kind']; title?: string }) {
  const b = BADGE[kind]
  return <span className={`chip ${b.cls}`} title={title ?? b.help} aria-label={`${b.label}: ${b.help}`}>{b.icon}{b.label}</span>
}

export function Card({ children, className = '', title, right, badge }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode; badge?: Provenance['kind'] }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || right || badge) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-green-900">{title}</h3>
          <div className="flex items-center gap-2">{badge && <Badge kind={badge} />}{right}</div>
        </div>
      )}
      {children}
    </section>
  )
}

/** A number the user can tap to see formula, inputs and source (Glass-Box). */
export function Stat({ label, value, sub, explain, tone = 'default', kind }: {
  label: ReactNode; value: ReactNode; sub?: ReactNode; explain?: Explain; tone?: 'default' | 'good' | 'warn' | 'bad'; kind?: Provenance['kind']
}) {
  const open = useApp((s) => s.openExplain)
  const toneCls = { default: 'text-green-900', good: 'text-green-700', warn: 'text-warn', bad: 'text-danger' }[tone]
  const inner = (
    <>
      <div className="label flex items-center gap-1">{label}{explain && <HelpCircle size={12} className="opacity-60" />}</div>
      <div className={`mt-1 text-2xl font-extrabold tabular ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-sm text-ink-soft">{sub}</div>}
      {kind && <div className="mt-2"><Badge kind={kind} /></div>}
    </>
  )
  return explain ? (
    <button onClick={() => open(explain)} className="card p-4 text-left hover:ring-2 hover:ring-gold/50 focus-visible:ring-4 focus-visible:ring-gold/40 outline-none transition" aria-label={`${typeof label === "string" ? label : explain?.title ?? ""}: tap to see how it is calculated`}>
      {inner}
    </button>
  ) : <div className="card p-4">{inner}</div>
}

const JARGON: Record<string, string> = {
  FOB: 'Free On Board: you deliver the goods onto the ship at the Pakistani port (e.g. Karachi). The buyer pays sea freight and insurance from there.',
  CIF: 'Cost, Insurance & Freight: you pay sea freight and insurance to the buyer’s port. Higher price, more cost and risk for you.',
  DAP: 'Delivered At Place: you deliver to the buyer’s named place, paying freight. The buyer pays import duties.',
  EXW: 'Ex Works: the buyer collects from your factory and handles everything after.',
  'L/C': 'Letter of Credit: the buyer’s bank promises to pay you when you present the correct shipping documents. Safer than open credit.',
  'B/L': 'Bill of Lading: the shipping document issued by the carrier; it proves the goods were shipped.',
  MOQ: 'Minimum Order Quantity: the smallest order that is worth producing.',
  'HS code': 'Harmonized System code: the international product code used by customs to apply duties.',
  'Break-even': 'The price where you make zero profit — below it, every piece loses money.',
  'Walk-away': 'Your lowest acceptable price: below it you don’t make your minimum margin. Don’t go lower.',
  Anchor: 'Your opening price in negotiation — a bit above where you hope to settle.',
  P50: 'The middle outcome: half of the simulated futures were better, half worse.',
  'Cash gap': 'The most money you will have spent before the buyer pays — you need this much working capital.',
  'GSP+': 'EU trade preference scheme that gives reduced or zero duty to eligible countries including Pakistan.',
  Incoterm: 'Standard trade terms (FOB, CIF…) that say who pays for and is responsible for each step of shipping.',
}

export function Jargon({ term, children }: { term: keyof typeof JARGON | string; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const text = JARGON[term]
  if (!text) return <>{children ?? term}</>
  return (
    <span className="relative inline-block">
      <button type="button" className="underline decoration-dotted decoration-gold underline-offset-4 font-semibold" onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)} aria-expanded={open} aria-label={`What is ${term}?`}>
        {children ?? term}
      </button>
      {open && <span role="tooltip" className="absolute left-0 top-full z-30 mt-1 w-72 rounded-xl bg-green-900 p-3 text-sm font-normal text-white shadow-lg">
        <b className="text-gold">What is {term}?</b><br />{text}</span>}
    </span>
  )
}

export function Skeleton({ className = 'h-24' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-green-100 ${className}`} />
}

export function Loading({ text = 'Working…' }: { text?: string }) {
  return <div className="flex items-center gap-2 text-ink-soft" role="status"><Loader2 className="animate-spin" size={18} />{text}</div>
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="card flex items-start gap-3 border-danger/30 bg-red-50 p-4 text-danger" role="alert">
      <AlertTriangle size={20} className="mt-0.5 shrink-0" />
      <div className="flex-1"><b>We couldn’t complete that.</b> <span className="text-ink">{error}</span></div>
      {onRetry && <button className="btn-ghost min-h-[40px] py-1" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode; eyebrow?: string }) {
  const lang = useApp((s) => s.lang)
  const [more, setMore] = useState(false)
  const page = PAGE[window.location.pathname]
  const ur = lang === 'ur' ? 'urdu' : ''
  return (
    <header className="mb-4">
      <div className="flex flex-wrap items-center gap-2" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
        <h1 className={`h-section ${ur}`}>{page && lang !== 'en' ? pick(page.title, lang) : title}</h1>
        {subtitle && (
          <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-label={tr('info', 'en')}
            className={`grid h-9 w-9 place-items-center rounded-full border border-line ${more ? 'bg-green-900 text-white' : 'bg-white text-green-900'}`}><Info size={18} /></button>
        )}
        {children && <div className="flex flex-wrap gap-1.5">{children}</div>}
      </div>
      {page && <p className={`mt-1 text-ink-soft ${ur}`} dir={lang === 'ur' ? 'rtl' : 'ltr'}>{pick(page.summary, lang)}</p>}
      {more && subtitle && <p className="mt-2 max-w-3xl rounded-xl border border-line bg-white p-3 text-sm text-ink-soft">{subtitle}</p>}
    </header>
  )
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#01411C" />
      <circle cx="29" cy="33" r="16" fill="#fff" />
      <circle cx="35" cy="29.5" r="13.5" fill="#01411C" />
      <path d="M45 19l1.9 4.6 5 .4-3.8 3.2 1.2 4.8L45 29.4 40.7 32l1.2-4.8-3.8-3.2 5-.4z" fill="#fff" />
    </svg>
  )
}

export function Meter({ value, color = '#1F9D55' }: { value: number; color?: string }) {
  return (
    <div className="h-2 w-full rounded-full bg-green-100" role="meter" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2 rounded-full transition-all" style={{ width: `${Math.max(2, Math.min(100, value * 100))}%`, background: color }} />
    </div>
  )
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    VERIFIED: 'bg-green-900 text-white', PASS: 'bg-green-100 text-green-900', SELF_DECLARED: 'bg-gray-100 text-gray-700',
    MISSING: 'bg-red-100 text-danger', FAIL: 'bg-red-100 text-danger', EXPIRED: 'bg-red-100 text-danger', EXPIRING_SOON: 'bg-amber-100 text-amber-800',
    WARN: 'bg-amber-100 text-amber-800', BUYER_HANDLES: 'bg-blue-50 text-slateblue', NEEDS_VERIFICATION: 'bg-amber-50 text-amber-800',
    LOW: 'bg-green-100 text-green-900', MEDIUM: 'bg-amber-100 text-amber-800', HIGH: 'bg-red-100 text-danger',
    GO: 'bg-green-900 text-white', 'GO WITH CONDITIONS': 'bg-gold text-green-900', 'NO-GO': 'bg-danger text-white',
  }
  return <span className={`chip ${map[status] ?? 'bg-gray-100 text-gray-700'}`}>{status.replace(/_/g, ' ')}</span>
}
