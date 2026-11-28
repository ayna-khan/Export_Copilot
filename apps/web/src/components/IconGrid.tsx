import { Mic } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useT } from '../lib/i18n'
import { GROUPS } from '../lib/nav'
import { useApp } from '../lib/store'

const TILE = 'flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border border-line/70 bg-white p-3 text-center shadow-soft transition hover:-translate-y-0.5 hover:border-green-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold/40'

/** Big icon buttons: tap one to go straight to that part of the app. */
export function IconGrid({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT()
  const { lang, openAgent } = useApp()
  const text = lang === 'ur' ? 'urdu leading-snug' : 'leading-tight'
  return (
    <div className="space-y-6" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
      {GROUPS.map((g, i) => (
        <section key={g.key} aria-label={t(g.key)}>
          <h2 className={`mb-2 text-sm font-bold text-ink-soft ${lang === 'ur' ? 'urdu' : 'uppercase tracking-wide'}`}>{t(g.key)}</h2>
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {i === 0 && (
              <li>
                <button type="button" className={`${TILE} w-full border-gold`} onClick={() => { onNavigate?.(); openAgent() }}>
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gold text-green-900"><Mic size={26} aria-hidden /></span>
                  <span className={`text-sm font-semibold text-ink ${text}`}>{t('agent.title')}</span>
                </button>
              </li>
            )}
            {g.items.map(({ to, key, icon: Icon, tint }) => (
              <li key={to}>
                <Link to={to} onClick={onNavigate} className={TILE}>
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl ${tint}`}><Icon size={26} aria-hidden /></span>
                  <span className={`text-sm font-semibold text-ink ${text}`}>{t(key)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
