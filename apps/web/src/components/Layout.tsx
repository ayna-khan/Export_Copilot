import { AnimatePresence, motion } from 'framer-motion'
import { FlaskConical, Home, LayoutGrid, Mail, Mic, PlayCircle, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useT } from '../lib/i18n'
import { GROUPS } from '../lib/nav'
import { getProfile } from '../lib/session'
import { useApp, type Lang } from '../lib/store'
import { IconGrid } from './IconGrid'
import { Badge, Logo } from './ui'
import VoiceAgent from './VoiceAgent'

const LANGS: [Lang, string][] = [['en', 'EN'], ['ur', 'اردو'], ['roman', 'Roman']]

export function DemoBanner() {
  const t = useT()
  const lang = useApp((s) => s.lang)
  return (
    <div className="hatched border-b border-slateblue/20 bg-white/70 px-4 py-1 text-center text-xs text-slateblue" role="note">
      <FlaskConical size={12} className="mr-1 inline" /><span className={lang === 'ur' ? 'urdu' : ''}>{t(getProfile() ? 'demo.banner.own' : 'demo.banner')}</span>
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
  const { lang, setLang, fontScale, openAgent } = useApp()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])
  useEffect(() => { document.documentElement.style.setProperty('--fs', `${fontScale}px`) }, [fontScale])
  useEffect(() => { document.documentElement.lang = lang === 'ur' ? 'ur' : lang === 'roman' ? 'ur-Latn' : 'en' }, [lang])
  const isHome = loc.pathname === '/'
  const label = lang === 'ur' ? 'urdu' : ''
  const bar = ({ isActive }: { isActive: boolean }) => `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-green-900' : 'text-ink-soft'}`
  return (
    <div className="min-h-screen pb-16 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <header className="sticky top-0 z-30 bg-green-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2">
          <NavLink to="/" className="flex min-w-0 items-center gap-2" aria-label="Export Copilot home">
            <Logo size={32} />
            <span className="truncate font-extrabold tracking-tight max-[380px]:hidden">Export Copilot</span>
          </NavLink>
          <div className="flex-1" />
          <div className="flex shrink-0 rounded-xl border border-white/30 p-0.5" role="group" aria-label="Language">
            {LANGS.map(([k, name]) => (
              <button key={k} type="button" onClick={() => setLang(k)} aria-pressed={lang === k}
                className={`min-h-[36px] rounded-lg px-2.5 text-sm font-semibold ${lang === k ? 'bg-white text-green-900' : 'hover:bg-white/10'} ${k === 'ur' ? 'urdu leading-none' : ''}`}>{name}</button>))}
          </div>
        </div>
        <div className="craft-border" />
      </header>
      <DemoBanner />
      <div className={`mx-auto max-w-7xl px-4 ${isHome ? 'max-w-5xl' : 'lg:flex lg:gap-6'}`}>
        {!isHome && (
          <nav aria-label="Main" className="hidden py-4 lg:sticky lg:top-[64px] lg:block lg:h-[calc(100vh-72px)] lg:w-52 lg:shrink-0 lg:overflow-y-auto">
            {GROUPS.map((g) => (
              <div key={g.key} className="mb-3">
                <div className={`px-3 pb-1 text-[11px] font-bold text-ink-soft ${lang === 'ur' ? 'urdu text-right' : 'uppercase tracking-wide'}`}>{t(g.key)}</div>
                <ul>{g.items.map(({ to, key, icon: Icon }) => (
                  <li key={to}><NavLink to={to} className={({ isActive }) => `flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-[15px] font-medium transition ${isActive ? 'bg-green-900 text-white' : 'text-ink hover:bg-green-100'}`}>
                    <Icon size={18} aria-hidden /><span className={label}>{t(key)}</span></NavLink></li>))}</ul>
              </div>))}
          </nav>
        )}
        <main id="main" className="min-w-0 flex-1 py-5">{children ?? <Outlet />}</main>
      </div>
      <footer className={`mt-8 border-t border-line bg-white px-4 py-4 text-center text-xs text-ink-soft ${label}`}>{t('footer')}</footer>

      {open && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-40 overflow-y-auto bg-green-50 p-4 pb-24 lg:hidden">
          <button type="button" className="btn-ghost mb-3 min-h-[40px] px-3" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
          <IconGrid onNavigate={() => setOpen(false)} />
        </div>
      )}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white lg:hidden">
        <NavLink to="/" end className={bar} onClick={() => setOpen(false)}><Home size={22} aria-hidden /><span className={label}>{t('nav.home')}</span></NavLink>
        <NavLink to="/run" className={bar} onClick={() => setOpen(false)}><PlayCircle size={22} aria-hidden /><span className={label}>{t('nav.run')}</span></NavLink>
        <button type="button" onClick={() => { setOpen(false); openAgent() }} className="flex flex-col items-center justify-center" aria-label={t('agent.title')}>
          <span className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-gold text-green-900 shadow-lg ring-4 ring-white"><Mic size={26} aria-hidden /></span>
        </button>
        <NavLink to="/rfq" className={bar} onClick={() => setOpen(false)}><Mail size={22} aria-hidden /><span className={label}>{t('nav.rfq').split(' ')[0]}</span></NavLink>
        <button type="button" className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-ink-soft" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <LayoutGrid size={22} aria-hidden /><span className={label}>{t('nav.menu')}</span></button>
      </nav>
      <VoiceAgent />
      <ExplainDrawer />
    </div>
  )
}
