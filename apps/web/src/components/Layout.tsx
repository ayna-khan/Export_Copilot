import { AnimatePresence, motion } from 'framer-motion'
import { FlaskConical, Menu, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useT } from '../lib/i18n'
import { useApp } from '../lib/store'
import { getProfile } from '../lib/session'
import { Badge, Logo } from './ui'

const NAV: [string, string][] = [
  ['/run', 'nav.run'], ['/dna', 'nav.dna'], ['/markets', 'nav.markets'], ['/buyers', 'nav.buyers'], ['/rfq', 'nav.rfq'],
  ['/quote', 'nav.quote'], ['/compliance', 'nav.compliance'], ['/simulator', 'nav.simulator'], ['/alliance', 'nav.alliance'],
  ['/dojo', 'nav.dojo'], ['/passport', 'nav.passport'], ['/documents', 'nav.documents'], ['/roi', 'nav.roi'], ['/intake', 'nav.intake'], ['/cluster', 'nav.cluster'],
  ['/settings', 'nav.settings'],
]

export function DemoBanner() {
  const t = useT()
  return (
    <div className="hatched border-b border-slateblue/30 bg-white/70 px-4 py-1.5 text-center text-sm text-slateblue" role="note">
      <FlaskConical size={14} className="mr-1 inline" />{t(getProfile() ? 'demo.banner.own' : 'demo.banner')}
    </div>
  )
}

function ExplainDrawer() {
  const { explain, closeExplain } = useApp()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeExplain()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeExplain])
  return (
    <AnimatePresence>
      {explain && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-green-900/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeExplain} />
          <motion.aside role="dialog" aria-modal="true" aria-label={`How we calculated: ${explain.title}`}
            className="fixed right-0 top-0 z-50 h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl"
            initial={{ x: 480 }} animate={{ x: 0 }} exit={{ x: 480 }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}>
            <div className="craft-border -mx-6 -mt-6 mb-5" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="label text-gold-dark">Glass-Box · how we got this number</div>
                <h2 className="text-xl font-extrabold text-green-900">{explain.title}</h2>
              </div>
              <button className="btn-ghost min-h-[40px] px-3" onClick={closeExplain} aria-label="Close"><X size={18} /></button>
            </div>
            {explain.value && <div className="mt-4 rounded-2xl bg-green-50 p-4 text-3xl font-extrabold text-green-900 tabular">{explain.value}</div>}
            {explain.formula && (<div className="mt-4"><div className="label">Formula</div>
              <code className="mt-1 block rounded-xl bg-green-900 p-3 text-sm text-white">{explain.formula}</code></div>)}
            {explain.inputs && Object.keys(explain.inputs).length > 0 && (
              <div className="mt-4"><div className="label">Inputs</div>
                <table className="mt-1 w-full text-sm"><tbody>
                  {Object.entries(explain.inputs).map(([k, v]) => (
                    <tr key={k} className="border-b border-line"><td className="py-1.5 pr-3 text-ink-soft">{k.replace(/_/g, ' ')}</td><td className="py-1.5 text-right font-semibold tabular">{String(v)}</td></tr>
                  ))}
                </tbody></table></div>
            )}
            {explain.provenance && (
              <div className="mt-4"><div className="label">Source</div>
                <div className="mt-1 flex flex-wrap items-center gap-2"><Badge kind={explain.provenance.kind} />
                  {explain.provenance.source_url ? <a className="text-green-700 underline" href={explain.provenance.source_url} target="_blank" rel="noreferrer">{explain.provenance.source_title ?? 'Source'}</a>
                    : <span className="text-sm text-ink-soft">{explain.provenance.source_title ?? ''}</span>}
                </div>
                {explain.provenance.notes && <p className="mt-2 text-sm text-ink-soft">{explain.provenance.notes}</p>}
              </div>
            )}
            {explain.notes && <p className="mt-4 rounded-xl bg-gold-soft p-3 text-sm">{explain.notes}</p>}
            <p className="mt-6 text-xs text-ink-soft">All money calculations are done by tested, deterministic code — never by the AI.</p>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

export function Layout({ children }: { children?: ReactNode }) {
  const t = useT()
  const { lang, setLang, fontScale } = useApp()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => { document.documentElement.style.setProperty('--fs', `${fontScale}px`) }, [fontScale])
  useEffect(() => { document.documentElement.lang = lang === 'ur' ? 'ur' : 'en' }, [lang])
  const isLanding = loc.pathname === '/'
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <header className="sticky top-0 z-30 bg-green-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
          <NavLink to="/" className="flex items-center gap-2.5" aria-label="Export Copilot home">
            <Logo size={34} />
            <div className="leading-tight"><div className="font-extrabold tracking-tight">Export Copilot</div>
              <div className="text-[11px] text-green-100/80">Made in Pakistan. Sold to the world.</div></div>
          </NavLink>
          <div className="flex-1" />
          <button onClick={() => setLang(lang === 'en' ? 'ur' : 'en')} className="rounded-lg border border-white/30 px-3 py-1.5 text-sm hover:bg-white/10 min-h-[40px]"
            aria-label="Switch language">{lang === 'en' ? <span className="urdu">اردو</span> : 'English'}</button>
          {!isLanding && <button className="rounded-lg border border-white/30 p-2 lg:hidden min-h-[40px]" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            {open ? <X size={20} /> : <Menu size={20} />}</button>}
        </div>
        <div className="craft-border" />
      </header>
      <DemoBanner />
      <div className={`mx-auto max-w-7xl ${isLanding ? '' : 'lg:flex lg:gap-6 px-4'}`}>
        {!isLanding && (
          <nav aria-label="Main" className={`${open ? 'block' : 'hidden'} lg:block lg:w-60 lg:shrink-0 py-4 lg:sticky lg:top-[72px] lg:h-[calc(100vh-80px)] lg:overflow-y-auto`}>
            <ul className="space-y-0.5">
              {NAV.map(([to, key]) => (
                <li key={to}><NavLink to={to} className={({ isActive }) => `flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-medium transition ${isActive ? 'bg-green-900 text-white' : 'text-ink hover:bg-green-100'} ${to === '/run' ? 'font-bold' : ''}`}>
                  <span className={lang === 'ur' ? 'urdu' : ''}>{t(key)}</span>{to === '/run' && <span className="ml-auto chip bg-gold text-green-900">★</span>}
                </NavLink></li>
              ))}
            </ul>
          </nav>
        )}
        <main id="main" className={`${isLanding ? '' : 'min-w-0 flex-1 py-6'}`}>{children ?? <Outlet />}</main>
      </div>
      <footer className="mt-12 border-t border-line bg-white py-6 text-center text-sm text-ink-soft">
        Export Copilot · Capital Youth Expo Hackathon 2026 · Decision support, not legal or customs advice. Your data is private by default and never used to train AI models.
      </footer>
      <ExplainDrawer />
    </div>
  )
}
