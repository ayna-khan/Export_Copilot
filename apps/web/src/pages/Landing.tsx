import { ArrowRight, Calculator, Lock, Mic, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IconGrid } from '../components/IconGrid'
import { useT } from '../lib/i18n'
import { useApp } from '../lib/store'

export default function Landing() {
  const t = useT()
  const { lang, openAgent } = useApp()
  const ur = lang === 'ur' ? 'urdu' : ''
  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-green-900 text-white" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
        <div className="px-5 py-7 sm:px-8 sm:py-9">
          <h1 className={`text-3xl font-extrabold tracking-tight sm:text-4xl ${ur}`}>{t('hero.title')}</h1>
          <p className={`mt-2 text-green-100 ${ur}`}>{t('hero.tagline')}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/run" className={`btn-gold text-lg ${ur}`}>{t('hero.cta')} <ArrowRight size={20} className={lang === 'ur' ? 'rotate-180' : ''} /></Link>
            <button type="button" onClick={openAgent} className={`btn border border-white/40 text-white hover:bg-white/10 ${ur}`}><Mic size={20} />{t('hero.ask')}</button>
          </div>
        </div>
        <div className="craft-border" />
      </section>

      <IconGrid />

      <ul className="flex flex-wrap justify-center gap-2 text-sm text-ink-soft">
        {[[Calculator, 'Money is calculated by code, not AI'], [ShieldCheck, 'Scam warning signs'], [Lock, 'Your costs stay private']].map(([Icon, label]) => {
          const I = Icon as typeof Lock
          return <li key={label as string} className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5"><I size={16} className="text-green-700" aria-hidden />{label as string}</li>
        })}
      </ul>
    </div>
  )
}
