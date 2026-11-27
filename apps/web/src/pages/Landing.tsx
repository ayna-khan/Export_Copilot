import { motion } from 'framer-motion'
import { ArrowRight, Calculator, FileCheck2, Handshake, Lock, Mail, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/ui'
import { URDU_TAGLINE, useT } from '../lib/i18n'

const STORY = [
  { icon: <Mail />, t: '0s', h: 'A German buyer emails', p: '12,000 hand-stitched match balls, target USD 8.90, arrive Hamburg by March.' },
  { icon: <Sparkles />, t: '5s', h: 'We read it like an expert', p: 'Every requirement extracted with the exact sentence it came from. Missing details become ready-to-send questions.' },
  { icon: <Calculator />, t: '15s', h: 'We work backwards from the price', p: 'Break-even, walk-away and opening price — calculated by tested code, never guessed by AI.' },
  { icon: <ShieldCheck />, t: '30s', h: 'We stress-test the deal', p: '5,000 simulated futures: delays, FX moves, defects, late payment. Plus scam checks.' },
  { icon: <Users />, t: '45s', h: 'Too big? We form an alliance', p: 'Three Sialkot workshops can fill what one cannot — optimised allocation and a joint quote.' },
  { icon: <FileCheck2 />, t: '60s', h: 'You decide with confidence', p: 'Go / No-go, a priced quotation PDF and a WhatsApp summary — ready to send.' },
]

export default function Landing() {
  const t = useT()
  return (
    <div>
      <section className="relative overflow-hidden bg-green-900 text-white">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="chip bg-gold text-green-900">Built for Sialkot’s makers · سیالکوٹ</motion.div>
            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mt-4 text-4xl font-extrabold leading-tight tracking-tight md:text-6xl">
              {t('hero.title')}
            </motion.h1>
            <p className="mt-3 text-xl text-green-100">Your factory is local. Your opportunities aren’t.</p>
            <p className="urdu mt-1 text-2xl text-gold" dir="rtl" lang="ur">{URDU_TAGLINE}</p>
            <p className="mt-6 max-w-xl text-green-50/90">
              Export Copilot works backwards from what your workshop can actually make — to the markets, buyers, prices, certificates and paperwork you need to say “yes” or “no” with confidence.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/run" className="btn-gold text-lg">{t('hero.cta')} <ArrowRight size={20} /></Link>
              <Link to="/intake" className="btn border border-white/40 text-white hover:bg-white/10">Tell us about your factory</Link>
            </div>
            <p className="mt-4 text-sm text-green-100/80">No sign-up needed. The demo uses a fictional Sialkot workshop and clearly labelled simulated data.</p>
          </div>
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className="rounded-3xl bg-white p-6 text-ink shadow-2xl">
            <div className="craft-border -mx-6 -mt-6 mb-5 rounded-t-3xl" />
            <div className="flex items-center gap-3"><Logo size={40} /><div><div className="label">Reverse Engineering Run</div><div className="font-bold text-green-900">Nordfeld Sports · 12,000 balls</div></div></div>
            <ul className="mt-4 space-y-2 text-sm">
              {['RFQ understood — 17 fields, 2 questions', 'Margin at USD 8.90: 13.4% (workable)', 'Walk-away USD 8.36 · Open at USD 9.88', 'Capacity short → 3-workshop alliance', 'Decision: GO WITH CONDITIONS'].map((x, i) => (
                <motion.li key={x} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.15 }} className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2">
                  <span className="h-2 w-2 rounded-full bg-green-500" />{x}
                </motion.li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-soft">Preview of the demo scenario (simulated data).</p>
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="h-section">The 60-second story</h2>
        <p className="mt-2 max-w-2xl text-ink-soft">A Sialkot workshop owner with 40 families depending on him holds a world-class football — and a buyer’s email he can’t confidently answer. Pakistan’s makers don’t lack talent; they lack access to intelligence.</p>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STORY.map((s, i) => (
            <motion.li key={s.h} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="card p-5">
              <div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-xl bg-green-100 text-green-900">{s.icon}</span><span className="chip bg-gold-soft text-gold-dark">{s.t}</span></div>
              <h3 className="mt-3 text-lg font-bold text-green-900">{s.h}</h3><p className="mt-1 text-ink-soft">{s.p}</p>
            </motion.li>
          ))}
        </ol>
      </section>

      <section className="bg-white py-14">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 md:grid-cols-3">
          {[
            { icon: <Calculator />, h: 'Evidence over eloquence', p: 'Every number carries a badge — Verified, Public source, You declared, AI suggested or Simulated — and you can tap it to see the formula.' },
            { icon: <Lock />, h: 'Your costs stay yours', p: 'Private by default. Expiring, revocable share links. Delete your data any time. Never used to train AI models.' },
            { icon: <Handshake />, h: 'Protects you from scams', p: 'The Buyer Trust Shield flags overpayment tricks, advance-fee requests and fake-company signals — and tells you how to stay safe.' },
          ].map((x) => (
            <div key={x.h} className="rounded-2xl border border-line p-6"><span className="text-green-700">{x.icon}</span><h3 className="mt-2 text-lg font-bold text-green-900">{x.h}</h3><p className="mt-1 text-ink-soft">{x.p}</p></div>
          ))}
        </div>
        <div className="mx-auto mt-10 max-w-7xl px-4 text-center">
          <Link to="/run" className="btn-primary text-lg">Watch it think <ArrowRight size={20} /></Link>
        </div>
      </section>
    </div>
  )
}
